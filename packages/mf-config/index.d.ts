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
export declare const THEME_BOOT_SCRIPT: string;
export declare const THEME_BOOT_STYLE: string;
export declare const themeBootTags: { tag: 'script' | 'style'; children: string; head: true; append: false }[];
