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
      name: 'payments',
      exposes: { './App': './src/App.tsx' },
      shared: sharedFor(import.meta.dirname, 'react'),
      // Emits @mf-types.zip next to mf-manifest.json so the shell (or anyone) can pull this remote's prop types.
      dts: { generateTypes: true, consumeTypes: false },
    }),
  ],
  source: { define: { __REMOTE_VERSION__: JSON.stringify(pkg.version) } },
  server: { port: PORTS.payments, cors: true },
  // 'auto' resolves chunk URLs from wherever remoteEntry.js was loaded, so the same build works on any domain.
  output: { assetPrefix: 'auto' },
  dev: { assetPrefix: 'auto' },
  html: { title: 'Payments remote · Nimbus My Account', favicon: './public/favicon.svg', tags: themeBootTags },
});
