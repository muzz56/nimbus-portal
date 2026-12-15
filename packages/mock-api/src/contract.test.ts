/**
 * Contract test: every GraphQL operation the portal sends must be valid against BOTH the real Nimbus API schema
 * (vendored in api-schema.graphql) and the mock's subset. If the API team renames a field, this fails before
 * anything ships.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildSchema, parse, validate } from 'graphql';
import { describe, expect, it } from 'vitest';
import { schema as mockSchema } from './execute';

const root = new URL('../../../', import.meta.url).pathname;
const apiSchema = buildSchema(readFileSync(new URL('../api-schema.graphql', import.meta.url), 'utf8'));

function* sourceFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sourceFiles(path);
    else if (/\.(ts|tsx|vue)$/.test(name) && !/\.test\./.test(name)) yield path;
  }
}

const operations: { file: string; source: string }[] = [];
for (const app of ['shell', 'account', 'payments', 'shop', 'support']) {
  for (const file of sourceFiles(join(root, 'apps', app, 'src'))) {
    for (const match of readFileSync(file, 'utf8').matchAll(/gql`([\s\S]*?)`/g)) {
      operations.push({ file: file.replace(root, ''), source: match[1]! });
    }
  }
}

describe('portal operations', () => {
  it('finds the operations', () => {
    expect(operations.length).toBeGreaterThan(15);
  });

  for (const { file, source } of operations) {
    const name = /(query|mutation)\s+(\w+)/.exec(source)?.[2] ?? 'anonymous';
    it(`${name} (${file}) is valid against the Nimbus API schema and the mock`, () => {
      const doc = parse(source);
      expect(validate(apiSchema, doc).map((e) => e.message)).toEqual([]);
      expect(validate(mockSchema, doc).map((e) => e.message)).toEqual([]);
    });
  }
});
