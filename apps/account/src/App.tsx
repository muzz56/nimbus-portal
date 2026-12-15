import { gql } from '@apollo/client';
import { ApolloProvider, useQuery } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Badge, Button, Card, Notice, Skeleton, UsageRing, formatDate, formatPhone } from '@nimbus/ui';
import { useEffect, useState } from 'react';
import './account.css';

export const ACCOUNT_QUERY = gql`
  query AccountOverview {
    me {
      id
      name
      email
      phone
      createdAt
      account {
        id
        accountNumber
        status
        subscriptions {
          id
          phoneNumber
          status
          simType
          cycleEnd
          daysLeftInCycle
          plan {
            id
            name
            tagline
            price {
              cents
              formatted
            }
            perks
          }
          pendingPlan {
            id
            name
          }
          usage {
            data {
              used
              allowance
              unit
            }
            minutes {
              used
              allowance
              unit
            }
            texts {
              used
              allowance
              unit
            }
            hotspot {
              used
              allowance
              unit
            }
          }
          addOns {
            id
            expiresAt
            addOn {
              id
              name
            }
          }
        }
      }
    }
  }
`;

type Meter = { used: number; allowance: number | null; unit: string };
type Usage = { data: Meter; minutes: Meter; texts: Meter; hotspot: Meter };
interface Subscription {
  id: string;
  phoneNumber: string | null;
  status: 'ACTIVE' | 'CANCELLED' | 'PENDING_ACTIVATION' | 'SUSPENDED';
  simType: 'ESIM' | 'HAVE_SIM' | 'SHIP' | null;
  cycleEnd: string;
  daysLeftInCycle: number;
  plan: { id: string; name: string; tagline: string; price: { cents: number; formatted: string }; perks: string[] };
  pendingPlan: { id: string; name: string } | null;
  usage: Usage;
  addOns: { id: string; expiresAt: string; addOn: { id: string; name: string } }[];
}
interface AccountData {
  me: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    createdAt: string;
    account: { id: string; accountNumber: string; status: 'ACTIVE' | 'PAYMENT_DUE' | 'SUSPENDED'; subscriptions: Subscription[] } | null;
  } | null;
}

const STATUS_LABEL: Record<Subscription['status'], string> = {
  ACTIVE: 'Active',
  CANCELLED: 'Cancelled',
  PENDING_ACTIVATION: 'Activating',
  SUSPENDED: 'Suspended',
};

// Events this remote has already shown, so replaying the last one on mount never repeats a notice.
const seen = new WeakSet<object>();

/** Listens for other remotes' events and refetches. Account never imports Shop: the bus is the only coupling. */
function useCrossRemoteRefresh(props: ReactRemoteProps, refetch: () => unknown) {
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    const show = (payload: object, message: string) => {
      void refetch();
      if (seen.has(payload)) return;
      seen.add(payload);
      setFlash(message);
    };
    // replay: true delivers an event that fired before this remote mounted (e.g. a plan change made on the Shop route).
    const offPlan = props.bus.on('plan:changed', (p) => show(p, `Plan changed to ${p.planName}`), { replay: true });
    const offAddOns = props.bus.on('addons:purchased', (p) => show(p, p.dataGbAdded > 0 ? `+${p.dataGbAdded} GB added to this month` : 'Add-ons are active on your line'), {
      replay: true,
    });
    return () => {
      offPlan();
      offAddOns();
    };
  }, [props.bus, refetch]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 8000);
    return () => clearTimeout(t);
  }, [flash]);
  return flash;
}

function Rings({ usage, size }: { usage: Usage; size: number }) {
  return (
    <div className="acc-rings">
      <UsageRing label="Data" used={usage.data.used} total={usage.data.allowance} unit={usage.data.unit} color="accent" size={size} />
      <UsageRing label="Talk" used={usage.minutes.used} total={usage.minutes.allowance} unit={usage.minutes.unit} color="sky" size={size} />
      <UsageRing label="Text" used={usage.texts.used} total={usage.texts.allowance} unit={usage.texts.unit} color="ok" size={size} />
    </div>
  );
}

function Loading({ summary }: { summary: boolean }) {
  return (
    <Card title={summary ? 'Your plan' : undefined}>
      <div className="acc-rings" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={summary ? 104 : 140} width={summary ? 104 : 140} radius={999} />
        ))}
      </div>
      <span className="acc-sr" role="status">
        Loading your usage…
      </span>
    </Card>
  );
}

