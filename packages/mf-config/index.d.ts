import type { RemoteFramework, RemoteName } from '@nimbus/contracts';

export declare const PORTS: Record<'shell' | RemoteName, number>;
export declare const REMOTES: Record<
  RemoteName,
  { title: string; team: string; route: string; framework: RemoteFramework; expose: './App' | './mount'; version: string }
>;
export declare function sharedFor(
  appDir: string,
  framework?: RemoteFramework,
): Record<string, { singleton: boolean; strictVersion?: boolean; requiredVersion: string }>;
