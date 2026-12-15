import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Badge, Button, Card, Field, Notice, Skeleton, Steps, formatMoney } from '@nimbus/ui';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FINANCING_QUOTE, ORDER, PLACE_UPGRADE_ORDER, TRADE_IN_QUOTE, UPGRADE_START, newIdempotencyKey, type Device, type Order, type UnionResult } from './queries';
import { Timeline } from './Timeline';

const STEPS = ['Eligibility', 'Device', 'Trade-in', 'Financing', 'Tracking'];
const TITLES = ['Can you upgrade?', 'Choose a phone', 'Trade in your current phone', 'Pay and deliver', 'Track your order'];
type Condition = 'GOOD' | 'CRACKED' | 'DEAD';
const CONDITIONS: { value: Condition; label: string; hint: string }[] = [
  { value: 'GOOD', label: 'Good', hint: 'Works, light wear at most' },
  { value: 'CRACKED', label: 'Cracked', hint: 'Turns on, screen or back is damaged' },
  { value: 'DEAD', label: 'Won’t turn on', hint: 'We still recycle it for a little credit' },
];
const BRAND: Record<string, string> = { VISA: 'Visa', MASTERCARD: 'Mastercard', AMEX: 'Amex', DISCOVER: 'Discover' };

interface UpgradeData {
  upgradeEligibility: { eligible: boolean; reason: string | null; subscriptionId: string | null; devicePaymentsLeft: { cents: number }; currentPlan: { id: string; name: string } | null };
  devices: Device[];
  tradeInModels: { id: string; name: string }[];
  stores: { id: string; name: string; address: string; hours: string }[];
  me: { id: string; name: string; paymentMethods: { id: string; brand: string; last4: string; isDefault: boolean }[] } | null;
}
interface Quote {
  id: string;
  credit: { cents: number };
  model: { name: string };
}
interface FinancingData {
  financingQuote: {
    months: number;
    aprPercent: number;
    devicePrice: { cents: number };
    tradeInCredit: { cents: number };
    monthlyPayment: { cents: number };
    dueToday: { cents: number };
  };
}

