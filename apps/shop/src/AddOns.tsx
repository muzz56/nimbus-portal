import { useMutation } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Badge, Button, Card, Notice, formatMoney } from '@nimbus/ui';
import { useRef, useState } from 'react';
import type { useCart } from './cart';
import { PURCHASE_ADD_ON, newIdempotencyKey, type AddOn, type AddOnKind, type Line, type UnionResult } from './queries';

const KIND_LABEL: Record<AddOnKind, string> = { DATA: 'Data', HOTSPOT: 'Hotspot', INTL: 'World calling', ROAM: 'Travel' };
const KIND_TONE: Record<AddOnKind, 'accent' | 'info' | 'neutral' | 'ok'> = { DATA: 'accent', HOTSPOT: 'ok', INTL: 'neutral', ROAM: 'info' };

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
      <ul className="shop-cards" aria-label="Add-ons">
        {addOns.map((a) => {
          const inCart = cart.ids.includes(a.id);
          return (
            <li key={a.id} className={`shop-card${inCart ? ' is-selected' : ''}`}>
              <Badge tone={KIND_TONE[a.kind]}>{KIND_LABEL[a.kind]}</Badge>
              <h3>{a.name}</h3>
              <p className="shop-muted">{a.description}</p>
              <div className="shop-card__foot">
                <strong>{formatMoney(a.price.cents)}</strong>
                <Button size="sm" variant={inCart ? 'secondary' : 'primary'} onClick={() => cart.toggle(a.id)} aria-pressed={inCart} aria-label={`${inCart ? 'Remove' : 'Add'} ${a.name}`}>
                  {inCart ? 'Remove' : 'Add'}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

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
            <p className="shop-muted">{receipt ? 'Anything else?' : 'Your cart is empty. Add a data top-up or a roam pass.'}</p>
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
                  <span>{formatMoney(total)}</span>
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
              <Button block loading={busy} onClick={checkout}>
                Check out
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
