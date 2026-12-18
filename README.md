# Nimbus My Account

A self-care portal for Nimbus Mobile, built as **micro-frontends with Module Federation 2.0**. A React host shell loads four remotes at runtime. Each remote is built, versioned and deployed on its own, and one of them is written in Vue.

Fictional brand and data. Built with AI-assisted engineering (Claude Code).

**Live:** [nimbus-my-account.vercel.app](https://nimbus-my-account.vercel.app) · **API:** [nimbus-api](https://github.com/muzz56/nimbus-api), the GraphQL backend shared with the other Nimbus projects

![Overview: four remotes composed by the shell](docs/overview.png)

| | Remote | Team (fictional) | Framework | What it does |
|---|---|---|---|---|
| Host | `apps/shell` | Platform | React 19 | Nav, sign-in, theming, routes, runtime manifest, inspector, outage simulator |
| Remote | `apps/account` | Orbit | React 19 | Data ring and usage meters, current plan, line status, profile |
| Remote | `apps/payments` | Ledger | React 19 | Balance and credit, upcoming bill, auto-pay, card management (tokenized), paginated history |
| Remote | `apps/shop` | Storefront | React 19 | Add-ons cart and checkout, plan changes, phone upgrade (eligibility → device → trade-in → financing → tracking) |
| Remote | `apps/support` | Beacon | **Vue 3** | Help topics, contact sheet, short survey; mounted through a framework-agnostic contract |

## Design

The portal uses the shared **Nimbus Mobile** brand: Flare coral (`#FF5A36`) on warm ash neutrals, Schibsted Grotesk for display and Instrument Sans for text, and Lucide icons at one size and stroke. Every colour, type step, radius, space and duration comes from `packages/ui/src/brand/tokens.css`, a verbatim copy of the brand tokens (`pnpm --filter @nimbus/ui sync-brand` refreshes it). `packages/ui/src/tokens.css` adds only what a dense, calm console needs on top: a tighter type scale (13–14px UI, 11px labels), 8px radii, hairline borders with flat surfaces (shadows only on floating layers), 32px controls that grow to 44px on touch screens, motion capped at 150 ms, data-colour order and layout sizes.

There is one token file and one class set (`nui-*`), and all five apps use them, Vue included. So nothing on screen shows where one team's app ends and the next begins. Only the inspector (<kbd>Alt</kbd><kbd>Shift</kbd><kbd>I</kbd>) draws those seams, in a dashed blue that never appears anywhere else.

| Before | After |
|---|---|
| ![Overview before](docs/before/overview-1440-dark.png) | ![Overview after](docs/after/overview-1440-dark.png) |
| ![Overview light before](docs/before/overview-1440-light.png) | ![Overview light after](docs/after/overview-1440-light.png) |
| ![Mobile before](docs/before/overview-375-dark.png) | ![Mobile after](docs/after/overview-375-dark.png) |

**What was wrong, and what changed**

1. **Borrowed palette.** Navy and lavender with gold accents read as a generic template, and they belonged to another project. It is now Flare coral on warm neutrals, and Flare is a fill only: text on it is near-black, and coral text uses the darker `brandText` shade, so contrast stays AA in both themes.
2. **One typeface, all bold.** Headings, labels and numbers fought each other. Now a display face is paired with a text face, there is a fixed type scale, and every figure uses tabular numerals.
3. **ALL CAPS eyebrows on every card.** These are gone. Cards use a sentence-case title plus a one-line description; small caps labels appear only on KPI tiles and table heads.
4. **Identical rounded cards in a uniform grid.** The overview is now a 12-column layout weighted by importance: the bill gets 5 columns and the line gets 7, then shop and support. Shop add-ons are grouped rows inside one card instead of a card grid, and plans are a single comparison table.
5. **Top nav that didn't scale.** A 224px sidebar holds the lockup, a search trigger, nav with live badges, demo tools and the signed-in customer, and collapses to a 60px icon rail (remembered per browser). <kbd>⌘</kbd>/<kbd>Ctrl</kbd><kbd>K</kbd> opens a command palette to jump to any section or run a shell action. Below 1024px it becomes a top bar with search and a Menu drawer, plus a bottom tab bar with 44px targets.
6. **Three identical rings.** Talk and text are unlimited, so their rings said nothing. Data, the one that runs out, keeps the ring. Talk, text and hotspot became horizontal meters, with a striped track when a meter is unlimited.
7. **Money as plain text.** Amounts now use a smaller top-aligned `$` and muted cents. Credits are green with a sign, and the history table aligns amounts right.
8. **Numbers buried in cards.** Account and Payments open with a strip of KPI tiles (value, unit, hint, a tiny sparkline or meter); counters animate once per session and never under reduced motion. Payment history is a compact table with a sticky header, sortable date and amount columns, and row hover. Filters and tabs are segmented controls, and each remote's loading skeleton is sized like the loaded card, so nothing shifts.
9. **Every button a pill of the same weight.** There is now at most one primary action per screen. Secondary and tonal buttons handle list actions, and card headers use tertiary text links.
10. **Hand-drawn icons, emoji-like glyphs, a placeholder logo.** All icons are Lucide (16–18px, 1.75 stroke). The logo is the Nimbus signal-cloud mark and wordmark. The favicon and a 1200×630 OG image use them too.
11. **Thin states.** Empty, loading, error and success states are now designed. Examples: an empty cart, no line yet (Jo), no transactions, a search with no match, skeletons shaped like the content, and a remote outage card. Toasts carry an icon and can be dismissed.

Checked after the redesign at 360, 375, 390, 768, 1280 and 1440 in both themes:
- No horizontal scroll on any route, and no console errors.
- axe finds no WCAG A/AA violations (the Playwright `a11y` spec).
- Motion is 100 to 150ms ease-out on transform and opacity only, and `prefers-reduced-motion` turns it off.
- Every control has a visible focus ring and works from the keyboard. Shop tabs use arrow keys, and the inspector has a shortcut.

More after screenshots are in [`docs/after/`](docs/after): account, payments, shop, plans (light), support, inspector, outage, tablet and phone.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    direction TB
    Shell["Shell (host)<br/>React 19 · router · Apollo Client<br/>theme · auth · inspector"]
    Bus(("@nimbus/events<br/>typed event bus"))
    UI["@nimbus/ui<br/>design system<br/>(shared singleton)"]
    subgraph Remotes["Remotes, loaded at runtime"]
      direction TB
      A["account<br/>React"]
      P["payments<br/>React"]
      S["shop<br/>React"]
      U["support<br/>Vue 3 · mount()/unmount()"]
    end
    Shell -- "ReactRemoteProps / RemoteContext<br/>(client, auth, bus, theme, navigate)" --> Remotes
    Remotes <--> Bus
    Shell <--> Bus
    Shell -.uses.-> UI
    Remotes -.uses.-> UI
  end

  Manifest[["remotes.manifest.json<br/>(fetched at startup, no-cache)"]]
  MF[["each remote's mf-manifest.json<br/>(version + hashed entry)"]]
  API[("nimbus-api<br/>GraphQL")]
  Mock[("MSW mock<br/>same schema")]

  Shell -- "1. which remotes, where" --> Manifest
  Shell -- "2. registerRemotes + loadRemote" --> MF
  Shell -- "Apollo Client (one cache)" --> API
  Shell -. "?mock, or /api/health fails" .-> Mock
```

Each box under **Remotes** is its own Vercel project with its own URL. The shell knows them only through `remotes.manifest.json`.

### How the pieces fit

- **Runtime manifest.** At startup the shell fetches `/remotes.manifest.json` (name, route, team, framework, entry URL, accepted version range) and calls `registerRemotes()` from `@module-federation/enhanced/runtime`. There are no remotes in the build config (`remotes: {}`). The manifest is validated: bad entries are dropped, URLs must be https outside localhost, and routes can't clash. If the fetch fails, the shell uses the last good copy from `localStorage`.
- **Live versions.** The shell reads each remote's real version from that remote's own `mf-manifest.json` (`metaData.buildInfo.buildVersion`, taken from its `package.json`). It checks the version against the range in the shell manifest and shows both in the inspector.
- **Shared singletons.** `react`, `react-dom`, `react/jsx-runtime`, `@nimbus/ui` and `@nimbus/events` are `singleton: true, strictVersion: true`. Apollo Client and `graphql` are singletons with looser version rules. The shared config lives in one place (`packages/mf-config`) and reads versions from installed packages, so the shell and remotes cannot drift apart.
- **Types across the boundary.** Every remote builds its exposed module's types with the MF dts plugin (`@mf-types.zip`). Shared contracts (`RemoteContext`, `ReactRemoteProps`, `MountFn`, event payloads) live in `packages/contracts`.
- **One data layer.** Apollo Client lives in the shell (auth link, error link, cache policies) and is passed to every remote, so all remotes share one normalized cache and one token. Remotes own their own queries and never import each other.
- **Typed event bus.** `@nimbus/events` is a tiny typed pub/sub pinned on `globalThis`, so every remote gets the same instance. Shop emits `plan:changed` and Account refreshes its banner. Payments emits `payment:completed` and the shell's Payments badge flips from *Due* to *Paid*. `replay: true` hands a late-mounting remote the last event it missed.
- **Framework-agnostic contract.** React remotes expose a component (`./App`). The Vue remote exposes `./mount`, which takes `(element, context)` and returns `{ update, unmount }`. The shell renders both through the same `RemoteSlot`.
- **Failure isolation.** Each remote renders inside its own `ErrorBoundary` + `Suspense`. If a remote fails to load or throws, only that card shows a fallback with **Retry**. Everything else keeps working.

![Payments down, the rest of the page still works](docs/outage.png)

### Demo tooling

- **Micro-frontend inspector**: press **Alt + Shift + I**, click **Inspect**, or add `?inspect` to the URL. It outlines each remote and shows its name, team, live version, accepted range, load time and status. It also lists the shared singletons and a live log of bus events.
- **Simulate remote outage**: open **Demo** and switch off any remote, or add `?outage=payments`. The shell re-registers that remote against a URL that doesn't exist, so the outage is a real network failure. **End simulated outage** recovers without a reload.
- **Demo customers**: on the sign-in screen, Alex (healthy account), Sam (payment due, suspended line, card that declines) and Jo (no line yet) each exercise different paths.
- **Live data / Offline demo**: a badge in the sidebar, the phone top bar and the sign-in screen says which backend the tab is on. Click it for why, and to switch.
- **End my demo session** (offline demo only, under **Demo**): expires the sandbox the way the live API does after an hour, so you can see the sign-in screen explain it.

## Why micro-frontends here, and what they cost

A carrier's self-care site is a good fit. Account, billing, commerce and support usually belong to different teams, with different release rhythms and risk levels. Payments changes are reviewed carefully; Shop runs promos weekly.

**What you get**
- **Independent deploys.** A team ships its remote without rebuilding or redeploying the shell (proved below).
- **Fault isolation.** A broken Shop doesn't take down Payments.
- **Clear ownership.** Each remote has its own repo folder, Vercel project, version and team label. Coupling happens only through `contracts` and the event bus.
- **Gradual tech choices.** Support runs Vue 3 inside a React shell, which is the path a team would take to migrate one area at a time.

**What it costs**
- **More moving parts.** Five deploys, a manifest, CORS, cache headers and version ranges to keep right.
- **Shared-dependency discipline.** React must be one copy, so upgrading React is a coordinated change across all remotes (`strictVersion` makes a mismatch fail loudly rather than silently loading two copies).
- **Runtime failure modes.** Something that would be a compile error in a monolith becomes a network or version error at runtime. That is why the manifest is validated, versions are checked, and every remote sits behind an error boundary.
- **UX consistency takes effort.** The shared `@nimbus/ui` singleton and design tokens keep the remotes looking like one product.
- **Performance overhead.** Each remote adds a manifest request and an entry chunk. They are small (about 60 ms each locally) and load in parallel, but a single bundle would be smaller.

For a site this size built by one person, a monolith would be simpler. The point here is to show the architecture a multi-team org would need, with the trade-offs handled honestly.

### Why Module Federation 2.0 (via the Rsbuild plugin)

- **Runtime API.** `registerRemotes` / `loadRemote` let the shell discover remotes from a manifest at runtime, which is what makes independent deploys possible. Static remotes in a build config would mean rebuilding the shell for every URL change.
- **Manifest protocol.** Each remote publishes `mf-manifest.json` with its version, shared deps and a content-hashed entry. Only the manifest needs `no-cache`, and everything else can be cached forever.
- **Type hints.** The dts plugin generates and serves types for exposed modules.
- **Rsbuild / Rspack.** `@module-federation/rsbuild-plugin` is maintained by the Module Federation team, and Rspack builds each app in a couple of seconds. The alternatives were considered:
  - Webpack 5's built-in MF 1.0 has no manifest or runtime registration.
  - `@module-federation/vite` exists, but the Rsbuild plugin is the reference implementation, with dts and manifest support built in.
  - single-spa would add a second orchestration layer on top.

## Data

The portal speaks the **Nimbus API** GraphQL schema: `me → account → subscriptions`, a `Money` type, cursor connections, union results with typed errors, and email-code sign-in. Every operation lives next to the component that uses it.

- **Live by default.** The shell talks to the deployed nimbus-api (`https://nimbus-api-omega.vercel.app/api/graphql`, or `PUBLIC_API_URL`). Each demo sign-in gets its own private sandbox copy of that customer, so visitors never see each other's changes.
- **Offline demo as the fallback.** Before the first render the shell calls `<api>/api/health` (4 s timeout). If it fails, or the URL has `?mock`, the tab runs on the mock instead and the badge says **Offline demo**. `?mock` sticks for the tab's session; `?live` goes back. `PUBLIC_API_MODE=mock` builds a shell that never tries the API.
- **The mock.** [MSW](https://mswjs.io) intercepts `/mock-api/graphql` in the browser and executes a mock built from the **same schema**, with the same demo customers, catalog, promo codes and error messages as the live API. It persists state in `localStorage` and moves orders along on timers. If a service worker can't register (some embedded browsers block it), the shell falls back to an in-process Apollo link that runs the same mock. `NIMBUS_LIVE=1 pnpm --filter @nimbus/mock-api exec vitest run src/live.test.ts --silent=false` runs every portal query against both and lists the differences.
- **Sessions.** Access tokens last 15 minutes and refresh tokens rotate on every use. The live API answers an expired token on a query with `me: null` rather than an error, so the shell refreshes a minute before expiry (one refresh at a time, shared by every remote) and also retries once after `UNAUTHENTICATED`. When the refresh fails with `DEMO_SESSION_EXPIRED` (the sandbox is deleted an hour after last use), the shell signs out and the sign-in screen says the demo session ended; any other failure says the session expired. Either way you land back where you were after signing in.
- **Contract test.** `packages/mock-api/src/contract.test.ts` finds every `gql` operation in `apps/*/src` and validates it against both the vendored API schema (`api-schema.graphql`) and the mock's schema. If the API renames a field, this fails before anything ships. Run `pnpm --filter @nimbus/mock-api sync-schema` to pull the latest schema from a local nimbus-api checkout.
- **Cards are tokenized before they reach the API.** Payments accepts only published test numbers (for example 4242 4242 4242 4242, or 4000 0000 0000 0002 to see a decline).
  - In live mode the card goes straight to the API's public tokenization endpoint, the same pattern a processor's client SDK uses.
  - In mock mode the token is minted in the browser.
  - Either way, `addPaymentMethod` receives only the token.

## Independent deploy: proof

The shell is built once. Then **only Account** is bumped from 1.0.0 to 1.1.0, rebuilt and redeployed. The unchanged shell picks up the new version on the next page load, because it reads each remote's `mf-manifest.json` at runtime.

| Before: every remote at v1.0.0 | After: Account v1.1.0, shell not rebuilt |
|---|---|
| ![Inspector before](docs/deploy-before.png) | ![Inspector after](docs/deploy-after.png) |

To reproduce locally:

```bash
pnpm build && pnpm preview          # shell on :3000, remotes on :3001-3004
# in another terminal: bump only Account
# set "version": "1.1.0" in apps/account/package.json, then:
pnpm --filter @nimbus/account build
# reload the shell: the inspector shows account v1.1.0 (rsbuild preview serves the new dist without a restart)
```

On Vercel it works the same way. Push a change under `apps/account` only. `turbo-ignore` skips the builds of the other four projects, and the Account project redeploys. The shell's `remotes.manifest.json` still points at the same Account URL, and that URL now serves the new `mf-manifest.json`.

### What the API doesn't have yet

Nothing blocks the portal. Small gaps, handled on this side rather than by changing nimbus-api:

- **`me.phone` is null for every demo customer.** Support's callback form falls back to the number of the customer's first line.
- **No way to end a demo sandbox on demand.** The `DEMO_SESSION_EXPIRED` path can only be seen live after an hour, so the offline demo has an **End my demo session** control, and the e2e tests use it.
- **An expired access token on a query returns `me: null`, not `UNAUTHENTICATED`.** The shell refreshes before expiry, and if a query still comes back with `me: null` while signed in, it refreshes and refetches.
- **`InvalidCodeError` has no machine-readable reason**, so "already used" and "not a valid code" can only be told apart by message. The portal shows the API's message as is.

## Run it locally

Requirements: Node 22+ and pnpm 11 (`corepack enable` picks up the pinned version).

```bash
pnpm install
pnpm dev
```

Then open <http://localhost:3000> and pick a demo customer. `pnpm dev` runs all five apps through Turborepo:

| App | URL |
|---|---|
| shell | http://localhost:3000 |
| account | http://localhost:3001 |
| payments | http://localhost:3002 |
| shop | http://localhost:3003 |
| support | http://localhost:3004 |

Each remote also runs **standalone** on its own port, with a small harness that signs in a demo customer. That is how a remote team works without the shell.

| Command | What it does |
|---|---|
| `pnpm test` | Unit tests: event bus, manifest loader, card tokenizer, mock API, schema contract |
| `pnpm typecheck` | TypeScript and `vue-tsc` across every package |
| `pnpm build` | Production build of all five apps |
| `pnpm e2e` | Playwright against `pnpm preview` (desktop 1440 and mobile 375), on the offline demo so it never writes to the live API. Covers live-or-offline picking (health check down, `?mock`), an ended demo session, remotes loading, outage fallback and recovery, a cross-remote event, a payment with a declined card then a new tokenized card, a plan change, a promo code, the phone on the line, the full upgrade flow, empty states, the inspector, and an axe WCAG 2.2 AA scan of every route in dark and light themes. Set `PW_CHANNEL=chrome` to use an installed Chrome. |
| `node scripts/screenshots.mjs <name> <path> [--inspect] [--mobile] [--light] [--outage=<remote>]` | Regenerates the images in `docs/` |

## Deploy to Vercel

There are five Vercel projects, all from this one repo, one per app. Deploy the four remotes first, because the shell needs their URLs.

### For each remote (`account`, `payments`, `shop`, `support`)

1. In Vercel, select the team, then click **Add New… → Project**.
2. Next to **muzz56/nimbus-portal**, click **Import**.
3. **Project Name**: `nimbus-portal-<name>`, for example `nimbus-portal-account`.
4. **Framework Preset**: **Other**.
5. **Root Directory**: click **Edit** and choose `apps/<name>`. Leave "Include files outside the root directory" on; it is needed for the workspace packages.
6. Leave **Build and Output Settings** alone. `apps/<name>/vercel.json` sets the build command (`pnpm run build`), the output directory (`dist`) and the ignore step.
7. Under **Environment Variables**, add `ENABLE_EXPERIMENTAL_COREPACK` = `1`, so Vercel uses the pinned pnpm 11.
8. Click **Deploy**.
9. Note the production URL, for example `https://nimbus-portal-account.vercel.app`.

Each remote's `vercel.json` already sends the headers a host on another origin needs:

```json
{ "key": "Access-Control-Allow-Origin", "value": "*" },
{ "key": "Access-Control-Allow-Methods", "value": "GET, HEAD, OPTIONS" },
{ "key": "Cross-Origin-Resource-Policy", "value": "cross-origin" }
```

It also sets the caching rules:
- `mf-manifest.json`, `remoteEntry.js` and `@mf-types.*` get `Cache-Control: no-cache, must-revalidate`, so a redeploy is seen immediately.
- `/static/*` gets `public, max-age=31536000, immutable`, because those files are content-hashed.

The remotes serve only public static files, so `*` is safe. To lock it down, replace `*` with the shell's origin.

### The shell

Follow the same steps with **Root Directory** `apps/shell` and project name `nimbus-my-account` (`nimbus-portal.vercel.app` is taken by an unrelated site). Add these environment variables before deploying:

| Variable | Value |
|---|---|
| `REMOTE_ACCOUNT_URL` | `https://nimbus-portal-account.vercel.app` |
| `REMOTE_PAYMENTS_URL` | `https://nimbus-portal-payments.vercel.app` |
| `REMOTE_SHOP_URL` | `https://nimbus-portal-shop.vercel.app` |
| `REMOTE_SUPPORT_URL` | `https://nimbus-portal-support.vercel.app` |
| `PUBLIC_API_MODE` | `live` (the default; `mock` builds a shell that only runs the offline demo) |
| `PUBLIC_API_URL` | `https://nimbus-api-omega.vercel.app/api/graphql`. The API must allow the shell's origin through its `CORS_ORIGINS` variable. |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` |

At build time the shell writes `remotes.manifest.json` from the `REMOTE_*_URL` variables. Changing a remote's **URL** therefore needs a shell redeploy (**Deployments → ⋯ → Redeploy**). Changing a remote's **code or version** never does.

`ignoreCommand: npx turbo-ignore --fallback=HEAD^1` makes each project build only when its own app, or a workspace package it depends on, changed.

## Repository layout

```
apps/
  shell/       host: routing, auth, Apollo, manifest loader, registry, inspector, demo controls
  account/     React remote
  payments/    React remote (+ tokenizer tests)
  shop/        React remote
  support/     Vue 3 remote (mount/unmount contract)
packages/
  contracts/   shared TypeScript types: manifest, RemoteContext, events, mount contract
  events/      typed event bus (+ tests)
  ui/          design system on the Nimbus brand tokens (dark default, light), Lucide icons, logo; shared as a singleton
  mf-config/   ports, remote metadata, shared-dependency config for every app
  mock-api/    Nimbus schema, resolvers, MSW handlers, contract test
  harness/     standalone dev harness for remotes
e2e/           Playwright smoke and accessibility tests
docs/          README screenshots, before/ and after/ the redesign
```

## About

Follows the account-management journeys I've built at TELUS for Public Mobile and Koodo; the brand, data and code here are fictional and original.

Part of the Nimbus Mobile set:
- [Activate](https://github.com/muzz56/activate-demo), the web activation funnel
- [Nimbus](https://github.com/muzz56/nimbus-app), the React Native app
- [nimbus-api](https://github.com/muzz56/nimbus-api), the shared GraphQL backend
- this portal, the self-care web side
