import { setupWorker } from 'msw/browser';
import { createHandlers, type HandlerOptions } from './handlers';

/** Start the MSW service worker in the browser. Resolves once requests are being intercepted. */
export async function startMockApi(options: HandlerOptions & { serviceWorkerUrl?: string; quiet?: boolean }) {
  const worker = setupWorker(...createHandlers(options));
  await worker.start({
    onUnhandledRequest: 'bypass',
    quiet: options.quiet ?? true,
    serviceWorker: { url: options.serviceWorkerUrl ?? '/mockServiceWorker.js' },
  });
  return worker;
}
