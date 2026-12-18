import { gql } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import { Button, Dialog, Switch } from '@nimbus/ui';
import { useState, useSyncExternalStore } from 'react';
import { config, runtime } from '../config';
import { useShell } from '../ShellContext';
import { registry } from '../federation/registry';
import { useInspector } from '../inspector/Inspector';

/** Demo-only switches: simulate a remote outage, reset the mock data, open the inspector. */
export function DemoControls({ open, onClose }: { open: boolean; onClose(): void }) {
  const remotes = useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const inspector = useInspector();
  const client = useApolloClient();
  const { auth, refreshSession } = useShell();
  const [resetting, setResetting] = useState(false);
  const live = runtime.source.mode === 'live';
  const source = live
    ? `the live Nimbus API (${new URL(runtime.source.apiUrl).host})`
    : runtime.mockTransport === 'msw'
      ? 'the offline demo, an MSW mock of the Nimbus GraphQL schema'
      : 'the offline demo, an in-process mock of the Nimbus GraphQL schema';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Demo controls"
      description="Break things on purpose. Each remote fails independently, and the shell keeps working."
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onClose();
              if (!inspector.enabled) inspector.toggle();
            }}
          >
            Open inspector
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <fieldset className="controls-group">
        <legend>Simulate remote outage</legend>
        {remotes.map((r) => (
          <Switch
            key={r.entry.name}
            checked={r.blocked}
            onChange={(next) => registry.setBlocked(r.entry.name, next)}
            label={`Block ${r.entry.title}`}
            description={`${r.entry.team} · ${r.entry.framework === 'vue' ? 'Vue 3' : 'React'}`}
          />
        ))}
      </fieldset>
      <div className="controls-group">
        <p className="muted small">
          Data source: <strong>{source}</strong>.{' '}
          <a href={config.manifestUrl} target="_blank" rel="noreferrer">
            View the runtime manifest
          </a>
        </p>
        <Button
          variant="danger"
          size="sm"
          loading={resetting}
          onClick={async () => {
            setResetting(true);
            try {
              await client.mutate({ mutation: RESET_DEMO_DATA });
              await client.resetStore();
            } finally {
              setResetting(false);
              onClose();
            }
          }}
        >
          Reset my demo data
        </Button>
        {!live && auth && (
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              // The API ends a demo sandbox an hour after its last use; this does it now, so the expiry path can be seen.
              const { expireDemoSandbox } = await import(/* webpackChunkName: "mock-api-sandbox" */ '@nimbus/mock-api/sandbox');
              expireDemoSandbox();
              onClose();
              // What the shell does when the access token is due: refresh. The API answers DEMO_SESSION_EXPIRED.
              await refreshSession();
            }}
          >
            End my demo session
          </Button>
        )}
      </div>
    </Dialog>
  );
}

const RESET_DEMO_DATA = gql`
  mutation ResetDemoData {
    resetDemoData {
      id
    }
  }
`;