function Radio({ name, checked, onChange, disabled, children }: { name: string; checked: boolean; onChange(): void; disabled?: boolean; children: ReactNode }) {
  return (
    <label className={`shop-choice${checked ? ' is-checked' : ''}${disabled ? ' is-disabled' : ''}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} />
      <span className="shop-choice__body">{children}</span>
    </label>
  );
}

function OrderTracking({ orderId, onDone }: { orderId: string; onDone(): void }) {
  // Polls while the (mock) warehouse moves the order along, and stops once the API says the order is terminal.
  const { data, stopPolling } = useQuery<{ order: Order | null }>(ORDER, { variables: { id: orderId }, pollInterval: 3000, fetchPolicy: 'network-only' });
  const order = data?.order;
  useEffect(() => {
    if (order?.isTerminal) stopPolling();
  }, [order?.isTerminal, stopPolling]);
  if (!order) return <Skeleton height={180} />;
  const failed = order.status === 'FAILED' || order.status === 'CANCELLED';
  const latest = order.events[order.events.length - 1];
  return (
    <div className="shop-stack">
      <Notice tone={failed ? 'bad' : 'ok'} title={`Order ${order.number} ${failed ? order.status.toLowerCase() : 'placed'}`}>
        {formatMoney(order.dueToday.cents)} today{order.monthly.cents > 0 ? `, then ${formatMoney(order.monthly.cents)}/mo` : ''}
        {order.delivery?.store ? ` · pickup at ${order.delivery.store.name}` : ''}
      </Notice>
      <Timeline order={order} label="Device order tracking" />
      <p className="shop-muted shop-small" aria-live="polite">
        {order.isTerminal ? (latest?.note ?? 'All done.') : `${latest?.note ?? 'Order received.'} Updates every few seconds in this demo.`}
        {order.tracking?.trackingNumber && ` Tracking: ${order.tracking.carrier ?? ''} ${order.tracking.trackingNumber}`}
      </p>
      <Button variant="secondary" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}

export function Upgrade({ props }: { props: ReactRemoteProps }) {
  const client = useApolloClient();
  const { data, loading, error } = useQuery<UpgradeData>(UPGRADE_START);
  const [step, setStep] = useState(0);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [colorId, setColorId] = useState<string | null>(null);
  const [sku, setSku] = useState<string | null>(null);
  const [tradeIn, setTradeIn] = useState(true);
  const [modelId, setModelId] = useState<string | null>(null);
  const [condition, setCondition] = useState<Condition>('GOOD');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteState, setQuoteState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const [financing, setFinancing] = useState(true);
  const [delivery, setDelivery] = useState<'SHIP' | 'PICKUP'>('SHIP');
  const [storeId, setStoreId] = useState<string | null>(null);
  const [address, setAddress] = useState({ line1: '1 Harbor Way', city: 'Seattle', state: 'WA', zip: '98101' });
  const [cardId, setCardId] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [placeOrder, orderState] = useMutation<{ placeUpgradeOrder: UnionResult & { id?: string; number?: string } }>(PLACE_UPGRADE_ORDER);
  const tradeInQuoteId = tradeIn ? (quote?.id ?? null) : null;
  const fin = useQuery<FinancingData>(FINANCING_QUOTE, { variables: { input: { sku: sku ?? '', tradeInQuoteId } }, skip: step !== 3 || !sku });
  const heading = useRef<HTMLHeadingElement>(null);
  const group = useId();
  const first = useRef(true);

  // Move focus to the step heading so keyboard and screen reader users follow the flow (not on first render).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  if (loading && !data) return <Skeleton height={240} />;
  if (!data) return <Notice tone="bad" title="Couldn’t check upgrade eligibility">{error?.message}</Notice>;

  const elig = data.upgradeEligibility;
  const cards = data.me?.paymentMethods ?? [];
  const chosenCard = cardId ?? (cards.find((c) => c.isDefault) ?? cards[0])?.id ?? null;
  const device = data.devices.find((d) => d.id === deviceId) ?? null;
  const variants = device?.variants.filter((v) => v.colorId === colorId) ?? [];
  const variant = device?.variants.find((v) => v.sku === sku) ?? null;
  const color = device?.colors.find((c) => c.id === colorId) ?? null;
  const quoteData = fin.data?.financingQuote;
  const credit = tradeIn ? (quote?.credit.cents ?? 0) : 0;
  const fullPrice = variant ? Math.max(0, variant.price.cents - credit) : 0;
  const dueToday = financing ? (quoteData?.dueToday.cents ?? 0) : fullPrice;

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const back = () => setStep((s) => Math.max(s - 1, 0));

  const pickDevice = (d: Device) => {
    setDeviceId(d.id);
    const firstInStock = d.variants.find((v) => v.inStock) ?? d.variants[0];
    setColorId(firstInStock?.colorId ?? d.colors[0]?.id ?? null);
    setSku(firstInStock?.inStock ? firstInStock.sku : null);
  };
  const pickColor = (id: string) => {
    setColorId(id);
    const v = device?.variants.find((x) => x.colorId === id && x.storageGb === variant?.storageGb && x.inStock) ?? device?.variants.find((x) => x.colorId === id && x.inStock);
    setSku(v?.sku ?? null);
  };

  const getQuote = async () => {
    if (!modelId) return;
    setQuoteState({ loading: true, error: null });
    try {
      const res = await client.query<{ tradeInQuote: UnionResult & Partial<Quote> }>({ query: TRADE_IN_QUOTE, variables: { input: { modelId, condition } }, fetchPolicy: 'network-only' });
      const r = res.data?.tradeInQuote;
      if (r?.__typename === 'TradeInQuote' && r.id && r.credit && r.model) {
        setQuote({ id: r.id, credit: r.credit, model: r.model });
        setQuoteState({ loading: false, error: null });
      } else setQuoteState({ loading: false, error: r?.message ?? 'No quote for that phone.' });
    } catch (err) {
      setQuoteState({ loading: false, error: err instanceof Error ? err.message : 'Couldn’t get a quote.' });
    }
  };

  const submitOrder = async () => {
    if (!sku || !chosenCard) return;
    setOrderError(null);
    const input = {
      sku,
      financing,
      paymentMethodId: chosenCard,
      tradeInQuoteId,
      idempotencyKey,
      delivery: delivery === 'SHIP' ? { method: 'SHIP', address: { name: data.me?.name ?? 'Nimbus customer', line2: null, ...address } } : { method: 'PICKUP', storeId },
    };
    try {
      const res = await placeOrder({ variables: { input } });
      const r = res.data?.placeUpgradeOrder;
      if (r?.__typename !== 'Order' || !r.id) return setOrderError(r?.message ?? 'Couldn’t place your order.');
      props.bus.emit('toast', { message: `Order ${r.number} placed. We’ll keep you posted.`, tone: 'success' });
      void props.client.refetchQueries({ include: ['PaymentsOverview', 'PaymentHistory', 'ShellBadges'] }).catch(() => {});
      setOrderId(r.id);
      next();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Couldn’t place your order.');
    }
  };

  const restart = () => {
    setStep(0);
    setDeviceId(null);
    setColorId(null);
    setSku(null);
    setQuote(null);
    setModelId(null);
    setOrderId(null);
    setOrderError(null);
    setIdempotencyKey(newIdempotencyKey());
  };

  const deliveryReady = delivery === 'PICKUP' ? !!storeId : /^\d{5}$/.test(address.zip) && /^[A-Za-z]{2}$/.test(address.state) && !!address.line1.trim() && !!address.city.trim();

  return (
    <Card className="shop-upgrade" headingLevel={2}>
      <Steps steps={STEPS} current={step} label="Upgrade progress" />
      <div className="shop-step">
        <h2 ref={heading} tabIndex={-1} className="shop-step__title">
          {TITLES[step]}
        </h2>

        {step === 0 && (
          <div className="shop-stack">
            <Notice tone={elig.eligible ? 'ok' : 'warn'} title={elig.eligible ? 'You’re eligible to upgrade' : 'Not eligible yet'}>
              {elig.reason ?? `Keep your ${elig.currentPlan?.name ?? ''} plan and pick a new phone.`}
            </Notice>
            {elig.eligible && (
              <p className="shop-muted">
                Device payments left on your current phone: <strong>{formatMoney(elig.devicePaymentsLeft.cents)}</strong>
              </p>
            )}
            <div className="shop-nav">
              {!elig.eligible && elig.subscriptionId && (
                <Button variant="secondary" onClick={() => props.navigate('/payments')}>
                  Go to Payments
                </Button>
              )}
              <Button onClick={next} disabled={!elig.eligible}>
                Start upgrade
              </Button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="shop-stack">
            <div role="radiogroup" aria-label="Phones" className="shop-choices">
              {data.devices.map((d) => {
                const inStock = d.variants.some((v) => v.inStock);
                return (
                  <Radio key={d.id} name={`${group}-device`} checked={deviceId === d.id} disabled={!inStock} onChange={() => pickDevice(d)}>
                    <strong>{d.name}</strong>
                    <span className="shop-muted shop-small">
                      {d.maker} · from {d.fromPrice ? formatMoney(d.fromPrice.cents) : '—'}
                    </span>
                    {!inStock && <Badge tone="warn">Out of stock</Badge>}
                  </Radio>
                );
              })}
            </div>
            {device && (
              <>
                <p className="shop-muted shop-small">{device.blurb}</p>
                <fieldset className="shop-colors">
                  <legend>Color</legend>
                  {device.colors.map((c) => (
                    <Radio key={c.id} name={`${group}-color`} checked={colorId === c.id} onChange={() => pickColor(c.id)}>
                      <span className="shop-swatch" style={{ background: c.hex }} aria-hidden="true" />
                      {c.name}
                    </Radio>
                  ))}
                </fieldset>
                <fieldset className="shop-colors">
                  <legend>Storage</legend>
                  {variants.map((v) => (
                    <Radio key={v.sku} name={`${group}-storage`} checked={sku === v.sku} disabled={!v.inStock} onChange={() => setSku(v.sku)}>
                      {v.storageLabel} · {formatMoney(v.price.cents)}
                      {!v.inStock && ' (out of stock)'}
                    </Radio>
                  ))}
                </fieldset>
              </>
            )}
            <div className="shop-nav">
              <Button variant="ghost" onClick={back}>
                Back
              </Button>
              <Button onClick={next} disabled={!sku}>
                Continue
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="shop-stack">
            <div role="radiogroup" aria-label="Trade in a phone?" className="shop-choices shop-choices--two">
              <Radio name={`${group}-trade`} checked={tradeIn} onChange={() => setTradeIn(true)}>
                <strong>Yes, trade in a phone</strong>
                <span className="shop-muted shop-small">Get credit off your new one</span>
              </Radio>
              <Radio name={`${group}-trade`} checked={!tradeIn} onChange={() => setTradeIn(false)}>
                <strong>No thanks</strong>
                <span className="shop-muted shop-small">Keep your current phone</span>
              </Radio>
            </div>
            {tradeIn && (
              <>
                <label className="shop-select">
                  <span>Your phone</span>
                  <select
                    className="nui-select"
                    value={modelId ?? ''}
                    onChange={(e) => {
                      setModelId(e.target.value || null);
                      setQuote(null);
                    }}
                  >
                    <option value="">Choose a model</option>
                    {data.tradeInModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div role="radiogroup" aria-label="Condition" className="shop-choices">
                  {CONDITIONS.map((c) => (
                    <Radio
                      key={c.value}
                      name={`${group}-cond`}
                      checked={condition === c.value}
                      onChange={() => {
                        setCondition(c.value);
                        setQuote(null);
                      }}
                    >
                      <strong>{c.label}</strong>
                      <span className="shop-muted shop-small">{c.hint}</span>
                    </Radio>
                  ))}
                </div>
                {quote ? (
                  <Notice tone="ok" title={`Trade-in credit: ${formatMoney(quote.credit.cents)}`}>
                    Applied to your new phone when we receive your {quote.model.name}.
                  </Notice>
                ) : (
                  <Button variant="secondary" loading={quoteState.loading} disabled={!modelId} onClick={getQuote}>
                    Get my quote
                  </Button>
                )}
                {quoteState.error && <Notice tone="bad" title={quoteState.error} />}
              </>
            )}
            <div className="shop-nav">
              <Button variant="ghost" onClick={back}>
                Back
              </Button>
              <Button onClick={next} disabled={tradeIn && !quote}>
                Continue
              </Button>
            </div>
          </div>
        )}

        {step === 3 && device && variant && (
          <div className="shop-stack">
            <div role="radiogroup" aria-label="Financing" className="shop-choices shop-choices--two">
              <Radio name={`${group}-fin`} checked={financing} onChange={() => setFinancing(true)}>
                <strong>{quoteData ? `${formatMoney(quoteData.monthlyPayment.cents)}/mo for ${quoteData.months} months` : 'Monthly payments'}</strong>
                <span className="shop-muted shop-small">{quoteData ? `${quoteData.aprPercent}% APR, added to your bill` : 'Getting your quote…'}</span>
              </Radio>
              <Radio name={`${group}-fin`} checked={!financing} onChange={() => setFinancing(false)}>
                <strong>Pay {formatMoney(fullPrice)} today</strong>
                <span className="shop-muted shop-small">Own it outright</span>
              </Radio>
            </div>
            {fin.error && <Notice tone="bad" title="Couldn’t get a financing quote">{fin.error.message}</Notice>}

            <div role="radiogroup" aria-label="Delivery" className="shop-choices shop-choices--two">
              <Radio name={`${group}-del`} checked={delivery === 'SHIP'} onChange={() => setDelivery('SHIP')}>
                <strong>Ship it</strong>
                <span className="shop-muted shop-small">Free 2-day shipping</span>
              </Radio>
              <Radio name={`${group}-del`} checked={delivery === 'PICKUP'} onChange={() => setDelivery('PICKUP')}>
                <strong>Pick up in store</strong>
                <span className="shop-muted shop-small">Usually ready the same day</span>
              </Radio>
            </div>
            {delivery === 'SHIP' ? (
              <fieldset className="shop-address">
                <legend>Shipping address (fictional)</legend>
                <Field label="Street" autoComplete="off" value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} />
                <div className="shop-address__row">
                  <Field label="City" autoComplete="off" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} />
                  <Field label="State" autoComplete="off" maxLength={2} value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value.toUpperCase() })} />
                  <Field label="ZIP" inputMode="numeric" autoComplete="off" maxLength={5} value={address.zip} onChange={(e) => setAddress({ ...address, zip: e.target.value.replace(/\D/g, '') })} />
                </div>
              </fieldset>
            ) : (
              <div role="radiogroup" aria-label="Store" className="shop-choices">
                {data.stores.map((s) => (
                  <Radio key={s.id} name={`${group}-store`} checked={storeId === s.id} onChange={() => setStoreId(s.id)}>
                    <strong>{s.name}</strong>
                    <span className="shop-muted shop-small">
                      {s.address} · {s.hours}
                    </span>
                  </Radio>
                ))}
              </div>
            )}

            {cards.length ? (
              <label className="shop-select">
                <span>Pay with</span>
                <select className="nui-select" value={chosenCard ?? ''} onChange={(e) => setCardId(e.target.value)}>
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {BRAND[c.brand] ?? c.brand} •••• {c.last4}
                      {c.isDefault ? ' (default)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <Notice
                tone="warn"
                title="Add a card first"
                action={
                  <Button size="sm" onClick={() => props.navigate('/payments')}>
                    Add card
                  </Button>
                }
              />
            )}

            <ul className="shop-lines">
              <li>
                <span>
                  {device.name}, {variant.storageLabel}, {color?.name}
                </span>
                <span>{formatMoney(variant.price.cents)}</span>
              </li>
              {credit > 0 && (
                <li className="shop-credit">
                  <span>Trade-in credit</span>
                  <span>−{formatMoney(credit)}</span>
                </li>
              )}
              {financing && quoteData && (
                <li>
                  <span>Monthly device payment</span>
                  <span>{formatMoney(quoteData.monthlyPayment.cents)}/mo</span>
                </li>
              )}
              <li className="shop-lines__total">
                <span>Due today</span>
                <span>{formatMoney(dueToday)}</span>
              </li>
            </ul>
            {orderError && <Notice tone="bad" title="Couldn’t place your order">{orderError}</Notice>}
            <div className="shop-nav">
              <Button variant="ghost" onClick={back}>
                Back
              </Button>
              <Button loading={orderState.loading} disabled={!chosenCard || !deliveryReady || (financing && !quoteData)} onClick={submitOrder}>
                Place order
              </Button>
            </div>
          </div>
        )}

        {step === 4 && orderId && <OrderTracking orderId={orderId} onDone={restart} />}
      </div>
    </Card>
  );
}
