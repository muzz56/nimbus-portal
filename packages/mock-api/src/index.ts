export { typeDefs } from './schema';
export { executeMock, schema, type MockRequest } from './execute';
export { createHandlers, type HandlerOptions } from './handlers';
export { MOCK_STORAGE_KEY, resetDb } from './db';

import { executeMock } from './execute';

/** Sign in as a seeded demo customer through the same two-step flow the UI uses. Returns the access token. */
export async function signInAsDemo(email = 'alex@nimbus.example') {
  const sent = await executeMock({ query: 'mutation($e:String!){ requestSignInCode(email:$e){ demoCode } }', variables: { e: email } });
  const code = (sent.data as { requestSignInCode: { demoCode: string } }).requestSignInCode.demoCode;
  const res = await executeMock({
    query: 'mutation($e:String!,$c:String!){ verifySignInCode(email:$e,code:$c){ __typename ... on AuthPayload { accessToken refreshToken customer { id name email } } } }',
    variables: { e: email, c: code },
  });
  return (res.data as { verifySignInCode: { accessToken: string; refreshToken: string; customer: { id: string; name: string; email: string } } }).verifySignInCode;
}
