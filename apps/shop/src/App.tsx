import { ApolloProvider, useQuery } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Amount, Button, Card, Notice, PageHeader, Skeleton, formatMoney } from '@nimbus/ui';
import { ArrowRight, Check, ChevronRight, Gauge, Plus, Smartphone } from 'lucide-react';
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

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

function Summary({ props, data }: { props: ReactRemoteProps; data: CatalogData }) {
  const cart = useCart(props.bus);
  const boosts = data.addOns.filter((a) => a.kind === 'DATA').slice(0, 2);
  return (
    <Card
      title="Shop"
      description="Top up, switch plans or upgrade your phone"
      action={
        <Button variant="tertiary" size="sm" icon={<ArrowRight {...ICON} />} onClick={() => props.navigate(props.basePath)}>
          {cart.ids.length ? `Cart (${cart.ids.length})` : 'Browse'}
        </Button>
      }
      flush
    >
      <ul className="shop-mini">
        {boosts.map((a) => {
          const inCart = cart.ids.includes(a.id);
          return (
            <li key={a.id}>
              <span className="shop-tile shop-tile--data" aria-hidden="true">
                <Gauge {...ICON} />
              </span>
              <span className="shop-mini__text">
                <strong>{a.name}</strong>
                <span>{a.description}</span>
              </span>
              <Amount cents={a.price.cents} size="sm" />
              <Button
                size="sm"
                variant="tonal"
                icon={inCart ? <Check {...ICON} /> : <Plus {...ICON} />}
                aria-pressed={inCart}
                onClick={() => cart.toggle(a.id)}
                aria-label={`${inCart ? 'Remove' : 'Add'} ${a.name}`}
              >
                {inCart ? 'Added' : 'Add'}
              </Button>
            </li>
          );
        })}
        <li>
          <button type="button" className="shop-promo" onClick={() => props.navigate(`${props.basePath}?tab=upgrade`)}>
            <span className="shop-tile" aria-hidden="true">
              <Smartphone {...ICON} />
            </span>
            <span className="shop-mini__text">
              <strong>Upgrade your phone</strong>
              <span>Trade in your current one for credit</span>
            </span>
            <ChevronRight {...ICON} />
          </button>
        </li>
      </ul>
    </Card>
  );
}

function ShopView(props: ReactRemoteProps) {
  const { data, loading, error, refetch } = useQuery<CatalogData>(CATALOG);
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ addons: null, plans: null, upgrade: null });
  const id = useId();
  const cart = useCart(props.bus);

  if (!data && loading)
    return (
      <Card title={props.view === 'summary' ? 'Shop' : undefined}>
        <div className="shop-stack">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={40} />
          ))}
        </div>
      </Card>
    );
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
      <PageHeader title="Shop" description="Add-ons, plans and new phones" meta={credit > 0 ? `${formatMoney(credit)} account credit` : undefined} />
      <div role="tablist" aria-label="Shop sections" className="nui-seg shop-tabs" onKeyDown={onKeyDown}>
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
            className="nui-seg__item shop-tab"
            onClick={() => select(t.id)}
          >
            {t.label}
            {t.id === 'addons' && cart.ids.length > 0 && <span className="nui-seg__count">{cart.ids.length}</span>}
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
