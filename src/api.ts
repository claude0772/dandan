/**
 * Talks to the DanDan server (Supabase edge function `api`).
 * EXPO_PUBLIC_API_URL is set for real builds. Without it the app runs as a preview with simulated payment.
 * There are no accounts: a ticket id and a secret made on this device identify the purchase.
 */
import * as Crypto from 'expo-crypto';
import type { Lang } from './i18n';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';
export const hasBackend = API_URL !== '';
/** The `form` function lives next to `api`. */
export const FORM_URL = API_URL.replace(/\/api$/, '/form');
/** Automatic translation is off for this version (2026-12-14): users write their statement in English. The server action is still deployed; turning this on also needs ANTHROPIC_API_KEY with credit. */
export const translationEnabled: boolean = false;

export class ApiError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError('network');
  }
  const j = (await r.json().catch(() => ({}))) as { error?: unknown };
  if (!r.ok) throw new ApiError(typeof j.error === 'string' ? j.error : 'server');
  return j as T;
}

// expo-crypto gives secure random bytes on web, iOS and Android alike.
const randomBytes = (n: number): Uint8Array => Crypto.getRandomBytes(n);
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

export function newTicketId(): string {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = hex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export const newTicketSecret = () => hex(randomBytes(32));

const STRIPE_LOCALE: Record<Lang, string> = { en: 'en', es: 'es', 'zh-Hant': 'zh-TW', 'zh-Hans': 'zh' };

export const startCheckout = (ticketId: string, secret: string, returnUrl: string, lang: Lang) =>
  call<{ url?: string; paid?: boolean }>({ action: 'checkout', ticketId, secret, returnUrl, locale: STRIPE_LOCALE[lang] });
export const confirmPayment = (ticketId: string, secret: string, sessionId: string) => call<{ paid: boolean }>({ action: 'confirm', ticketId, secret, sessionId });
export const appleConfirm = (ticketId: string, secret: string, jws: string) => call<{ paid: boolean }>({ action: 'apple', ticketId, secret, jws });
export const ticketStatus = (ticketId: string, secret: string) => call<{ paid: boolean }>({ action: 'status', ticketId, secret });
export const translateStatement = (ticketId: string, secret: string, text: string) => call<{ english: string }>({ action: 'translate', ticketId, secret, text });
