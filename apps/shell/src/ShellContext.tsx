import type { ApolloClient } from '@apollo/client';
import type { EventBus, NimbusAuth, NimbusEvents, Theme } from '@nimbus/contracts';
import { createContext, useContext } from 'react';

export interface ShellValue {
  client: ApolloClient;
  bus: EventBus<NimbusEvents>;
  auth: NimbusAuth | null;
  theme: Theme;
  setTheme(theme: Theme): void;
  navigate(to: string): void;
  /** Renew the access token now (single-flight). Resolves null and signs out if the session has ended. */
  refreshSession(): Promise<string | null>;
}

export const ShellContext = createContext<ShellValue | null>(null);

export function useShell(): ShellValue {
  const value = useContext(ShellContext);
  if (!value) throw new Error('useShell must be used inside <ShellContext>');
  return value;
}
