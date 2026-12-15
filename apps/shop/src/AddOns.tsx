import { useMutation } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Amount, Button, Card, EmptyState, Notice, formatMoney } from '@nimbus/ui';
import { Check, Gauge, Globe, Plane, Plus, ShoppingBag, Wifi } from 'lucide-react';
import { useRef, useState } from 'react';
import type { useCart } from './cart';
import { PURCHASE_ADD_ON, newIdempotencyKey, type AddOn, type AddOnKind, type Line, type UnionResult } from './queries';

const KIND_LABEL: Record<AddOnKind, string> = { DATA: 'Data', HOTSPOT: 'Hotspot', INTL: 'World calling', ROAM: 'Travel' };
const KIND_ORDER: AddOnKind[] = ['DATA', 'ROAM', 'HOTSPOT', 'INTL'];
const ICON = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;
const KIND_ICON: Record<AddOnKind, React.ReactNode> = { DATA: <Gauge {...ICON} />, HOTSPOT: <Wifi {...ICON} />, INTL: <Globe {...ICON} />, ROAM: <Plane {...ICON} /> };

type Purchase = UnionResult & { id?: string; number?: string };
interface Receipt {
  orders: { number: string; name: string; cents: number }[];
  failures: { name: string; message: string }[];
}

export function AddOns({ addOns, line, creditCents, cart, props }: { addOns: AddOn[]; line: Line | null; creditCents: number; cart: ReturnType<typeof useCart>; props: ReactRemoteProps }) {
  const [purchase] = useMutation<{ purchaseAddOn: Purchase }>(PURCHASE_ADD_ON);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [payWith, setPayWith] = useState<'CARD' | 'BALANCE'>('CARD');
  // One idempotency key per add-on per checkout attempt, reused on retry, so a flaky network never double-charges.
  const keys = useRef(new Map<string, string>());
  const items = addOns.filter((a) => cart.ids.includes(a.id));
  const total = items.reduce((s, a) => s + a.price.cents, 0);
  const creditCovers = creditCents >= total && total > 0;
  const method = creditCovers ? payWith : 'CARD';

  const checkout = async () => {
    if (!line) return;
    setBusy(true);
    const result: Receipt = { orders: [], failures: [] };
    const bought: AddOn[] = [];
    // The API sells one add-on per call, so the cart becomes one order per item.
    for (const a of items) {
      const key = keys.current.get(a.id) ?? newIdempotencyKey();
      keys.current.set(a.id, key);
      try {
        const res = await purchase({ variables: { input: { addOnId: a.id, subscriptionId: line.id, payWith: method, idempotencyKey: key } } });
        const r = res.data?.purchaseAddOn;
        if (r?.__typename === 'Order' && r.id && r.number) {
          result.orders.push({ number: r.number, name: a.name, cents: a.price.cents });
          bought.push(a);
          keys.current.delete(a.id);
        } else result.failures.push({ name: a.name, message: r?.message ?? 'Not completed.' });
      } catch (err) {
        result.failures.push({ name: a.name, message: err instanceof Error ? err.message : 'Not completed.' });
      }
    }
    if (bought.length) {
      // Account and Payments refetch the data they own; Shop never touches their queries.
      await props.client.refetchQueries({ include: ['ShopCatalog', 'AccountOverview', 'PaymentsOverview', 'PaymentHistory', 'ShellBadges'] }).catch(() => {});
      const dataGbAdded = bought.filter((a) => a.kind === 'DATA' && a.unit === 'GB').reduce((s, a) => s + a.amount, 0);
      props.bus.emit('addons:purchased', { orderIds: result.orders.map((o) => o.number), addOnIds: bought.map((a) => a.id), dataGbAdded });
      props.bus.emit('toast', { message: bought.length === 1 ? `${bought[0]!.name} is active.` : `${bought.length} add-ons are active.`, tone: 'success' });
      cart.remove(bought.map((a) => a.id));
    }
    setReceipt(result);
    setBusy(false);
  };

  return (
    <div className="shop-addons">
      <Card title="Add-ons" description="One-off extras for this billing cycle. They end when your plan renews." flush>
        <div className="shop-groups">
          {KIND_ORDER.filter((k) => addOns.some((a) => a.kind === k)).map((kind) => (
            <section key={kind} className="shop-group" aria-label={KIND_LABEL[kind]}>
              <h3 className="shop-group__title">{KIND_LABEL[kind]}</h3>
              <ul className="shop-rows">
                {addOns
                  .filter((a) => a.kind === kind)
                  .map((a) => {
                    const inCart = cart.ids.includes(a.id);
                    return (
                      <li key={a.id} className={`shop-row${inCart ? ' is-selected' : ''}`}>
                        <span className={`shop-tile shop-tile--${kind.toLowerCase()}`} aria-hidden="true">
                          {KIND_ICON[kind]}
                        </span>
                        <span className="shop-row__text">
                          <strong>{a.name}</strong>
                          <span>{a.description}</span>
                        </span>
                        <Amount cents={a.price.cents} size="sm" />
                        <Button
                          size="sm"
                          variant="tonal"
                          icon={inCart ? <Check {...ICON} /> : <Plus {...ICON} />}
                          onClick={() => cart.toggle(a.id)}
                          aria-pressed={inCart}
                          aria-label={`${inCart ? 'Remove' : 'Add'} ${a.name}`}
                        >
                          {inCart ? 'Added' : 'Add'}
                        </Button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
        </div>
      </Card>

      <Card className="shop-cart" title="Your cart" headingLevel={2} as="aside">
        <div className="shop-stack">
          {receipt && receipt.orders.length > 0 && (
            <Notice tone="ok" title={receipt.orders.length === 1 ? `Order ${receipt.orders[0]!.number} confirmed` : `${receipt.orders.length} orders confirmed`}>
              {receipt.orders.map((o) => `${o.name} (${formatMoney(o.cents)})`).join(', ')}
            </Notice>
          )}
          {receipt && receipt.failures.length > 0 && (
            <Notice tone="bad" title="Some items weren’t bought">
              {receipt.failures.map((f) => `${f.name}: ${f.message}`).join(' ')} They’re still in your cart.
            </Notice>
          )}
          {!line ? (
            <p className="shop-muted">Add-ons need an active line.</p>
          ) : items.length === 0 ? (
            <EmptyState icon={<ShoppingBag size={22} strokeWidth={1.75} aria-hidden />} title={receipt ? 'Anything else?' : 'Your cart is empty'}>
              Add a data top-up before you run out, or a travel pass before your next trip.
            </EmptyState>
          ) : (
            <>
              <ul className="shop-lines">
                {items.map((a) => (
                  <li key={a.id}>
                    <span>{a.name}</span>
                    <span>{formatMoney(a.price.cents)}</span>
                  </li>
                ))}
                <li className="shop-lines__total">
                  <span>Total</span>
                  <Amount cents={total} size="md" />
                </li>
              </ul>
              {creditCovers ? (
                <fieldset className="shop-paywith">
                  <legend>Pay with</legend>
                  <label className="shop-radio">
                    <input type="radio" name="shop-paywith" checked={payWith === 'BALANCE'} onChange={() => setPayWith('BALANCE')} />
                    <span>Account credit ({formatMoney(creditCents)} available)</span>
                  </label>
                  <label className="shop-radio">
                    <input type="radio" name="shop-paywith" checked={payWith === 'CARD'} onChange={() => setPayWith('CARD')} />
                    <span>Default card</span>
                  </label>
                </fieldset>
              ) : (
                <p className="shop-muted shop-small">Charged to your default card.</p>
              )}
              <Button block size="lg" loading={busy} onClick={checkout}>
                Check out · {formatMoney(total)}
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
