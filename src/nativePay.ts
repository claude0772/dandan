/** Website build: payment goes through Stripe Checkout in the same tab (see Pay in screens.tsx). */
import type { Lang } from './i18n';

export const nativePayAvailable = false;
export type PayResult = 'paid' | 'cancelled' | 'pending' | 'failed';
export const appleReady = async (): Promise<string | null> => null;
export const payWithApple = async (_t: string, _s: string): Promise<PayResult> => 'failed';
export const recoverApple = async (_t: string, _s: string): Promise<boolean> => false;
export const payOnWeb = async (_t: string, _s: string, _l: Lang): Promise<PayResult> => 'failed';
