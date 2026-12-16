import { beforeEach, describe, expect, it } from 'vitest';
import { expireDemoSandbox, resetDb } from './db';
import { executeMock } from './execute';
import { signInAsDemo } from './index';

const run = (token: string, query: string, variables?: Record<string, unknown>) => executeMock({ token, query, variables });

describe('mock Nimbus API', () => {
  beforeEach(() => resetDb());

  it('returns a null viewer without a token', async () => {
    expect((await executeMock({ query: '{ me { id } }' })).data).toEqual({ me: null });
  });

  it('signs in with an emailed code and returns the line', async () => {
    const { accessToken } = await signInAsDemo();
    const res = await run(accessToken, '{ me { name account { balance { cents formatted } subscriptions { plan { name } usage { data { used allowance unit } } } } } }');
    expect(res.errors).toBeUndefined();
    expect(res.data).toMatchObject({
      me: { name: 'Alex Moreno', account: { balance: { cents: -1250, formatted: '-$12.50' }, subscriptions: [{ plan: { name: 'Breeze' }, usage: { data: { unit: 'GB', allowance: 45 } } }] } },
    });
  });

  it('rejects a wrong sign-in code with a typed error', async () => {
    await executeMock({ query: 'mutation { requestSignInCode(email: "alex@nimbus.example") { email } }' });
    const res = await executeMock({ query: 'mutation { verifySignInCode(email: "alex@nimbus.example", code: "000000") { __typename } }' });
    expect(res.data).toEqual({ verifySignInCode: { __typename: 'InvalidSignInCodeError' } });
  });

  it('paginates transactions with cursors', async () => {
    const { accessToken } = await signInAsDemo();
    const q = 'query($after:String){ me { account { transactions(first: 5, after: $after) { edges { cursor node { id } } pageInfo { hasNextPage endCursor } } } } }';
    const page1 = (await run(accessToken, q)).data as { me: { account: { transactions: { edges: { node: { id: string } }[]; pageInfo: { hasNextPage: boolean; endCursor: string } } } } };
    const t1 = page1.me.account.transactions;
    expect(t1.edges).toHaveLength(5);
    expect(t1.pageInfo.hasNextPage).toBe(true);
    const page2 = (await run(accessToken, q, { after: t1.pageInfo.endCursor })).data as typeof page1;
    expect(page2.me.account.transactions.edges[0]!.node.id).not.toBe(t1.edges[0]!.node.id);
  });

  it('only accepts tokens, never card numbers', async () => {
    const { accessToken } = await signInAsDemo();
    const res = await run(accessToken, 'mutation { addPaymentMethod(input: { token: "4242424242424242" }) { __typename } }');
    expect(res.data).toEqual({ addPaymentMethod: { __typename: 'ValidationError' } });
  });

  it('returns PaymentDeclinedError for the declining test card', async () => {
    const { accessToken } = await signInAsDemo('sam@nimbus.example');
    const res = await run(accessToken, 'mutation { addFunds(input: { amountCents: 3500, paymentMethodId: "pm_sam_visa", idempotencyKey: "k1" }) { __typename } }');
    expect(res.data).toEqual({ addFunds: { __typename: 'PaymentDeclinedError' } });
  });

  it('adds data from a top-up to the allowance', async () => {
    const { accessToken } = await signInAsDemo();
    const order = await run(accessToken, 'mutation { purchaseAddOn(input: { addOnId: "data-15", subscriptionId: "sub_alex", idempotencyKey: "k2" }) { __typename ... on Order { type status } } }');
    expect(order.data).toEqual({ purchaseAddOn: { __typename: 'Order', type: 'ADD_ON', status: 'COMPLETED' } });
    const res = await run(accessToken, '{ me { account { subscriptions { usage { data { allowance } } } } } }');
    expect(res.data).toMatchObject({ me: { account: { subscriptions: [{ usage: { data: { allowance: 60 } } }] } } });
  });

  it('rotates the refresh token on every refresh', async () => {
    const { refreshToken } = await signInAsDemo();
    const q = 'mutation($r:String!){ refreshSession(refreshToken:$r){ accessToken refreshToken customer { sandboxExpiresAt } } }';
    const first = await executeMock({ query: q, variables: { r: refreshToken } });
    const next = (first.data as { refreshSession: { accessToken: string; refreshToken: string; customer: { sandboxExpiresAt: string } } }).refreshSession;
    expect(next.refreshToken).not.toBe(refreshToken);
    expect(Date.parse(next.customer.sandboxExpiresAt)).toBeGreaterThan(Date.now() + 59 * 60_000);
    expect((await run(next.accessToken, '{ me { name } }')).data).toEqual({ me: { name: 'Alex Moreno' } });
    const reused = await executeMock({ query: q, variables: { r: refreshToken } });
    expect(reused.errors?.[0]?.extensions).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('fails the refresh with DEMO_SESSION_EXPIRED once the sandbox ends, and a new sign-in gets a fresh copy', async () => {
    const { accessToken, refreshToken } = await signInAsDemo();
    await run(accessToken, 'mutation { applyAccountPromo(code: "CLOUD9") { __typename } }');
    expireDemoSandbox('cus_alex');
    expect((await run(accessToken, '{ me { id } }')).data).toEqual({ me: null });
    const res = await executeMock({ query: 'mutation($r:String!){ refreshSession(refreshToken:$r){ accessToken } }', variables: { r: refreshToken } });
    expect(res.errors?.[0]?.extensions).toEqual({ code: 'UNAUTHENTICATED', reason: 'DEMO_SESSION_EXPIRED' });
    const again = await signInAsDemo();
    expect((await run(again.accessToken, '{ me { account { balance { cents } appliedPromos { code } } } }')).data).toEqual({
      me: { account: { balance: { cents: -1250 }, appliedPromos: [] } },
    });
  });

  it('applies an account promo once, as balance credit', async () => {
    const { accessToken } = await signInAsDemo();
    const q = 'mutation($c:String!){ applyAccountPromo(code:$c){ __typename ... on Account { balance { cents } appliedPromos { code label credit { cents } } } ... on UserError { message } } }';
    expect((await run(accessToken, q, { c: 'skyhigh' })).data).toEqual({
      applyAccountPromo: { __typename: 'Account', balance: { cents: -1950 }, appliedPromos: [{ code: 'SKYHIGH', label: '20% of your plan back as account credit', credit: { cents: 700 } }] },
    });
    expect((await run(accessToken, q, { c: 'SKYHIGH' })).data).toEqual({ applyAccountPromo: { __typename: 'InvalidCodeError', message: 'You have already used SKYHIGH on this account.' } });
    expect((await run(accessToken, q, { c: 'NOPE' })).data).toMatchObject({ applyAccountPromo: { __typename: 'InvalidCodeError' } });
  });

  it('reports the phone on the line and what is left to pay on it', async () => {
    const { accessToken } = await signInAsDemo();
    const res = await run(accessToken, '{ me { account { subscriptions { device { sku device { name } color { name } storageLabel financing { monthsLeft remaining { cents } } } } } } upgradeEligibility { devicePaymentsLeft { cents } } }');
    expect(res.data).toEqual({
      me: { account: { subscriptions: [{ device: { sku: 'LUMIO-ONE-MIDNIGHT-128', device: { name: 'Lumio One' }, color: { name: 'Midnight' }, storageLabel: '128 GB', financing: { monthsLeft: 22, remaining: { cents: 45760 } } } }] } },
      upgradeEligibility: { devicePaymentsLeft: { cents: 45760 } },
    });
  });
});
