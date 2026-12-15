import '@nimbus/ui/tokens.css';
import '@nimbus/ui/styles.css';
import { createStandaloneContext } from '@nimbus/harness';
import { mount } from './mount';

// Standalone page for this remote's own URL. The shell loads ./mount through mf-manifest.json instead.
document.body.style.cssText = 'margin:0;background:var(--n-bg);color:var(--n-ink);font-family:var(--n-font)';
const root = document.getElementById('root')!;
root.style.cssText = 'max-width:1120px;margin:0 auto;padding:24px 16px 64px';
const banner = document.createElement('p');
banner.style.cssText = 'color:var(--n-muted);font-size:14px;margin:0 0 16px';
banner.textContent = `support remote v${__REMOTE_VERSION__} (Vue 3), running standalone with mock data.`;
root.before(banner);
void createStandaloneContext('support').then((ctx) => mount(root, ctx));
