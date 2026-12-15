import '@nimbus/ui/tokens.css';
import '@nimbus/ui/styles.css';
import { createStandaloneContext } from '@nimbus/harness';
import { mount } from './mount';

// Standalone page for this remote's own URL. The shell loads ./mount through mf-manifest.json instead.
document.body.style.cssText = 'margin:0;background:var(--nb-bg);color:var(--nb-ink);font:var(--nb-text-body);-webkit-font-smoothing:antialiased';
const root = document.getElementById('root')!;
root.style.cssText = 'max-width:1120px;margin:0 auto;padding:24px 16px 64px';
const banner = document.createElement('p');
banner.style.cssText = 'color:var(--nb-muted);font:var(--nb-text-small);margin:0 0 16px';
banner.textContent = `support remote v${__REMOTE_VERSION__} (Vue 3), running standalone with mock data.`;
root.before(banner);
void createStandaloneContext('support').then((ctx) => mount(root, ctx));
