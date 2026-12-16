import { Button, Dialog } from '@nimbus/ui';
import { useState } from 'react';
import { runtime } from '../config';
import { switchSourceUrl, type FallbackReason } from './source';

const OFFLINE_WHY: Record<FallbackReason, string> = {
  forced: 'You opened the offline demo (?mock in the address).',
  unreachable: 'The Nimbus API didn’t answer when this page loaded.',
  unconfigured: 'This build isn’t connected to the Nimbus API.',
};

const host = (url: string | null) => {
  try {
    return url ? new URL(url).host : '';
  } catch {
    return '';
  }
};

/**
 * "Live data" or "Offline demo": which backend this tab is on. Opens a short explanation with a way to switch,
 * which reloads the page (sessions don't carry between the API and the mock).
 */
export function DataSourceBadge({ className, compact = false }: { className?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const { mode, reason, liveUrl } = runtime.source;
  const live = mode === 'live';
  const label = live ? 'Live data' : 'Offline demo';

  return (
    <>
      <button
        type="button"
        className={['source-badge', live ? 'source-badge--live' : 'source-badge--offline', compact && 'source-badge--compact', className].filter(Boolean).join(' ')}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={compact ? label : undefined}
        title={live ? `Connected to ${host(liveUrl)}` : 'Running on the in-browser mock'}
      >
        <span className="source-badge__dot" aria-hidden="true" />
        <span className="source-badge__text">{compact ? (live ? 'Live' : 'Offline') : label}</span>
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        description={
          live
            ? `Everything on this page comes from the Nimbus GraphQL API at ${host(liveUrl)}.`
            : `${reason ? OFFLINE_WHY[reason] : ''} Everything runs on a mock of the same API inside your browser.`
        }
        footer={
          <>
            {live ? (
              <Button variant="secondary" onClick={() => location.assign(switchSourceUrl(location.href, 'mock'))}>
                Use the offline demo
              </Button>
            ) : (
              liveUrl && (
                <Button variant="secondary" onClick={() => location.assign(switchSourceUrl(location.href, 'live'))}>
                  {reason === 'unreachable' ? 'Try live data again' : 'Use live data'}
                </Button>
              )
            )}
            <Button onClick={() => setOpen(false)}>Done</Button>
          </>
        }
      >
        <ul className="source-facts">
          {live ? (
            <>
              <li>Each demo sign-in gets a private copy of that account. Nobody else sees your changes.</li>
              <li>The copy resets an hour after you last use it, and you’ll be asked to sign in again.</li>
            </>
          ) : (
            <>
              <li>Same people, plans and phones as the live API, with the same GraphQL operations.</li>
              <li>Changes are saved in this browser only. Demo controls can reset them.</li>
            </>
          )}
          <li>Switching reloads the page and signs you out, because sessions don’t carry between the two.</li>
        </ul>
      </Dialog>
    </>
  );
}
