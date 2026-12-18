import type { ComponentType } from 'react';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ReactRemoteProps, RemoteContext, RemoteName, Theme } from '@nimbus/contracts';
import { createStandaloneContext, pageTheme } from './index';

function Frame({ name, App, version }: { name: RemoteName; App: ComponentType<ReactRemoteProps>; version: string }) {
  const [ctx, setCtx] = useState<RemoteContext | null>(null);
  // The inline boot script already set data-theme (saved choice, else dark); start from it.
  const [theme, setTheme] = useState<Theme>(pageTheme);
  useEffect(() => {
    void createStandaloneContext(name).then(setCtx);
  }, [name]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('nimbus.theme', theme);
    } catch {
      /* private mode */
    }
    ctx?.bus.emit('theme:changed', { theme });
  }, [theme, ctx]);
  return (
    <>
      <header className="harness-bar">
        <p>
          <strong>{name}</strong> remote v{version}, running standalone with mock data. In production it renders inside the Nimbus My Account shell.
        </p>
        <button type="button" className="nui-btn nui-btn--tonal nui-btn--sm" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}>
          {theme === 'dark' ? 'Light' : 'Dark'} theme
        </button>
      </header>
      <main className="harness-main">{ctx ? <App {...ctx} theme={theme} /> : <p>Signing in to the mock API…</p>}</main>
    </>
  );
}

/** Render a React remote on its own page, for local development and the remote's own deployment URL. */
export function renderStandalone(name: RemoteName, App: ComponentType<ReactRemoteProps>, version: string) {
  const el = document.getElementById('root');
  if (el) createRoot(el).render(<Frame name={name} App={App} version={version} />);
}

export const harnessCss = `
body { margin: 0; background: var(--nb-bg); color: var(--nb-ink); font: var(--nb-text-body); -webkit-font-smoothing: antialiased; }
.harness-bar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; padding: 10px 16px; border-bottom: 1px dashed var(--nb-line-strong); font: var(--nb-text-small); color: var(--nb-muted); }
.harness-bar p { margin: 0; }
.harness-main { max-width: 1120px; margin: 0 auto; padding: 24px 16px 64px; }
`;
