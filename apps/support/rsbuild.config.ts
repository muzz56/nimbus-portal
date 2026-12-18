import { readFileSync } from 'node:fs';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';
import { PORTS, sharedFor, themeBootTags } from '@nimbus/mf-config';
import { defineConfig } from '@rsbuild/core';
import { pluginVue } from '@rsbuild/plugin-vue';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  plugins: [
    pluginVue(),
    pluginModuleFederation({
      name: 'support',
      // Not a component: a framework-agnostic mount(el, ctx) function. The React shell never touches Vue.
      exposes: { './mount': './src/mount.ts' },
      shared: sharedFor(import.meta.dirname, 'vue'),
      dts: { generateTypes: { compilerInstance: 'vue-tsc' }, consumeTypes: false },
    }),
  ],
  source: {
    define: {
      __REMOTE_VERSION__: JSON.stringify(pkg.version),
      __VUE_OPTIONS_API__: false,
      __VUE_PROD_DEVTOOLS__: false,
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
    },
  },
  server: { port: PORTS.support, cors: true },
  output: { assetPrefix: 'auto' },
  dev: { assetPrefix: 'auto' },
  html: { title: 'Support remote (Vue) · Nimbus My Account', favicon: './public/favicon.svg', tags: themeBootTags },
});
