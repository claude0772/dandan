/**
 * iPhone payment. Two ways, both unlock the same ticket on the server:
 *  - Apple in-app purchase: one consumable product per ticket. The ticket id goes into the transaction as
 *    appAccountToken; the server checks Apple's signature before it marks the ticket paid, and only then is
 *    the transaction finished. An unfinished purchase (app closed mid-way) is replayed by StoreKit and picked
 *    up by `recoverApple` at the next launch.
 *  - Card on the web: Stripe Checkout in an in-app browser session (US storefront rules allow linking to a
 *    web payment). Stripe returns to ticket.inventharbor.com/app-return/, which hands the result back to the
 *    app through the dandan:// scheme.
 */
import * as WebBrowser from 'expo-web-browser';
import type { Purchase, PurchaseError } from 'expo-iap';
import { appleConfirm, confirmPayment, startCheckout, ticketStatus } from './api';
import type { Lang } from './i18n';

export const nativePayAvailable = true;
/** Must match the consumable product in App Store Connect and APPLE_PRODUCT_ID on the server. */
export const PRODUCT_ID = 'com.inventharbor.dandan.ticket';
const RETURN_URL = 'https://ticket.inventharbor.com/app-return/';
const APP_RETURN = 'dandan://pay';

export type PayResult = 'paid' | 'cancelled' | 'pending' | 'failed';
type Iap = typeof import('expo-iap');

let iap: Iap | null = null;
let ready: Promise<string | null> | null = null;
type Waiter = { token: string; resolve: (p: Purchase) => void; reject: (e: unknown) => void };
let waiter: Waiter | null = null;
const tokenOf = (p: Purchase) => ((p as { appAccountToken?: string | null }).appAccountToken ?? '').toLowerCase();

/** Connects to the App Store once and returns the local price of one ticket, or null when it cannot be sold. */
export function appleReady(): Promise<string | null> {
  if (ready) return ready;
  ready = (async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const m = require('expo-iap') as Iap;
      await m.initConnection();
      iap = m;
      m.purchaseUpdatedListener((p) => {
        if (waiter && tokenOf(p) === waiter.token) {
          const w = waiter;
          waiter = null;
          w.resolve(p);
        }
      });
      m.purchaseErrorListener((e) => {
        if (waiter) {
          const w = waiter;
          waiter = null;
          w.reject(e);
        }
      });
      const list = await m.fetchProducts({ skus: [PRODUCT_ID], type: 'in-app' });
      const prod = (list ?? []).find((x) => x.id === PRODUCT_ID);
      return prod?.displayPrice ?? null;
    } catch {
      return null;
    }
  })();
  return ready;
}

/** Sends the signed transaction to the server; finishes it with Apple only once the ticket is marked paid. */
async function settle(p: Purchase, ticketId: string, secret: string): Promise<PayResult> {
  if (p.purchaseState === 'pending') return 'pending';
  if (p.purchaseState !== 'purchased' || !p.purchaseToken) return 'failed';
  try {
    const r = await appleConfirm(ticketId, secret, p.purchaseToken);
    if (!r.paid) return 'failed';
  } catch {
    // left unfinished: StoreKit gives it back at the next launch and recoverApple tries again
    return 'failed';
  }
  try {
    await iap?.finishTransaction({ purchase: p, isConsumable: true });
  } catch {
    // the ticket is already paid on the server; a replay later is harmless
  }
  return 'paid';
}

export async function payWithApple(ticketId: string, secret: string): Promise<PayResult> {
  if (!(await appleReady()) || !iap) return 'failed';
  const token = ticketId.toLowerCase();
  let p: Purchase;
  try {
    p = await new Promise<Purchase>((resolve, reject) => {
      waiter = { token, resolve, reject };
      iap!
        .requestPurchase({ request: { apple: { sku: PRODUCT_ID, appAccountToken: ticketId, andDangerouslyFinishTransactionAutomatically: false } }, type: 'in-app' })
        .then((r) => {
          const list = Array.isArray(r) ? r : r ? [r] : [];
          const mine = list.find((x) => tokenOf(x) === token);
          if (mine && waiter?.token === token) {
            waiter = null;
            resolve(mine);
          }
        })
        .catch((e) => {
          if (waiter?.token === token) waiter = null;
          reject(e);
        });
    });
  } catch (e) {
    const code = (e as PurchaseError | null)?.code as string | undefined;
    if (code === 'user-cancelled') return 'cancelled';
    if (code === 'deferred-payment' || code === 'pending') return 'pending';
    return 'failed';
  }
  return settle(p, ticketId, secret);
}

/** At launch: finishes an Apple purchase for this ticket that was paid but not yet delivered. */
export async function recoverApple(ticketId: string, secret: string): Promise<boolean> {
  if (!ticketId || !(await appleReady()) || !iap) return false;
  try {
    const token = ticketId.toLowerCase();
    for (const p of await iap.getPendingTransactionsIOS()) {
      if (p.productId === PRODUCT_ID && tokenOf(p) === token && (await settle(p, ticketId, secret)) === 'paid') return true;
    }
  } catch {
    // nothing to recover
  }
  return false;
}

export async function payOnWeb(ticketId: string, secret: string, lang: Lang): Promise<PayResult> {
  let url: string | undefined;
  try {
    const r = await startCheckout(ticketId, secret, RETURN_URL, lang);
    if (r.paid) return 'paid';
    url = r.url;
  } catch {
    return 'failed';
  }
  if (!url) return 'failed';
  const res = await WebBrowser.openAuthSessionAsync(url, APP_RETURN);
  try {
    if (res.type === 'success') {
      const q = new URL(res.url.replace(/^dandan:\/\//, 'https://app/')).searchParams;
      const sessionId = q.get('session_id');
      if (q.get('paid') === '1' && sessionId) {
        const c = await confirmPayment(ticketId, secret, sessionId);
        if (c.paid) return 'paid';
      }
    }
    // closed early, or the redirect was missed: the webhook may still have marked it paid
    const s = await ticketStatus(ticketId, secret);
    if (s.paid) return 'paid';
  } catch {
    return 'pending';
  }
  return res.type === 'success' ? 'pending' : 'cancelled';
}
