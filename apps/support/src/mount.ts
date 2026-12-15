import type { MountFn, RemoteContext } from '@nimbus/contracts';
import { createApp, shallowRef } from 'vue';
import { CTX } from './context';
import SupportApp from './SupportApp.vue';

/**
 * The framework-agnostic contract, exposed as "support/mount".
 * The React shell calls mount(el, ctx) and later update()/unmount(); it never imports Vue,
 * and this remote never imports React. Anything that can render into a DOM node could sit here.
 */
export const mount: MountFn = (el: HTMLElement, ctx: RemoteContext) => {
  const state = shallowRef<RemoteContext>(ctx);
  const app = createApp(SupportApp);
  app.provide(CTX, state);
  app.config.errorHandler = (err) => {
    console.error('[support] render error', err);
    ctx.bus.emit('toast', { message: 'Support hit a problem. Try again in a moment.', tone: 'error' });
  };
  app.mount(el);
  return {
    update(next) {
      state.value = { ...state.value, ...next };
    },
    unmount() {
      app.unmount();
    },
  };
};
