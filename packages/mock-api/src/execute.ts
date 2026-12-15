import { buildSchema, graphql, type ExecutionResult } from 'graphql';
import { rootValue } from './resolvers';
import { typeDefs } from './schema';

export const schema = buildSchema(typeDefs);

export interface MockRequest {
  query: string;
  variables?: Record<string, unknown> | null;
  operationName?: string | null;
  /** Bearer token without the "Bearer " prefix. */
  token?: string | null;
}

/** Execute one GraphQL operation against the in-memory Nimbus data. */
export function executeMock({ query, variables, operationName, token }: MockRequest): Promise<ExecutionResult> {
  return graphql({ schema, source: query, rootValue, contextValue: { token: token ?? null }, variableValues: variables ?? undefined, operationName: operationName ?? undefined });
}
