/**
 * Live contract check (opt-in: NIMBUS_LIVE=1). Runs every query the portal sends against the deployed Nimbus API
 * and against the mock, for each demo customer, and reports where the two disagree at runtime: a field that is
 * null on one side only, a list that is empty on one side only, or a GraphQL error. The schema contract test
 * catches renamed fields; this catches data the remotes would render differently.
 *
 * NIMBUS_LIVE=1 pnpm --filter @nimbus/mock-api exec vitest run src/live.test.ts
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse, type OperationDefinitionNode } from 'graphql';
import { describe, expect, it } from 'vitest';
import { executeMock } from './execute';
import { signInAsDemo } from './index';

const API = process.env.NIMBUS_API_URL ?? 'https://nimbus-api-omega.vercel.app/api/graphql';
const root = new URL('../../../', import.meta.url).pathname;

function* sourceFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sourceFiles(path);
    else if (/\.(ts|tsx|vue)$/.test(name) && !/\.test\./.test(name)) yield path;
  }
}

const VARIABLES: Record<string, Record<string, unknown>> = {
  PaymentHistory: { first: 10 },
};

const queries: { name: string; source: string }[] = [];
for (const app of ['shell', 'account', 'payments', 'shop', 'support']) {
  for (const file of sourceFiles(join(root, 'apps', app, 'src'))) {
    for (const match of readFileSync(file, 'utf8').matchAll(/gql`([\s\S]*?)`/g)) {
      const op = parse(match[1]!).definitions[0] as OperationDefinitionNode;
      const name = op.name?.value ?? '';
      const needsVars = (op.variableDefinitions?.length ?? 0) > 0 && !VARIABLES[name];
      if (op.operation === 'query' && !needsVars) queries.push({ name, source: match[1]! });
    }
  }
}

async function live(query: string, variables: Record<string, unknown> | undefined, token?: string) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ query, variables }),
  });
  return (await res.json()) as { data?: unknown; errors?: { message: string }[] };
}

async function liveSignIn(email: string) {
  const sent = await live('mutation($e:String!){ requestSignInCode(email:$e){ demoCode } }', { e: email });
  const code = (sent.data as { requestSignInCode: { demoCode: string } }).requestSignInCode.demoCode;
  const res = await live('mutation($e:String!,$c:String!){ verifySignInCode(email:$e,code:$c){ __typename ... on AuthPayload { accessToken } } }', { e: email, c: code });
  return (res.data as { verifySignInCode: { accessToken: string } }).verifySignInCode.accessToken;
}

/** Paths where null-ness or emptiness differ. Arrays compare their first element only. */
function differences(a: unknown, b: unknown, path = ''): string[] {
  if (a === null || b === null || a === undefined || b === undefined) {
    return (a == null) === (b == null) ? [] : [`${path || '(root)'}: live=${JSON.stringify(a)?.slice(0, 60)} mock=${JSON.stringify(b)?.slice(0, 60)}`];
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if ((a.length === 0) !== (b.length === 0)) return [`${path}: live has ${a.length} items, mock has ${b.length}`];
    return a.length ? differences(a[0], b[0], `${path}[0]`) : [];
  }
  if (typeof a === 'object' && typeof b === 'object') {
    return Object.keys({ ...(a as object), ...(b as object) }).flatMap((k) =>
      differences((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], path ? `${path}.${k}` : k),
    );
  }
  return [];
}

describe.skipIf(!process.env.NIMBUS_LIVE)('live API vs mock', () => {
  for (const email of ['alex@nimbus.example', 'sam@nimbus.example', 'jo@nimbus.example']) {
    it(`agrees with the mock for ${email}`, { timeout: 60_000 }, async () => {
      const liveToken = await liveSignIn(email);
      const mockToken = (await signInAsDemo(email)).accessToken;
      const report: string[] = [];
      for (const { name, source } of queries) {
        const vars = VARIABLES[name];
        const [l, m] = await Promise.all([live(source, vars, liveToken), executeMock({ query: source, variables: vars, token: mockToken })]);
        if (l.errors?.length) report.push(`${name}: live error ${l.errors.map((e) => e.message).join('; ')}`);
        if (m.errors?.length) report.push(`${name}: mock error ${m.errors.map((e) => e.message).join('; ')}`);
        for (const d of differences(l.data, m.data)) report.push(`${name}: ${d}`);
      }
      console.log(`\n${email}\n  ${report.join('\n  ') || 'no differences'}`);
      expect(report.filter((r) => r.includes(' error '))).toEqual([]);
    });
  }
});
