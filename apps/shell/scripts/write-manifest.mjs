// Writes public/remotes.manifest.json, the runtime manifest the shell fetches at startup.
// Remote base URLs come from env vars (set per Vercel project); locally they default to the dev servers.
// Versions are NOT baked in here: the shell reads each remote's live version from its own mf-manifest.json,
// so a remote can ship a new version without the shell being rebuilt.
import { mkdirSync, writeFileSync } from 'node:fs';
import { PORTS, REMOTES } from '@nimbus/mf-config';

const envKey = (name) => `REMOTE_${name.toUpperCase()}_URL`;

const remotes = Object.entries(REMOTES).map(([name, meta]) => {
  const base = (process.env[envKey(name)] || `http://localhost:${PORTS[name]}`).replace(/\/+$/, '');
  return { name, ...meta, entry: `${base}/mf-manifest.json` };
});

const manifest = { schemaVersion: 1, generatedAt: new Date().toISOString(), remotes };
mkdirSync(new URL('../public/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/remotes.manifest.json', import.meta.url), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`remotes.manifest.json → ${remotes.map((r) => `${r.name}=${r.entry}`).join('  ')}`);
