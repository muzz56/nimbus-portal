import { PageHeader } from '@nimbus/ui';
import { useEffect } from 'react';
import { RemoteSlot } from '../federation/RemoteSlot';
import { registry } from '../federation/registry';
import { useShell } from '../ShellContext';

const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');

/** One page, four independently deployed remotes (three React, one Vue). Open the inspector here. */
export function Overview() {
  const { auth } = useShell();
  useEffect(() => {
    document.title = 'Overview · Nimbus My Account';
  }, []);
  const has = (n: string) => Boolean(registry.find(n));
  const firstName = auth?.user.name.split(' ')[0] ?? 'there';
  const now = new Date();
  return (
    <>
      <PageHeader
        title={`${greeting(now.getHours())}, ${firstName}`}
        description="Your bill, your line and anything waiting on you."
        meta={now.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })}
      />
      <div className="overview-grid">
        {has('payments') && (
          <div className="area-payments">
            <RemoteSlot name="payments" view="summary" />
          </div>
        )}
        {has('account') && (
          <div className="area-account">
            <RemoteSlot name="account" view="summary" />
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