function AccountView(props: ReactRemoteProps) {
  const { data, loading, error, refetch } = useQuery<AccountData>(ACCOUNT_QUERY);
  const flash = useCrossRemoteRefresh(props, refetch);
  const summary = props.view === 'summary';
  const me = data?.me;

  if (!me && loading) return <Loading summary={summary} />;
  if (!me)
    return (
      <Notice
        tone="bad"
        title="We couldn’t load your account"
        action={
          <Button size="sm" variant="secondary" onClick={() => void refetch()}>
            Try again
          </Button>
        }
      >
        {error?.message}
      </Notice>
    );

  const line = me.account?.subscriptions.find((s) => s.status !== 'CANCELLED') ?? null;

  if (!line) return <NoLine {...props} summary={summary} name={me.name} />;

  const number = formatPhone(line.phoneNumber) || 'Number pending';
  const { data: dataMeter } = line.usage;
  const dataLeft = dataMeter.allowance === null ? null : Math.max(0, dataMeter.allowance - dataMeter.used);

  if (summary) {
    return (
      <Card
        className="acc-summary"
        eyebrow={`${number} · ${line.daysLeftInCycle} days left`}
        title={`${line.plan.name} plan`}
        action={
          <Button variant="secondary" size="sm" onClick={() => props.navigate(props.basePath)}>
            Usage details
          </Button>
        }
      >
        {flash && (
          <p className="acc-flash" role="status">
            {flash}
          </p>
        )}
        <Rings usage={line.usage} size={104} />
        {dataLeft !== null && dataLeft < 5 && (
          <Notice
            tone="warn"
            title="Running low on data"
            action={
              <Button size="sm" onClick={() => props.navigate('/shop')}>
                Add data
              </Button>
            }
          />
        )}
      </Card>
    );
  }

  return (
    <div className="acc">
      <header className="acc-head">
        <h1>Account</h1>
        <p>Usage, plan and profile for {number}</p>
      </header>

      {flash && (
        <Notice tone="ok" title={flash}>
          Sent by the Shop remote over the event bus.
        </Notice>
      )}

      <section className="acc-banner" aria-labelledby="acc-plan">
        <div>
          <p className="acc-banner__eyebrow">Current plan</p>
          <h2 id="acc-plan">{line.plan.name}</h2>
          <p className="acc-banner__price">
            {line.plan.price.formatted}
            <span>/month · renews {formatDate(line.cycleEnd)}</span>
          </p>
          {line.pendingPlan && (
            <p className="acc-banner__pending">
              Switching to <strong>{line.pendingPlan.name}</strong> on {formatDate(line.cycleEnd)}
            </p>
          )}
          <ul className="acc-features" aria-label="Plan perks">
            {line.plan.perks.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
        <Button onClick={() => props.navigate('/shop?tab=plans')}>Change plan</Button>
      </section>

      <Card title="This month’s usage" eyebrow={`${line.daysLeftInCycle} days left · resets ${formatDate(line.cycleEnd)}`}>
        <Rings usage={line.usage} size={140} />
        <p className="acc-hotspot muted small">
          Hotspot: {fmtNum(line.usage.hotspot.used)} of {line.usage.hotspot.allowance === null ? 'unlimited' : `${fmtNum(line.usage.hotspot.allowance)}`} {line.usage.hotspot.unit} used
        </p>
        <div className="acc-row">
          <Button variant="secondary" onClick={() => props.navigate('/shop')}>
            Add data
          </Button>
        </div>
      </Card>

      <div className="acc-grid">
        <Card title="Subscription">
          <dl className="acc-dl">
            <div>
              <dt>Status</dt>
              <dd>
                <Badge tone={line.status === 'ACTIVE' ? 'ok' : 'warn'}>{STATUS_LABEL[line.status]}</Badge>
              </dd>
            </div>
            <div>
              <dt>Number</dt>
              <dd>{number}</dd>
            </div>
            <div>
              <dt>SIM</dt>
              <dd>{line.simType === 'ESIM' ? 'eSIM' : line.simType ? 'Physical SIM' : 'Not set'}</dd>
            </div>
            <div>
              <dt>Account</dt>
              <dd>
                {me.account?.accountNumber}
                {me.account?.status === 'PAYMENT_DUE' && (
                  <>
                    {' '}
                    <Badge tone="warn">Payment due</Badge>
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt>Add-ons</dt>
              <dd>{line.addOns.length ? line.addOns.map((a) => a.addOn.name).join(', ') : 'None'}</dd>
            </div>
          </dl>
        </Card>
        <Card title="Profile">
          <dl className="acc-dl">
            <div>
              <dt>Name</dt>
              <dd>{me.name}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{me.email}</dd>
            </div>
            <div>
              <dt>Contact number</dt>
              <dd>{formatPhone(me.phone) || 'Not set'}</dd>
            </div>
            <div>
              <dt>Customer since</dt>
              <dd>{formatDate(me.createdAt)}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </div>
  );
}

const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** A signed-in customer with no line yet (Jo in the demo data). */
function NoLine(props: ReactRemoteProps & { summary: boolean; name: string }) {
  const body = (
    <Notice
      tone="info"
      title="No active line yet"
      action={
        <Button size="sm" onClick={() => props.navigate('/shop?tab=plans')}>
          Browse plans
        </Button>
      }
    >
      Usage and plan details appear here once a line is activated.
    </Notice>
  );
  if (props.summary) return <Card title="Your plan">{body}</Card>;
  return (
    <div className="acc">
      <header className="acc-head">
        <h1>Account</h1>
        <p>Welcome, {props.name}</p>
      </header>
      {body}
    </div>
  );
}

/** Exposed as "account/App". The shell passes its Apollo Client, so this remote shares one cache and one auth link. */
export default function App(props: ReactRemoteProps) {
  return (
    <ApolloProvider client={props.client}>
      <AccountView {...props} />
    </ApolloProvider>
  );
}
