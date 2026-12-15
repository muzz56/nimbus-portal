import { gql } from '@apollo/client';
import { ApolloProvider, useMutation, useQuery } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Badge, Button, Card, Dialog, Field, Notice, Pagination, Skeleton, Stat, Switch, formatDate, formatMoney } from '@nimbus/ui';
import { useState, type FormEvent } from 'react';
import { formatCardNumber, tokenizeTestCard, type CardErrors, type CardInput } from './tokenizer';
import './payments.css';

const PAYMENTS_QUERY = gql`
  query PaymentsOverview {
    me {
      id
      name
      paymentMethods {
        id
        brand
        last4
        expMonth
        expYear
        isDefault
      }
      account {
        id
        status
        autopay
        balance {
          cents
        }
        subscriptions {
          id
          status
          cycleEnd
          plan {
            id
            name
            price {
              cents
            }
          }
          pendingPlan {
            id
            name
            price {
              cents
            }
          }
        }
      }
    }
  }
`;

const HISTORY_QUERY = gql`
  query PaymentHistory($first: Int!, $after: String) {
    me {
      id
      account {
        id
        transactions(first: $first, after: $after) {
          edges {
            cursor
            node {
              id
              kind
              description
              method
              createdAt
              amount {
                cents
              }
            }
          }
          pageInfo {
            endCursor
            hasNextPage
          }
        }
      }
    }
  }
`;

const SET_AUTOPAY = gql`
  mutation SetAutopay($enabled: Boolean!, $paymentMethodId: ID) {
    setAutopay(enabled: $enabled, paymentMethodId: $paymentMethodId) {
      id
      autopay
    }
  }
`;

const ADD_FUNDS = gql`
  mutation AddFunds($input: AddFundsInput!) {
    addFunds(input: $input) {
      __typename
      ... on Payment {
        id
        status
        amount {
          cents
        }
      }
      ... on PaymentDeclinedError {
        message
        declineCode
      }
      ... on ValidationError {
        message
      }
      ... on ServiceUnavailableError {
        message
      }
    }
  }
`;

const ADD_PAYMENT_METHOD = gql`
  mutation AddPaymentMethod($input: AddPaymentMethodInput!) {
    addPaymentMethod(input: $input) {
      __typename
      ... on PaymentMethod {
        id
        brand
        last4
        isDefault
      }
      ... on ValidationError {
        message
      }
      ... on ServiceUnavailableError {
        message
      }
    }
  }
`;

const SET_DEFAULT_METHOD = gql`
  mutation SetDefaultPaymentMethod($id: ID!) {
    setDefaultPaymentMethod(id: $id) {
      id
      isDefault
    }
  }
`;

const REMOVE_METHOD = gql`
  mutation RemovePaymentMethod($id: ID!) {
    removePaymentMethod(id: $id)
  }
`;

type Brand = 'VISA' | 'MASTERCARD' | 'AMEX' | 'DISCOVER';
interface SavedCard {
  id: string;
  brand: Brand;
  last4: string;
  expMonth: number;
  expYear: number;
  isDefault: boolean;
}
interface PlanRef {
  id: string;
  name: string;
  price: { cents: number };
}
interface Overview {
  me: {
    id: string;
    name: string;
    paymentMethods: SavedCard[];
    account: {
      id: string;
      status: 'ACTIVE' | 'PAYMENT_DUE' | 'SUSPENDED';
      autopay: boolean;
      balance: { cents: number };
      subscriptions: { id: string; status: string; cycleEnd: string; plan: PlanRef; pendingPlan: PlanRef | null }[];
    } | null;
  } | null;
}
type Me = NonNullable<Overview['me']>;
type Account = NonNullable<Me['account']>;
interface HistoryData {
  me: {
    id: string;
    account: {
      id: string;
      transactions: {
        edges: { cursor: string; node: { id: string; kind: string; description: string; method: string; createdAt: string; amount: { cents: number } } }[];
        pageInfo: { endCursor: string | null; hasNextPage: boolean };
      };
    } | null;
  } | null;
}
type UnionResult = { __typename: string; message?: string };

