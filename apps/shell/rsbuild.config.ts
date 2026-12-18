import { readFileSync } from 'node:fs';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';
import { PORTS, sharedFor, themeBootTags } from '@nimbus/mf-config';
import { defineConfig, type HtmlBasicTag, type RsbuildPlugin } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { healthUrl, liveApiUrlFor } from './src/data/defaults';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/*
 * Starts the API health check from <head>, in parallel with the JavaScript download, instead of after it.
 * bootstrap.tsx picks up window.__nimbusHealth (the no-op catch only stops an "unhandled rejection" before it does). Skipped when the tab is pinned to the offline demo (?mock),
 * matching readForcedMock() in src/data/source.ts without writing anything.
 */
const liveApiUrl = liveApiUrlFor(process.env.PUBLIC_API_MODE, process.env.PUBLIC_API_URL);
const earlyHealthTag = liveApiUrl && {
  tag: 'script',
  head: true,
  children: `(function(){try{var q=new URLSearchParams(location.search),m=q.get('mock');if(!(q.has('live')||m==='0'||m==='false')&&(m!==null||sessionStorage.getItem('nimbus.forceMock')==='1'))return;var h=fetch(${JSON.stringify(healthUrl(liveApiUrl))},{headers:{accept:'application/json'}});h.catch(function(){});window.__nimbusHealth=h}catch(e){}})()`,
};

/*
 * Tunes the async-chunk preloads Rsbuild writes into the HTML:
 * - drops chunks that only the offline demo loads (every chunk group they sit in is a mock-api* group, such as the
 *   msw vendor chunk, which the exclude pattern below can't match because it gets an id name);
 * - marks the JavaScript preloads fetchpriority="low", so they download in parallel without competing with the
 *   stylesheets and fonts the first paint needs.
 */
const pluginPreloadTuning = (): RsbuildPlugin => ({
  name: 'nimbus:preload-tuning',
  setup(api) {
    api.modifyHTMLTags(({ headTags, bodyTags }, { compilation }) => {
      const mockOnly = new Set<string>();
      for (const chunk of compilation.chunks) {
        const groups = [...chunk.groupsIterable];
        if (groups.length > 0 && groups.every((g) => /^mock-api/.test(g.name ?? ''))) for (const f of chunk.files) mockOnly.add(f);
      }
      const isPreload = (t: HtmlBasicTag, as: string) => t.tag === 'link' && t.attrs?.rel === 'preload' && t.attrs?.as === as;
      const href = (t: HtmlBasicTag) => String(t.attrs?.href ?? '');
      return {
        headTags: headTags
          .filter((t) => !(isPreload(t, 'script') && [...mockOnly].some((f) => href(t).endsWith(f))))
          .map((t) => (isPreload(t, 'script') ? { ...t, attrs: { ...t.attrs, fetchpriority: 'low' } } : t)),
        bodyTags,
      };
    });
  },
});

export default defineConfig({
  plugins: [
    pluginReact(),
    pluginPreloadTuning(),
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
  html: { template: './index.html', favicon: './public/favicon.svg', tags: [...themeBootTags, ...(earlyHealthTag ? [earlyHealthTag] : [])] },
  performance: {
    chunkSplit: { strategy: 'split-by-experience' },
    // The shell's own chunks (React, Apollo, the router, the design system...) load behind the Module Federation
    // async boundary, one after another. Preloading them from the HTML fetches them in parallel instead.
    // The mock API (offline demo only) and the latin-ext fonts (unicode-range, rarely used) are left out.
    preload: { type: 'async-chunks', exclude: [/mock-api/, /latin-ext/, /\.(?:webmanifest|pdf|txt)$/i] },
  },
});
