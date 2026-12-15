import { describe, expect, it, vi } from 'vitest';
import { formatCardNumber, luhn, tokenEndpoint, tokenizeLocally, tokenizeTestCard } from './tokenizer';

const now = new Date(2026, 11, 15);
const MOCK_TOKEN = /^tok_test_(\d{4})_(visa|mastercard|amex)_(\d{2})(\d{2})_[a-z0-9]+$/;

describe('tokenizeLocally (mock mode)', () => {
  it('returns only a token and display details for a test card', () => {
    const res = tokenizeLocally({ number: '4242 4242 4242 4242', expiry: '08/29', cvc: '123' }, now);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.card.token).toMatch(MOCK_TOKEN);
    expect(res.card.token).toContain('_4242_visa_0829_');
    expect(res.card).toMatchObject({ brand: 'Visa', last4: '4242', expMonth: 8, expYear: 2029 });
    expect(JSON.stringify(res.card)).not.toContain('4242424242424242');
  });

  it('refuses real-looking cards that are not published test numbers', () => {
    const res = tokenizeLocally({ number: '4111 1111 1111 1111', expiry: '08/29', cvc: '123' }, now);
    expect(res).toEqual({ ok: false, errors: { number: 'Test mode: use 4242 4242 4242 4242.' } });
  });

  it('accepts the always-declines test card (the decline happens at payment time)', () => {
    const res = tokenizeLocally({ number: '4000 0000 0000 0002', expiry: '01/30', cvc: '123' }, now);
    expect(res.ok && res.card.last4).toBe('0002');
  });

  it('validates expiry and CVC', () => {
    const res = tokenizeLocally({ number: '4242424242424242', expiry: '11/26', cvc: '12' }, now);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors.expiry).toMatch(/expired/);
    expect(res.errors.cvc).toMatch(/3-digit/);
  });

  it('needs a 4-digit CVC for Amex', () => {
    expect(tokenizeLocally({ number: '378282246310005', expiry: '01/30', cvc: '1234' }, now).ok).toBe(true);
    expect(tokenizeLocally({ number: '378282246310005', expiry: '01/30', cvc: '123' }, now).ok).toBe(false);
  });
});

describe('tokenizeTestCard (live mode)', () => {
  const config = { apiMode: 'live' as const, apiUrl: 'https://api.nimbus.example/api/graphql' };

  it('posts the card to the API tokenization endpoint and keeps only the token', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ token: 'tok_abc123', brand: 'VISA', last4: '4242', expMonth: 8, expYear: 2029 }));
    const res = await tokenizeTestCard({ number: '4242 4242 4242 4242', expiry: '08/29', cvc: '123' }, { config, holderName: 'Alex Moreno', now, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledWith('https://api.nimbus.example/api/mock/payments/v1/tokens', expect.objectContaining({ method: 'POST' }));
    const body = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toEqual({ number: '4242424242424242', expMonth: 8, expYear: 2029, cvc: '123', holderName: 'Alex Moreno' });
    expect(res).toEqual({ ok: true, card: { token: 'tok_abc123', brand: 'Visa', last4: '4242', expMonth: 8, expYear: 2029 } });
  });

  it('validates before any network call', async () => {
    const fetchImpl = vi.fn();
    const res = await tokenizeTestCard({ number: '4111 1111 1111 1111', expiry: '08/29', cvc: '123' }, { config, holderName: 'A', now, fetchImpl });
    expect(res.ok).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('surfaces service errors as a form error', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ message: 'Card service is down' }, { status: 503 }));
    const res = await tokenizeTestCard({ number: '4242424242424242', expiry: '08/29', cvc: '123' }, { config, holderName: 'A', now, fetchImpl });
    expect(res).toEqual({ ok: false, errors: { form: 'Card service is down' } });
  });

  it('mock mode never touches the network', async () => {
    const fetchImpl = vi.fn();
    const res = await tokenizeTestCard({ number: '4242424242424242', expiry: '08/29', cvc: '123' }, { config: { apiMode: 'mock', apiUrl: '' }, holderName: 'A', now, fetchImpl });
    expect(res.ok).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('helpers', () => {
  it('checks Luhn', () => {
    expect(luhn('4242424242424242')).toBe(true);
    expect(luhn('4242424242424241')).toBe(false);
  });
  it('formats card numbers as you type', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
  });
  it('derives the token endpoint from the GraphQL URL', () => {
    expect(tokenEndpoint('https://x.vercel.app/api/graphql')).toBe('https://x.vercel.app/api/mock/payments/v1/tokens');
  });
});