const PAGE_SIZE = 5;
const BRAND: Record<Brand, string> = { VISA: 'Visa', MASTERCARD: 'Mastercard', AMEX: 'Amex', DISCOVER: 'Discover' };
const cardLabel = (c: Pick<SavedCard, 'brand' | 'last4'>) => `${BRAND[c.brand] ?? c.brand} •••• ${c.last4}`;
const expiry = (c: SavedCard) => `${String(c.expMonth).padStart(2, '0')}/${String(c.expYear).slice(-2)}`;
const newKey = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const signed = (cents: number) => (cents < 0 ? `−${formatMoney(-cents)}` : formatMoney(cents));

/** The next charge, derived from the line's plan and the current balance (positive = owed, negative = credit). */
export function upcomingBill(account: Pick<Account, 'balance' | 'subscriptions'>) {
  const line = account.subscriptions.find((s) => s.status !== 'CANCELLED');
  if (!line) return null;
  const plan = line.pendingPlan ?? line.plan;
  const items: { label: string; cents: number }[] = [{ label: `${plan.name} plan${line.pendingPlan ? ' (new)' : ''}`, cents: plan.price.cents }];
  const balance = account.balance.cents;
  if (balance > 0) items.push({ label: 'Balance carried over', cents: balance });
  // Credit pays down the bill but never takes it below zero; any extra stays on the account.
  if (balance < 0) items.push({ label: 'Account credit', cents: -Math.min(-balance, plan.price.cents) });
  const total = Math.max(0, items.reduce((n, i) => n + i.cents, 0));
  return { dueDate: line.cycleEnd, items, total };
}

/* ------------------------------------------------------------- pay dialog */

