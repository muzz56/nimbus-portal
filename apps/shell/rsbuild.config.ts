import { readFileSync } from 'node:fs';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';
import { PORTS, sharedFor, themeBootTags } from '@nimbus/mf-config';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      name: 'shell',
      // No build-time remotes: the shell reads remotes.manifest.json at startup and registers them
      // with the Module Federation runtime, so remotes deploy without a shell rebuild.
      remotes: {},
      shared: sharedFor(import.meta.dirname, 'react'),
      dts: false,
    }),
  ],
  source: { define: { __SHELL_VERSION__: JSON.stringify(pkg.version) } },
  server: { port: PORTS.shell, historyApiFallback: true },
  html: { template: './index.html', favicon: './public/favicon.svg', tags: themeBootTags },
  performance: { chunkSplit: { strategy: 'split-by-experience' } },
});
