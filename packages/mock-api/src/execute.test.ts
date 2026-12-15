import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from './db';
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
});
