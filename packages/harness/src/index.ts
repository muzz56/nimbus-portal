import { ApolloClient, InMemoryCache } from '@apollo/client';
import type { RemoteContext, RemoteName, Theme } from '@nimbus/contracts';
import { getEventBus } from '@nimbus/events';
import { signInAsDemo } from '@nimbus/mock-api';
import { createInProcessLink } from '@nimbus/mock-api/apollo';

/** The theme the page's inline boot script picked (saved choice, else dark). */
export const pageTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

/** Build a RemoteContext like the shell would, signed in as a demo customer. */
export async function createStandaloneContext(name: RemoteName, theme: Theme = pageTheme()): Promise<RemoteContext> {
  const session = await signInAsDemo();
  const client = new ApolloClient({
    link: createInProcessLink(() => session.accessToken, 150),
    cache: new InMemoryCache({ typePolicies: { Customer: { keyFields: ['id'] } } }),
  });
  const bus = getEventBus();
  bus.on('toast', ({ message }) => console.info(`[${name} standalone] toast:`, message));
  return {
    client,
    auth: { user: session.customer, token: session.accessToken, signOut: () => location.reload() },
    bus,
    theme,
    basePath: '',
    view: 'full',
    config: { apiMode: 'mock', apiUrl: '' },
    navigate: (to) => console.info(`[${name} standalone] navigate →`, to),
  };
}
