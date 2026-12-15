import { ApolloLink } from '@apollo/client';
import { print } from 'graphql';
import { from } from 'rxjs';
import { executeMock } from './execute';

/**
 * An Apollo link that runs operations in-process against the mock schema. Used by the standalone remote
 * harness, and by the shell when the MSW service worker can't register (some embedded browsers, private modes).
 */
export function createInProcessLink(getToken: () => string | null, latencyMs = 200) {
  return new ApolloLink((operation) =>
    from(
      new Promise((resolve) => setTimeout(resolve, latencyMs)).then(
        () =>
          executeMock({ query: print(operation.query), variables: operation.variables, operationName: operation.operationName, token: getToken() }) as Promise<ApolloLink.Result>,
      ),
    ),
  );
}