function PayDialog({ open, onClose, me, account, props }: { open: boolean; onClose(): void; me: Me; account: Account; props: ReactRemoteProps }) {
  const owed = Math.max(0, account.balance.cents);
  const cards = me.paymentMethods;
  const [amount, setAmount] = useState(() => ((owed || 2500) / 100).toFixed(2));
  const [cardId, setCardId] = useState(() => (cards.find((c) => c.isDefault) ?? cards[0])?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  // One key per dialog: a double submit or a retry after a network blip can never charge twice.
  const [idempotencyKey] = useState(newKey);
  const [addFunds, { loading }] = useMutation<{ addFunds: UnionResult & { id?: string; amount?: { cents: number } } }>(ADD_FUNDS, {
    refetchQueries: ['PaymentsOverview', 'PaymentHistory', 'ShellBadges'],
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cents = Math.round(Number(amount) * 100);
    if (!Number.isFinite(cents) || cents < 500) return setError('Enter at least $5.00.');
    if (!cardId) return setError('Add a card first.');
    setError(null);
    try {
      const res = await addFunds({ variables: { input: { amountCents: cents, paymentMethodId: cardId, idempotencyKey } } });
      const result = res.data?.addFunds;
      if (!result) return;
      if (result.__typename !== 'Payment' || !result.id || !result.amount) return setError(result.message ?? 'Payment failed.');
      // The shell updates its Payments badge from this event; it never asks this remote directly.
      props.bus.emit('payment:completed', { paymentId: result.id, amountCents: result.amount.cents, balanceCents: account.balance.cents - result.amount.cents });
      props.bus.emit('toast', { message: `Payment of ${formatMoney(result.amount.cents)} received. Thank you!`, tone: 'success' });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={owed ? 'Make a payment' : 'Add funds'}
      description={owed ? `Balance due ${formatMoney(owed)}.` : 'Funds sit on your account as credit and pay your next bill.'}
    >
      <form className="pay-form" onSubmit={submit} noValidate>
        <Field
          label="Amount (USD)"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
          hint={owed ? 'Anything above the balance becomes account credit.' : 'Minimum $5.00.'}
          error={error}
        />
        {cards.length > 0 ? (
          <fieldset className="pay-cards">
            <legend>Pay with</legend>
            {cards.map((c) => (
              <label key={c.id} className="pay-radio">
                <input type="radio" name="pay-card" value={c.id} checked={cardId === c.id} onChange={() => setCardId(c.id)} />
                <span>
                  {cardLabel(c)} <span className="pay-muted">exp {expiry(c)}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <Notice tone="warn" title="Add a card to pay." />
        )}
        <div className="pay-actions">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={loading} disabled={!cards.length}>
            Pay {Number(amount) > 0 ? formatMoney(Math.round(Number(amount) * 100)) : ''}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/* ------------------------------------------------------------ card dialog */

function CardDialog({ open, onClose, me, props }: { open: boolean; onClose(): void; me: Me; props: ReactRemoteProps }) {
  const [form, setForm] = useState<CardInput>({ number: '', expiry: '', cvc: '' });
  const [errors, setErrors] = useState<CardErrors>({});
  const [busy, setBusy] = useState(false);
  const refetch = { refetchQueries: ['PaymentsOverview'] };
  const [addMethod] = useMutation<{ addPaymentMethod: UnionResult }>(ADD_PAYMENT_METHOD, refetch);
  const [setDefault, setDefaultState] = useMutation(SET_DEFAULT_METHOD, refetch);
  const [remove, removeState] = useMutation(REMOVE_METHOD, refetch);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await tokenizeTestCard(form, { config: props.config, holderName: me.name });
      if (!result.ok) return setErrors(result.errors);
      setErrors({});
      // Only the token is sent to the GraphQL API. The card number stays in this function's scope.
      const res = await addMethod({ variables: { input: { token: result.card.token, makeDefault: true } } });
      const saved = res.data?.addPaymentMethod;
      if (saved?.__typename !== 'PaymentMethod') return setErrors({ form: saved?.message ?? 'Could not save the card.' });
      setForm({ number: '', expiry: '', cvc: '' });
      props.bus.emit('toast', { message: `${result.card.brand} •••• ${result.card.last4} saved as your default card.`, tone: 'success' });
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Could not save the card.' });
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<unknown>) => {
    setErrors({});
    try {
      await fn();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'That didn’t work.' });
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Manage cards"
      description="Test mode. Use 4242 4242 4242 4242 (or 4000 0000 0000 0002 to see a decline), any future date and any 3-digit code."
    >
      {me.paymentMethods.length > 0 && (
        <ul className="pay-saved" aria-label="Saved cards">
          {me.paymentMethods.map((c) => (
            <li key={c.id}>
              <span>
                <strong>{cardLabel(c)}</strong> <span className="pay-muted">exp {expiry(c)}</span> {c.isDefault && <Badge tone="ok">Default</Badge>}
              </span>
              {!c.isDefault && (
                <span className="pay-saved__actions">
                  <Button size="sm" variant="ghost" disabled={setDefaultState.loading} onClick={() => act(() => setDefault({ variables: { id: c.id } }))} aria-label={`Make ${cardLabel(c)} the default`}>
                    Make default
                  </Button>
                  <Button size="sm" variant="ghost" disabled={removeState.loading} onClick={() => act(() => remove({ variables: { id: c.id } }))} aria-label={`Remove ${cardLabel(c)}`}>
                    Remove
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="pay-form" onSubmit={submit} noValidate>
        <h3 className="pay-subhead">Add a card</h3>
        <Field
          label="Card number"
          inputMode="numeric"
          autoComplete="off"
          value={form.number}
          onChange={(e) => setForm({ ...form, number: formatCardNumber(e.target.value) })}
          error={errors.number}
          placeholder="4242 4242 4242 4242"
        />
        <div className="pay-two">
          <Field label="Expiry" inputMode="numeric" autoComplete="off" placeholder="MM/YY" value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })} error={errors.expiry} />
          <Field
            label="Security code"
            inputMode="numeric"
            autoComplete="off"
            value={form.cvc}
            onChange={(e) => setForm({ ...form, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })}
            error={errors.cvc}
          />
        </div>
        {errors.form && <Notice tone="bad" title={errors.form} />}
        <p className="pay-fine">Your card is swapped for a one-time token before anything reaches the Nimbus API.</p>
        <div className="pay-actions">
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
          <Button type="submit" loading={busy}>
            Save card
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/* --------------------------------------------------------------- history */

const KIND: Record<string, string> = {
  ADD_ON: 'Add-on',
  ADJUSTMENT: 'Adjustment',
  DEVICE: 'Device',
  PLAN_CHARGE: 'Plan',
  PROMO_CREDIT: 'Credit',
  REFERRAL_CREDIT: 'Referral',
  REFUND: 'Refund',
  TOP_UP: 'Payment',
};

function History() {
  // Cursor pagination: remember the `after` cursor that opened each page so Previous works without offsets.
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const page = cursors.length;
  const { data, loading, error, previousData } = useQuery<HistoryData>(HISTORY_QUERY, { variables: { first: PAGE_SIZE, after: cursors[page - 1] } });
  const conn = (data ?? previousData)?.me?.account?.transactions;
  return (
    <Card title="Payment history" eyebrow="Charges, payments and credits">
      {error && <Notice tone="bad" title="Couldn’t load payment history">{error.message}</Notice>}
      {!conn && loading && (
        <div className="pay-skel">
          {Array.from({ length: PAGE_SIZE }, (_, i) => (
            <Skeleton key={i} height={44} />
          ))}
        </div>
      )}
      {conn && conn.edges.length === 0 && <p className="pay-muted">No transactions yet.</p>}
      {conn && conn.edges.length > 0 && (
        <>
          <div className="pay-table-wrap" aria-busy={loading}>
            <table className="pay-table">
              <caption className="pay-sr">Payment history, page {page}</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Description</th>
                  <th scope="col" className="pay-hide-sm">
                    Method
                  </th>
                  <th scope="col" className="pay-num">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {conn.edges.map(({ node: t }) => (
                  <tr key={t.id}>
                    <td>{formatDate(t.createdAt)}</td>
                    <td>
                      {t.description} <Badge tone={t.amount.cents < 0 ? 'ok' : 'neutral'}>{KIND[t.kind] ?? t.kind}</Badge>
                    </td>
                    <td className="pay-hide-sm">{t.method}</td>
                    <td className={t.amount.cents < 0 ? 'pay-num pay-credit' : 'pay-num'}>{signed(t.amount.cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            hasNext={conn.pageInfo.hasNextPage}
            onPage={(next) => setCursors((c) => (next > c.length ? [...c, conn.pageInfo.endCursor] : c.slice(0, next)))}
            label="Payment history pages"
          />
        </>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ views */

function PaymentsView(props: ReactRemoteProps) {
  const { data, loading, error, refetch } = useQuery<Overview>(PAYMENTS_QUERY);
  const [payOpen, setPayOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [autopayError, setAutopayError] = useState<string | null>(null);
  const [setAutopay, autopayState] = useMutation(SET_AUTOPAY);
  const me = data?.me;
  const summary = props.view === 'summary';

  if (!me && loading)
    return (
      <Card title={summary ? 'Payments' : undefined}>
        <div className="pay-skel">
          <Skeleton height={28} width="50%" />
          <Skeleton height={16} width="70%" />
          <Skeleton height={44} />
        </div>
      </Card>
    );
  if (!me)
    return (
      <Notice
        tone="bad"
        title="We couldn’t load billing"
        action={
          <Button size="sm" variant="secondary" onClick={() => void refetch()}>
            Try again
          </Button>
        }
      >
        {error?.message}
      </Notice>
    );

  const account = me.account;
  if (!account) {
    const body = (
      <Notice tone="info" title="No billing account yet">
        Your balance and bills show up here once a line is active.
      </Notice>
    );
    return summary ? (
      <Card title="Payments">{body}</Card>
    ) : (
      <div className="pay">
        <header className="pay-head">
          <h1>Payments</h1>
        </header>
        {body}
      </div>
    );
  }

  const owed = Math.max(0, account.balance.cents);
  const credit = Math.max(0, -account.balance.cents);
  const bill = upcomingBill(account);
  const defaultCard = me.paymentMethods.find((c) => c.isDefault) ?? me.paymentMethods[0];
  const payDialog = payOpen && <PayDialog open={payOpen} onClose={() => setPayOpen(false)} me={me} account={account} props={props} />;
  const payLabel = owed ? `Pay ${formatMoney(owed)}` : 'Add funds';

  if (summary) {
    return (
      <Card
        className="pay-summary"
        title="Payments"
        eyebrow={account.autopay ? 'Auto-pay is on' : 'Auto-pay is off'}
        action={
          <Button variant="secondary" size="sm" onClick={() => props.navigate(props.basePath)}>
            Details
          </Button>
        }
      >
        <div className="pay-summary__stats">
          <Stat label="Balance due" value={formatMoney(owed)} hint={owed ? 'Due now' : 'You’re all paid up'} />
          <Stat label="Account credit" value={formatMoney(credit)} hint={bill ? `Next bill ${formatDate(bill.dueDate)}` : undefined} />
        </div>
        <Button block onClick={() => setPayOpen(true)} variant={owed ? 'primary' : 'secondary'}>
          {payLabel}
        </Button>
        {payDialog}
      </Card>
    );
  }

  return (
    <div className="pay">
      <header className="pay-head">
        <h1>Payments</h1>
        <p>Balance, bills, auto-pay and your cards</p>
      </header>

      {account.status === 'PAYMENT_DUE' && owed > 0 && (
        <Notice
          tone="warn"
          title={`Payment of ${formatMoney(owed)} is due`}
          action={
            <Button size="sm" onClick={() => setPayOpen(true)}>
              Pay now
            </Button>
          }
        >
          Pay now to keep your line active.
        </Notice>
      )}

      <div className="pay-grid">
        <Card title="Balance" eyebrow={owed ? 'Due now' : 'Paid up'}>
          <div className="pay-balance">
            <Stat label="Balance due" value={formatMoney(owed)} />
            <Stat label="Account credit" value={formatMoney(credit)} hint="Applied to your next bill" />
          </div>
          <div className="pay-actions pay-actions--start">
            <Button onClick={() => setPayOpen(true)}>{payLabel}</Button>
          </div>
        </Card>

        <Card title="Upcoming bill" eyebrow={bill ? `Due ${formatDate(bill.dueDate)}` : undefined}>
          {bill ? (
            <ul className="pay-lines">
              {bill.items.map((l) => (
                <li key={l.label}>
                  <span>{l.label}</span>
                  <span className={l.cents < 0 ? 'pay-credit' : undefined}>{signed(l.cents)}</span>
                </li>
              ))}
              <li className="pay-lines__total">
                <span>Total</span>
                <span>{formatMoney(bill.total)}</span>
              </li>
            </ul>
          ) : (
            <p className="pay-muted">No active line, so no upcoming bill.</p>
          )}
        </Card>

        <Card title="Auto-pay and cards">
          <div className="pay-stack">
            <Switch
              checked={account.autopay}
              disabled={autopayState.loading}
              onChange={async (enabled) => {
                setAutopayError(null);
                try {
                  await setAutopay({ variables: { enabled, paymentMethodId: enabled ? defaultCard?.id : null } });
                  props.bus.emit('toast', { message: enabled ? `Auto-pay is on${defaultCard ? ` with ${cardLabel(defaultCard)}` : ''}.` : 'Auto-pay is off.', tone: 'info' });
                } catch (err) {
                  setAutopayError(err instanceof Error ? err.message : 'Could not change auto-pay.');
                }
              }}
              label="Auto-pay"
              description="Charge your default card automatically on each bill date."
            />
            {autopayError && <Notice tone="bad" title={autopayError} />}
            <div className="pay-card">
              <div>
                <p className="pay-card__brand">{defaultCard ? cardLabel(defaultCard) : 'No card on file'}</p>
                {defaultCard && (
                  <p className="pay-card__exp">
                    Default · expires {expiry(defaultCard)}
                    {me.paymentMethods.length > 1 && ` · ${me.paymentMethods.length - 1} more`}
                  </p>
                )}
              </div>
              <Button variant="secondary" size="sm" onClick={() => setCardOpen(true)}>
                {defaultCard ? 'Manage cards' : 'Add card'}
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <History />
      {payDialog}
      <CardDialog open={cardOpen} onClose={() => setCardOpen(false)} me={me} props={props} />
    </div>
  );
}

/** Exposed as "payments/App". */
export default function App(props: ReactRemoteProps) {
  return (
    <ApolloProvider client={props.client}>
      <PaymentsView {...props} />
    </ApolloProvider>
  );
}
