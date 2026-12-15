import { useEffect } from 'react';
import { RemoteSlot } from '../federation/RemoteSlot';
import { registry } from '../federation/registry';
import { useShell } from '../ShellContext';

/** One page, four independently deployed remotes (three React, one Vue). Open the inspector here. */
export function Overview() {
  const { auth } = useShell();
  useEffect(() => {
    document.title = 'Overview · Nimbus My Account';
  }, []);
  const has = (n: string) => Boolean(registry.find(n));
  const firstName = auth?.user.name.split(' ')[0] ?? 'there';
  return (
    <>
      <div className="page-head">
        <h1>Hi {firstName}</h1>
        <p className="muted">Here’s your line at a glance.</p>
      </div>
      <div className="overview-grid">
        {has('account') && (
          <div className="area-account">
            <RemoteSlot name="account" view="summary" />
          </div>
        )}
        {has('payments') && (
          <div className="area-payments">
            <RemoteSlot name="payments" view="summary" />
          </div>
        )}
        {has('shop') && (
          <div className="area-shop">
            <RemoteSlot name="shop" view="summary" />
          </div>
        )}
        {has('support') && (
          <div className="area-support">
            <RemoteSlot name="support" view="summary" />
          </div>
        )}
      </div>
    </>
  );
}
