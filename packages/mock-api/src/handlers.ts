import { delay, http, HttpResponse } from 'msw';
import { executeMock } from './execute';

export interface HandlerOptions {
  /** Absolute URL or path of the GraphQL endpoint to intercept. */
  apiUrl: string;
  /** Simulated network latency range in ms. */
  latency?: [number, number];
}

/** MSW handlers that answer the Nimbus GraphQL endpoint from the in-memory schema. */
export function createHandlers({ apiUrl, latency = [180, 520] }: HandlerOptions) {
  return [
    http.post(apiUrl, async ({ request }) => {
      const body = (await request.json()) as { query: string; variables?: Record<string, unknown>; operationName?: string };
      const auth = request.headers.get('authorization');
      const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
      const [min, max] = latency;
      await delay(Math.round(min + Math.random() * (max - min)));
      const result = await executeMock({ ...body, token });
      return HttpResponse.json(result);
    }),
  ];
}
