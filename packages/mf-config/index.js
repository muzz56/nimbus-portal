// Build-time federation settings. Plain JS so rsbuild.config.ts can import it without a TS loader.
import { createRequire } from 'node:module';
import { join } from 'node:path';

/** Local dev ports. The shell is 3000; each remote has its own dev server. */
export const PORTS = { shell: 3000, account: 3001, payments: 3002, shop: 3003, support: 3004 };

/**
 * Static facts about each remote. URLs are not here: they come from the runtime manifest,
 * so a remote can move or redeploy without rebuilding the shell.
 */
export const REMOTES = {
  account: { title: 'Account', team: 'Team Orbit', route: '/account', framework: 'react', expose: './App', version: '^1.0.0' },
  payments: { title: 'Payments', team: 'Team Ledger', route: '/payments', framework: 'react', expose: './App', version: '^1.0.0' },
  shop: { title: 'Shop', team: 'Team Storefront', route: '/shop', framework: 'react', expose: './App', version: '^1.0.0' },
  support: { title: 'Support', team: 'Team Beacon', route: '/support', framework: 'vue', expose: './mount', version: '^1.0.0' },
};

const versionOf = (appDir, pkg) => createRequire(join(appDir, 'package.json'))(`${pkg}/package.json`).version;

/**
 * Shared dependencies. React and the design system are strict singletons: two Reacts on one page break
 * hooks, and two design systems drift visually. Versions are read from what is installed, so the
 * pnpm catalog stays the single source of truth.
 *
 * @param {string} appDir  absolute path of the app (its rsbuild.config.ts directory)
 * @param {'react' | 'vue'} framework
 */
export function sharedFor(appDir, framework = 'react') {
  const v = (pkg) => versionOf(appDir, pkg);
  const strict = (pkg) => ({ singleton: true, strictVersion: true, requiredVersion: `^${v(pkg)}` });
  const loose = (pkg) => ({ singleton: true, requiredVersion: `^${v(pkg)}` });

  // Everything here is framework free, so the Vue remote shares it with the React shell.
  const common = {
    '@nimbus/events': strict('@nimbus/events'),
    '@apollo/client': loose('@apollo/client'),
    graphql: loose('graphql'),
  };
  if (framework === 'vue') return { ...common, vue: strict('vue') };

  const react = v('react');
  return {
    ...common,
    react: { singleton: true, strictVersion: true, requiredVersion: `^${react}` },
    'react/jsx-runtime': { singleton: true, strictVersion: true, requiredVersion: `^${react}` },
    'react/jsx-dev-runtime': { singleton: true, strictVersion: true, requiredVersion: `^${react}` },
    'react-dom': strict('react-dom'),
    // Hooks and ApolloProvider live in this subpath; one copy keeps one React context.
    '@apollo/client/react': loose('@apollo/client'),
    '@nimbus/ui': strict('@nimbus/ui'),
  };
}

/**
 * Runs in <head> before any CSS or app code, so the first paint already has the right theme:
 * the visitor's saved choice (the shell's toggle writes `nimbus.theme`), otherwise dark.
 * The OS light/dark preference is deliberately not used.
 */
export const THEME_BOOT_SCRIPT =
  "(function(){var t='dark';try{var s=localStorage.getItem('nimbus.theme');if(s==='light'||s==='dark')t=s}catch(e){}document.documentElement.dataset.theme=t})()";

/**
 * The page background for each theme (the brand's --nb-bg), inlined so the canvas is never white while
 * the app's CSS is still loading.
 */
export const THEME_BOOT_STYLE =
  "html[data-theme='dark']{color-scheme:dark;background:#151312}html[data-theme='light']{color-scheme:light;background:#f8f5f2}";

/** Rsbuild `html.tags` entries that inline THEME_BOOT_SCRIPT and THEME_BOOT_STYLE at the top of <head>. */
export const themeBootTags = [
  { tag: 'script', children: THEME_BOOT_SCRIPT, head: true, append: false },
  { tag: 'style', children: THEME_BOOT_STYLE, head: true, append: false },
];
