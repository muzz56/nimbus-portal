import type { RemoteName } from '@nimbus/contracts';
import { useEffect } from 'react';
import { RemoteSlot } from '../federation/RemoteSlot';
import { registry } from '../federation/registry';

/** A route owned entirely by one remote. The remote renders its own <h1>. */
export function RemotePage({ name }: { name: RemoteName }) {
  const entry = registry.find(name);
  useEffect(() => {
    if (entry) document.title = `${entry.title} · Nimbus My Account`;
  }, [entry]);
  return <RemoteSlot name={name} view="full" />;
}
