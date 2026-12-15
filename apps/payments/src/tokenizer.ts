/**
 * Test-mode card tokenizer. A real integration would use the payment provider's hosted fields, so the
 * card number never touches our JavaScript at all. Here we mimic the contract: the number goes in,
 * only an opaque token plus display details come out, and the GraphQL API refuses anything else.
 *
 * - mock mode: the token is minted in the browser (`tok_test_<last4>_<brand>_<MMYY>_<random>`), which the
 *   MSW mock of the Nimbus schema understands.
 * - live mode: the card goes straight to the Nimbus API's public tokenization endpoint
 *   (POST /api/mock/payments/v1/tokens), the same way a processor's client-side SDK works. The GraphQL
 *   gateway only ever receives the token.
 */
import type { RemoteConfig } from '@nimbus/contracts';

export interface CardInput {
  number: string;
  expiry: string; // MM/YY
  cvc: string;
}

export interface CardToken {
  token: string;
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
}

export type CardErrors = Partial<Record<keyof CardInput | 'form', string>>;
export type TokenizeResult = { ok: true; card: CardToken } | { ok: false; errors: CardErrors };

type Brand = 'visa' | 'mastercard' | 'amex';

/** Published processor test numbers only: this demo never accepts a real card. */
export const TEST_CARDS: Record<string, { brand: Brand; label: string; note?: string }> = {
  '4242424242424242': { brand: 'visa', label: 'Visa' },
  '5555555555554444': { brand: 'mastercard', label: 'Mastercard' },
  '378282246310005': { brand: 'amex', label: 'Amex' },
  '4000000000000002': { brand: 'visa', label: 'Visa', note: 'always declines' },
};

export function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return digits.length >= 12 && sum % 10 === 0;
}

export interface ValidCard {
  number: string;
  brand: Brand;
  label: string;
  expMonth: number;
  expYear: number;
  cvc: string;
}

export function validateTestCard(input: CardInput, now = new Date()): { ok: true; card: ValidCard } | { ok: false; errors: CardErrors } {
  const errors: CardErrors = {};
  const number = input.number.replace(/[\s-]/g, '');
  const test = TEST_CARDS[number];
  if (!/^\d+$/.test(number) || !luhn(number)) errors.number = 'Enter a valid card number.';
  else if (!test) errors.number = 'Test mode: use 4242 4242 4242 4242.';

  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(input.expiry.trim());
  const expMonth = m ? Number(m[1]) : NaN;
  const expYear = m ? 2000 + Number(m[2]) : NaN;
  if (!m || expMonth < 1 || expMonth > 12) errors.expiry = 'Use MM/YY.';
  else if (new Date(expYear, expMonth, 1) <= now) errors.expiry = 'This card has expired.';

  const cvcLength = test?.brand === 'amex' ? 4 : 3;
  if (!new RegExp(`^\\d{${cvcLength}}$`).test(input.cvc)) errors.cvc = `Enter the ${cvcLength}-digit security code.`;

  if (Object.keys(errors).length || !test) return { ok: false, errors };
  return { ok: true, card: { number, brand: test.brand, label: test.label, expMonth, expYear, cvc: input.cvc } };
}

const randomHex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Mock mode: mint a self-describing test token in the browser. */
export function tokenizeLocally(input: CardInput, now = new Date()): TokenizeResult {
  const v = validateTestCard(input, now);
  if (!v.ok) return v;
  const { card } = v;
  const last4 = card.number.slice(-4);
  const mmyy = `${String(card.expMonth).padStart(2, '0')}${String(card.expYear % 100).padStart(2, '0')}`;
  return { ok: true, card: { token: `tok_test_${last4}_${card.brand}_${mmyy}_${randomHex(6)}`, brand: card.label, last4, expMonth: card.expMonth, expYear: card.expYear } };
}

/** Where the live API's public tokenization endpoint lives, derived from its GraphQL URL. */
export const tokenEndpoint = (apiUrl: string) => new URL('/api/mock/payments/v1/tokens', apiUrl).toString();

export async function tokenizeTestCard(
  input: CardInput,
  opts: { config: RemoteConfig; holderName: string; now?: Date; fetchImpl?: typeof fetch },
): Promise<TokenizeResult> {
  if (opts.config.apiMode !== 'live') return tokenizeLocally(input, opts.now);
  const v = validateTestCard(input, opts.now);
  if (!v.ok) return v;
  const { card } = v;
  try {
    const res = await (opts.fetchImpl ?? fetch)(tokenEndpoint(opts.config.apiUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ number: card.number, expMonth: card.expMonth, expYear: card.expYear, cvc: card.cvc, holderName: opts.holderName }),
    });
    const body = (await res.json().catch(() => null)) as (Partial<CardToken> & { message?: string }) | null;
    if (!res.ok || !body?.token) return { ok: false, errors: { form: body?.message ?? 'The card could not be tokenized.' } };
    return { ok: true, card: { token: body.token, brand: card.label, last4: body.last4 ?? card.number.slice(-4), expMonth: body.expMonth ?? card.expMonth, expYear: body.expYear ?? card.expYear } };
  } catch {
    return { ok: false, errors: { form: 'Couldn’t reach the card service. Try again.' } };
  }
}

/** Formats as the user types: groups of four (Amex 4-6-5). */
export function formatCardNumber(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 16);
  if (/^3[47]/.test(digits)) return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ');
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}
