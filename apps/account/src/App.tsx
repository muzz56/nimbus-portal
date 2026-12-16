import { gql } from '@apollo/client';
import { ApolloProvider, useQuery } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Amount, Badge, Button, Card, EmptyState, Meter, Notice, PageHeader, Row, Rows, Skeleton, UsageRing, formatDate, formatPhone, formatRelative } from '@nimbus/ui';
import { ArrowRight, Check, Plus, Smartphone } from 'lucide-react';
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
          device {
            sku
            device {
              id
              name
            }
            color {
              id
              name
              hex
            }
            storageLabel
            since
            financing {
              monthlyPayment {
                cents
              }
              monthsLeft
              remaining {
                cents
              }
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
  device: LineDevice | null;
}
interface LineDevice {
  sku: string;
  device: { id: string; name: string };
  color: { id: string; name: string; hex: string } | null;
  storageLabel: string;
  since: string | null;
  financing: { monthlyPayment: { cents: number }; monthsLeft: number; remaining: { cents: number } } | null;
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

const ICON = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;

/** Data gets the ring (it's the one that runs out); talk, text and hotspot are meters beside it. */
function UsageBlock({ usage, ringSize, showHotspot }: { usage: Usage; ringSize: number; showHotspot?: boolean }) {
  return (
    <div className="acc-usage">
      <UsageRing label="Data" used={usage.data.used} total={usage.data.allowance} unit={usage.data.unit} color="brand" size={ringSize} />
      <div className="acc-meters">
        <Meter label="Talk" used={usage.minutes.used} total={usage.minutes.allowance} unit={usage.minutes.unit} color="info" />
        <Meter label="Text" used={usage.texts.used} total={usage.texts.allowance} unit={usage.texts.unit} color="success" />
        {showHotspot && <Meter label="Hotspot" used={usage.hotspot.used} total={usage.hotspot.allowance} unit={usage.hotspot.unit} color="muted" />}
      </div>
    </div>
  );
}

function Loading({ summary }: { summary: boolean }) {
  return (
    <Card title={summary ? 'Your plan' : undefined}>
      <div className="acc-usage" aria-hidden="true">
        <Skeleton height={summary ? 144 : 168} width={summary ? 144 : 168} radius={999} />
        <div className="acc-meters">
          {[0, 1].map((i) => (
            <div key={i} style={{ display: 'grid', gap: 10 }}>
              <Skeleton height={14} width="60%" />
              <Skeleton height={6} />
            </div>
          ))}
        </div>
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
  const resets = formatRelative(line.cycleEnd);
  const suspended = line.status === 'SUSPENDED';

  if (summary) {
    return (
      <Card
        className="acc-summary"
        title={`${line.plan.name} plan`}
        description={`${number} · resets ${resets}`}
        action={
          <Button variant="tertiary" size="sm" icon={<ArrowRight {...ICON} />} onClick={() => props.navigate(props.basePath)}>
            Usage
          </Button>
        }
      >
        {flash && (
          <p className="acc-flash" role="status">
            <Check {...ICON} /> {flash}
          </p>
        )}
        <UsageBlock usage={line.usage} ringSize={144} showHotspot />
        {suspended ? (
          <div className="acc-low">
            <Notice
              tone="bad"
              title="Line suspended"
              action={
                <Button size="sm" variant="secondary" onClick={() => props.navigate('/payments')}>
                  Pay now
                </Button>
              }
            />
          </div>
        ) : dataLeft !== null && dataLeft < 5 && (
          <div className="acc-low">
            <Notice
              tone="warn"
              title={`${fmtNum(dataLeft)} GB left until ${formatDate(line.cycleEnd)}`}
              action={
                <Button size="sm" variant="secondary" onClick={() => props.navigate('/shop')}>
                  Add data
                </Button>
              }
            />
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="acc">
      <PageHeader title="Account" description={`Usage, plan and profile for ${number}`} />

      {flash && (
        <Notice tone="ok" title={flash}>
          Sent by the Shop remote over the event bus.
        </Notice>
      )}

      {suspended && (
        <Notice
          tone="bad"
          title="Your line is suspended"
          action={
            <Button size="sm" onClick={() => props.navigate('/payments')}>
              Pay balance
            </Button>
          }
        >
          Calls, texts and data are paused until the balance on the account is paid. Paying it turns the line back on straight away.
        </Notice>
      )}

      <div className="acc-top">
        <Card
          title="This month’s usage"
          description={`${line.daysLeftInCycle} days left · resets ${formatDate(line.cycleEnd)}`}
          action={
            <Button variant="tonal" size="sm" icon={<Plus {...ICON} />} onClick={() => props.navigate('/shop')}>
              Add data
            </Button>
          }
        >
          <UsageBlock usage={line.usage} ringSize={168} showHotspot />
        </Card>

        <Card className="acc-plan" eyebrow="Current plan" title={line.plan.name}>
          <p className="acc-plan__price">
            <Amount cents={line.plan.price.cents} size="lg" />
            <span className="muted"> /month</span>
          </p>
          <p className="acc-plan__renew muted small">
            Renews {formatDate(line.cycleEnd)}
            {line.pendingPlan && (
              <>
                {' '}
                · switching to <strong>{line.pendingPlan.name}</strong>
              </>
            )}
          </p>
          <ul className="acc-perks" aria-label="Plan perks">
            {line.plan.perks.map((f) => (
              <li key={f}>
                <Check size={16} strokeWidth={2} aria-hidden />
                {f}
              </li>
            ))}
          </ul>
          <Button variant="secondary" block onClick={() => props.navigate('/shop?tab=plans')}>
            Change plan
          </Button>
        </Card>
      </div>

      <div className="acc-grid">
        <Card title="Line" flush>
          <Rows label="Line details">
            <Row label="Status">
              <Badge tone={line.status === 'ACTIVE' ? 'ok' : 'warn'} dot>
                {STATUS_LABEL[line.status]}
              </Badge>
            </Row>
            <Row label="Number">
              <span className="tnum">{number}</span>
            </Row>
            <Row label="SIM">{line.simType === 'ESIM' ? 'eSIM' : line.simType ? 'Physical SIM' : 'Not set'}</Row>
            <Row label="Account number" hint={me.account?.status === 'PAYMENT_DUE' ? 'A payment is due' : undefined}>
              <span className="tnum">{me.account?.accountNumber}</span>
            </Row>
            <Row label="Add-ons">{line.addOns.length ? line.addOns.map((a) => a.addOn.name).join(', ') : 'None'}</Row>
          </Rows>
        </Card>
        <PhoneCard device={line.device} onUpgrade={() => props.navigate('/shop?tab=upgrade')} />
        <Card title="Profile" flush>
          <Rows label="Profile">
            <Row label="Name">{me.name}</Row>
            <Row label="Email">{me.email}</Row>
            <Row label="Contact number">
              <span className="tnum">{formatPhone(me.phone) || 'Not set'}</span>
            </Row>
            <Row label="Customer since">{formatDate(me.createdAt)}</Row>
          </Rows>
        </Card>
      </div>
    </div>
  );
}

const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const dollars = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`);

/** The phone on the line, from Subscription.device, with what is left to pay on it. */
function PhoneCard({ device, onUpgrade }: { device: LineDevice | null; onUpgrade(): void }) {
  return (
    <Card
      title="Phone"
      flush
      action={
        <Button variant="tertiary" size="sm" icon={<ArrowRight {...ICON} />} onClick={onUpgrade}>
          Upgrade
        </Button>
      }
    >
      {device ? (
        <Rows label="Phone on this line">
          <Row label="Model">
            <span className="acc-phone">
              {device.color && <span className="acc-swatch" style={{ background: device.color.hex }} aria-hidden="true" />}
              {device.device.name}
            </span>
          </Row>
          <Row label="Finish and storage">{[device.color?.name, device.storageLabel].filter(Boolean).join(' · ')}</Row>
          <Row label="Payments" hint={device.financing ? `${dollars(device.financing.remaining.cents)} to go` : undefined}>
            {device.financing ? (
              <span className="tnum">
                {dollars(device.financing.monthlyPayment.cents)}/mo · {device.financing.monthsLeft} left
              </span>
            ) : (
              'Paid off'
            )}
          </Row>
          {device.since && <Row label="On this line since">{formatDate(device.since)}</Row>}
        </Rows>
      ) : (
        <p className="acc-phone-empty muted small">We don’t know which phone is on this line. Phones bought from Nimbus show up here.</p>
      )}
    </Card>
  );
}

/** A signed-in customer with no line yet (Jo in the demo data). */
function NoLine(props: ReactRemoteProps & { summary: boolean; name: string }) {
  const body = (
    <EmptyState
      icon={<Smartphone size={22} strokeWidth={1.75} aria-hidden />}
      title="No active line yet"
      action={
        <Button size="sm" variant="secondary" onClick={() => props.navigate('/shop?tab=plans')}>
          Browse plans
        </Button>
      }
    >
      Usage and plan details show up here once a line is activated.
    </EmptyState>
  );
  if (props.summary) return <Card title="Your plan">{body}</Card>;
  return (
    <div className="acc">
      <PageHeader title="Account" description={`Welcome, ${props.name}`} />
      <Card>{body}</Card>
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
