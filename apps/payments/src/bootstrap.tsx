import '@nimbus/ui/tokens.css';
import { harnessCss, renderStandalone } from '@nimbus/harness/react';
import App from './App';

// Standalone mode: this page is what the remote's own URL shows. The shell never loads this file;
// it loads ./App through mf-manifest.json.
const style = document.createElement('style');
style.textContent = harnessCss;
document.head.append(style);
renderStandalone('payments', App, __REMOTE_VERSION__);
