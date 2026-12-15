import type { RemoteContext } from '@nimbus/contracts';
import { inject, type InjectionKey, type ShallowRef } from 'vue';

export const CTX: InjectionKey<ShallowRef<RemoteContext>> = Symbol('nimbus-remote-context');

/** The shell's RemoteContext, reactive: update() from the shell swaps it and Vue re-renders. */
export function useRemoteContext(): ShallowRef<RemoteContext> {
  const ctx = inject(CTX);
  if (!ctx) throw new Error('Support remote mounted without a RemoteContext');
  return ctx;
}
