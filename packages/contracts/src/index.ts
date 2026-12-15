/**
 * @nimbus/contracts
 *
 * The only things the shell and the remotes agree on. If a change here is not backwards compatible,
 * it is a breaking change for every team, so bump the manifest's expected range for each remote.
 */
import type { ApolloClient } from '@apollo/client';

/* ------------------------------------------------------------------ remotes */

export const REMOTE_NAMES = ['account', 'payments', 'shop', 'support'] as const;
export type RemoteName = (typeof REMOTE_NAMES)[number];

export type RemoteFramework = 'react' | 'vue';

/** One entry in the shell's runtime manifest (remotes.manifest.json). */
export interface RemoteManifestEntry {
  /** Federation name, also the key used in routes, events and the inspector. */
  name: RemoteName;
  /** Human title used in navigation and fallbacks. */
  title: string;
  /** URL of the remote's Module Federation manifest (mf-manifest.json). */
  entry: string;
  /** Semver range of remote versions this shell is known to work with, e.g. "^1.0.0". */
  version: string;
  /** Fictional owning team, shown in the inspector. */
  team: string;
  /** Route prefix in the shell that renders this remote. */
  route: string;
  /** How the shell mounts it: React remotes are rendered as components, others through the mount contract. */
  framework: RemoteFramework;
  /** The exposed module, e.g. "./App" (React) or "./mount" (framework agnostic). */
  expose: './App' | './mount';
}

export interface RemoteManifest {
  schemaVersion: 1;
  /** Where this manifest was built or edited (informational). */
  generatedAt?: string;
  remotes: RemoteManifestEntry[];
}

/* --------------------------------------------------------------------- auth */

export interface NimbusUser {
  id: string;
  name: string;
  email: string;
}

export interface NimbusAuth {
  user: NimbusUser;
  token: string;
  signOut(): void;
}

export type Theme = 'dark' | 'light';

export type RemoteView = 'full' | 'summary';

/* ------------------------------------------------------------------- events */

export type ToastTone = 'info' | 'success' | 'error';

/** Every cross-remote event. Payloads are plain JSON so any framework can emit and consume them. */
export interface NimbusEvents {
  /** Shop changed the line's plan (now, or from the next cycle); Account refreshes usage and the plan banner. */
  'plan:changed': { planId: string; planName: string; timing: 'NOW' | 'NEXT_CYCLE' };
  /** Shop checked out add-ons; Account refreshes usage. */
  'addons:purchased': { orderIds: string[]; addOnIds: string[]; dataGbAdded: number };
  /** Payments took a payment; the shell updates the Payments badge. balanceCents > 0 means money is still owed. */
  'payment:completed': { paymentId: string; amountCents: number; balanceCents: number };
  /** Shop's cart size changed; the shell shows a count on the Shop link. */
  'cart:updated': { count: number };
  /** The shell switched theme; foreign (non-React) remotes listen for this. */
  'theme:changed': { theme: Theme };
  /** Any remote can ask the shell to show a toast. */
  toast: { message: string; tone?: ToastTone };
}

export type EventName = keyof NimbusEvents;

export type Handler<P> = (payload: P) => void;

export interface EventBus<M extends object = NimbusEvents> {
  on<K extends keyof M>(type: K, handler: Handler<M[K]>, options?: { replay?: boolean }): () => void;
  once<K extends keyof M>(type: K, handler: Handler<M[K]>): () => void;
  off<K extends keyof M>(type: K, handler: Handler<M[K]>): void;
  emit<K extends keyof M>(type: K, payload: M[K]): void;
  /** The last payload emitted for a type, if any. */
  last<K extends keyof M>(type: K): M[K] | undefined;
  listenerCount(type?: keyof M): number;
  /** Observe every event (devtools only: the inspector's event log uses it). */
  tap(observer: (type: keyof M, payload: M[keyof M]) => void): () => void;
  clear(): void;
}

/* -------------------------------------------------------------- remote props */

export interface RemoteConfig {
  /** "mock" serves the Nimbus schema from MSW in the browser; "live" talks to the deployed Nimbus API. */
  apiMode: 'mock' | 'live';
  /** The GraphQL endpoint (an absolute URL in live mode). */
  apiUrl: string;
}

/** What the shell hands every remote. Framework-free, so React and Vue remotes receive the same object. */
export interface RemoteContext {
  /** The shell's Apollo Client: one cache, one auth link, shared by every remote. */
  client: ApolloClient;
  auth: NimbusAuth;
  bus: EventBus<NimbusEvents>;
  theme: Theme;
  /** The route prefix this remote is mounted under, e.g. "/payments". */
  basePath: string;
  /** "summary" is the compact card used on the shell's overview page; "full" is the remote's own route. */
  view: RemoteView;
  config: RemoteConfig;
  /** Navigate within the shell (so remotes never import the shell's router). */
  navigate(to: string): void;
}

/** Props of a React remote's default export (exposed as "./App"). */
export type ReactRemoteProps = RemoteContext;

/** Returned by a framework-agnostic remote's mount(). */
export interface MountHandle {
  update(next: Partial<RemoteContext>): void;
  unmount(): void;
}

/** The framework-agnostic contract, exposed as "./mount". */
export type MountFn = (el: HTMLElement, ctx: RemoteContext) => MountHandle | Promise<MountHandle>;

export interface MountModule {
  mount: MountFn;
}
