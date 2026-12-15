import { ApolloProvider, useQuery } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Badge, Button, Card, Notice, Skeleton, formatMoney } from '@nimbus/ui';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { AddOns } from './AddOns';
import { useCart } from './cart';
import { Plans } from './Plans';
import { CATALOG, activeLine, type CatalogData } from './queries';
import { Upgrade } from './Upgrade';
import './shop.css';

type Tab = 'addons' | 'plans' | 'upgrade';
const TABS: { id: Tab; label: string }[] = [
  { id: 'addons', label: 'Add-ons' },
  { id: 'plans', label: 'Plans' },
  { id: 'upgrade', label: 'Upgrade phone' },
];

const initialTab = (): Tab => {
  const t = new URLSearchParams(location.search).get('tab');
  return t === 'plans' || t === 'upgrade' ? t : 'addons';
};

function Summary({ props, data }: { props: ReactRemoteProps; data: CatalogData }) {
  const cart = useCart(props.bus);
  const boosts = data.addOns.filter((a) => a.kind === 'DATA').slice(0, 2);
  return (
    <Card
      title="Shop"
      eyebrow="Add-ons and upgrades"
      action={
        <Button variant="secondary" size="sm" onClick={() => props.navigate(props.basePath)}>
          {cart.ids.length ? `Cart (${cart.ids.length})` : 'Browse'}
        </Button>
      }
    >
      <ul className="shop-mini">
        {boosts.map((a) => {
          const inCart = cart.ids.includes(a.id);
          return (
            <li key={a.id}>
              <div>
                <strong>{a.name}</strong>
                <span className="shop-muted shop-small">{formatMoney(a.price.cents)}</span>
              </div>
              <Button size="sm" variant={inCart ? 'secondary' : 'primary'} aria-pressed={inCart} onClick={() => cart.toggle(a.id)} aria-label={`${inCart ? 'Remove' : 'Add'} ${a.name}`}>
                {inCart ? 'In cart' : 'Add'}
              </Button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="shop-promo" onClick={() => props.navigate(`${props.basePath}?tab=upgrade`)}>
        <Badge tone="accent">New</Badge>
        <span>Upgrade your phone with trade-in credit →</span>
      </button>
    </Card>
  );
}

function ShopView(props: ReactRemoteProps) {
  const { data, loading, error, refetch } = useQuery<CatalogData>(CATALOG);
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ addons: null, plans: null, upgrade: null });
  const id = useId();
  const cart = useCart(props.bus);

  if (!data && loading) return <Skeleton height={props.view === 'summary' ? 200 : 420} />;
  if (!data)
    return (
      <Notice
        tone="bad"
        title="Shop is having trouble"
        action={
          <Button size="sm" variant="secondary" onClick={() => void refetch()}>
            Try again
          </Button>
        }
      >
        {error?.message}
      </Notice>
    );

  if (props.view === 'summary') return <Summary props={props} data={data} />;

  const line = activeLine(data);
  const credit = Math.max(0, -(data.me?.account?.balance.cents ?? 0));

  const select = (next: Tab) => {
    setTab(next);
    props.navigate(`${props.basePath}?tab=${next}`);
  };
  // Arrow-key roving focus, per the WAI-ARIA tabs pattern.
  const onKeyDown = (e: KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    const next = TABS[(i + delta + TABS.length) % TABS.length]!.id;
    select(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="shop">
      <header className="shop-head">
        <h1>Shop</h1>
        <p className="shop-muted">
          {credit > 0 ? (
            <>
              Account credit: <strong>{formatMoney(credit)}</strong>
            </>
          ) : (
            'Add-ons, plans and new phones'
          )}
        </p>
      </header>
      <div role="tablist" aria-label="Shop sections" className="shop-tabs" onKeyDown={onKeyDown}>
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            role="tab"
            type="button"
            id={`${id}-${t.id}-tab`}
            aria-selected={tab === t.id}
            aria-controls={`${id}-${t.id}-panel`}
            tabIndex={tab === t.id ? 0 : -1}
            className="shop-tab"
            onClick={() => select(t.id)}
          >
            {t.label}
            {t.id === 'addons' && cart.ids.length > 0 && <span className="shop-tab__count">{cart.ids.length}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-${tab}-panel`} aria-labelledby={`${id}-${tab}-tab`} className="shop-panel">
        {tab === 'addons' && <AddOns addOns={data.addOns} line={line} creditCents={credit} cart={cart} props={props} />}
        {tab === 'plans' && <Plans plans={data.plans} line={line} props={props} />}
        {tab === 'upgrade' && <Upgrade props={props} />}
      </div>
    </div>
  );
}

/** Exposed as "shop/App". */
export default function App(props: ReactRemoteProps) {
  return (
    <ApolloProvider client={props.client}>
      <ShopView {...props} />
    </ApolloProvider>
  );
}
