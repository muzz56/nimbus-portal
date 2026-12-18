import { gql } from '@apollo/client';
import { ApolloProvider, useMutation, useQuery } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Amount, Badge, Button, Card, CountUp, Dialog, EmptyState, Field, Kpi, Kpis, Notice, PageHeader, Pagination, Skeleton, SortHeader, Sparkline, Switch, formatDate, formatMoney, formatRelative, formatShortDate, moneyText, useSort } from '@nimbus/ui';
import { ArrowRight, CreditCard, Receipt, Star, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { formatCardNumber, tokenizeTestCard, type CardErrors, type CardInput } from './tokenizer';
import './payments.css';
import { monthlyCharges } from './charges';

const APPLY_PROMO = gql`
  mutation ApplyAccountPromo($code: String!) {
    applyAccountPromo(code: $code) {
      __typename
      ... on Account {
        id
        balance {
          cents
        }
        appliedPromos {
          code
          label
          appliedAt
          credit {
            cents
          }
        }
      }
      ... on InvalidCodeError {
        message
      }
      ... on ValidationError {
        message
      }
    }
  }
`;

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
        appliedPromos {
          code
          label
          appliedAt
          credit {
            cents
          }
        }
        recent: transactions(first: 24) {
          edges {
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
      appliedPromos: AppliedPromo[];
      recent?: { edges: { node: { id: string; kind: string; description: string; method: string; createdAt: string; amount: { cents: number } } }[] } | null;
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
interface AppliedPromo {
  code: string;
  label: string;
  appliedAt: string;
  credit: { cents: number };
}

const PAGE_SIZE = 10;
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

/** What was charged in each of the last six calendar months (charges only, not payments or credits), oldest first. */
const monthName = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });

function ChargesSpark({ account }: { account: Account }) {
  const months = monthlyCharges(account.recent);
  if (months.length < 2) return null;
  const label = `Charges per month: ${months.map((m) => `${monthName.format(new Date(`${m.month}-01T00:00:00Z`))} ${formatMoney(m.cents)}`).join(', ')}`;
  return <Sparkline values={months.map((m) => m.cents)} label={label} color="brand" />;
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
      props.bus.emit('toast', { message: `Payment of ${formatMoney(result.amount.cents)} received.`, tone: 'success' });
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
          <Button variant="secondary" onClick={onClose}>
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
              <span className="pay-card__chip" aria-hidden="true">
                <CreditCard size={18} strokeWidth={1.75} />
              </span>
              <span className="pay-saved__text">
                <strong>{cardLabel(c)}</strong>
                <span className="pay-muted">
                  Expires {expiry(c)}
                  {c.isDefault && (
                    <>
                      {' '}
                      <Badge tone="ok">Default</Badge>
                    </>
                  )}
                </span>
              </span>
              {!c.isDefault && (
                <span className="pay-saved__actions">
                  <Button size="sm" variant="tonal" icon={<Star size={16} strokeWidth={1.75} aria-hidden />} disabled={setDefaultState.loading} onClick={() => act(() => setDefault({ variables: { id: c.id } }))} aria-label={`Make ${cardLabel(c)} the default`}>
                    Make default
                  </Button>
                  <Button size="sm" variant="ghost" icon={<Trash2 size={16} strokeWidth={1.75} aria-hidden />} disabled={removeState.loading} onClick={() => act(() => remove({ variables: { id: c.id } }))} aria-label={`Remove ${cardLabel(c)}`}>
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
          <Button variant="secondary" onClick={onClose}>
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

/** Account promo codes (applyAccountPromo): balance credit, once per code. */
function PromoCard({ promos, props }: { promos: AppliedPromo[]; props: ReactRemoteProps }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [apply, { loading }] = useMutation<{ applyAccountPromo: UnionResult & { appliedPromos?: AppliedPromo[] } }>(APPLY_PROMO, {
    refetchQueries: ['PaymentsOverview', 'PaymentHistory', 'ShellBadges'],
  });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apply({ variables: { code: code.trim() } });
      const result = res.data?.applyAccountPromo;
      if (!result) return;
      if (result.__typename !== 'Account') return setError(result.message ?? 'That code didn’t work.');
      const added = result.appliedPromos?.[0];
      setCode('');
      props.bus.emit('toast', { message: added ? `${added.code} applied: ${formatMoney(added.credit.cents)} credit.` : 'Promo applied.', tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That code didn’t work.');
    }
  };
  return (
    <Card title="Promo code" description="Credit goes on your balance and comes off your next bill.">
      <form className="pay-promo" onSubmit={submit} noValidate>
        <Field
          label="Code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          error={error ?? undefined}
          hint="Try CLOUD9 or SKYHIGH."
        />
        <Button type="submit" variant="secondary" loading={loading} disabled={!code.trim()}>
          Apply
        </Button>
      </form>
      {promos.length > 0 && (
        <ul className="pay-promos" aria-label="Applied promo codes">
          {promos.map((p) => (
            <li key={p.code}>
              <span className="pay-promos__text">
                <strong>{p.code}</strong>
                <span className="pay-muted">{p.label}</span>
              </span>
              <span className="pay-credit tnum">+{formatMoney(p.credit.cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type SortKey = 'date' | 'amount';

type HistoryConn = NonNullable<NonNullable<HistoryData['me']>['account']>['transactions'];

function History({ seed }: { seed?: Account['recent'] }) {
  // Cursor pagination: remember the `after` cursor that opened each page so Previous works without offsets.
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const page = cursors.length;
  const { data, loading, error, previousData } = useQuery<HistoryData>(HISTORY_QUERY, { variables: { first: PAGE_SIZE, after: cursors[page - 1] } });
  // Until page 1 arrives, show the newest rows the summary query already fetched (same order), so the table opens at
  // its real height instead of a guessed skeleton. Paging waits for the real cursors.
  const seeded: HistoryConn | undefined =
    page === 1 && seed ? { edges: seed.edges.slice(0, PAGE_SIZE).map(({ node }) => ({ cursor: '', node })), pageInfo: { endCursor: null, hasNextPage: false } } : undefined;
  const conn = (data ?? previousData)?.me?.account?.transactions ?? seeded;
  const { sort, toggle } = useSort<SortKey>({ key: 'date', dir: 'descending' });
  const rows = [...(conn?.edges ?? [])].sort((a, b) => {
    const d = sort.key === 'date' ? a.node.createdAt.localeCompare(b.node.createdAt) : a.node.amount.cents - b.node.amount.cents;
    return sort.dir === 'ascending' ? d : -d;
  });
  const sortedBy = sort.key === 'date' ? (sort.dir === 'descending' ? 'newest first' : 'oldest first') : sort.dir === 'descending' ? 'largest amount first' : 'smallest amount first';
  return (
    <Card title="Payment history" description="Charges, payments and credits on this account" flush className="pay-history">
      {error && (
        <div className="pay-pad">
          <Notice tone="bad" title="Couldn’t load payment history">
            {error.message}
          </Notice>
        </div>
      )}
      {!conn && loading && (
        <div className="pay-skel-table" aria-hidden="true">
          <Skeleton height={12} width="40%" />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} height={16} />
          ))}
        </div>
      )}
      {conn && conn.edges.length === 0 && (
        <div className="pay-pad">
          <EmptyState icon={<Receipt size={18} strokeWidth={1.75} aria-hidden />} title="No transactions yet">
            Your first bill and payments will be listed here.
          </EmptyState>
        </div>
      )}
      {conn && conn.edges.length > 0 && (
        <>
          <div className="nui-table-wrap pay-table-wrap" aria-busy={loading}>
            <table className="nui-table pay-table">
              <caption className="pay-sr">
                Payment history, page {page}, {sortedBy}
              </caption>
              <thead>
                <tr>
                  <SortHeader label="Date" active={sort.key === 'date'} dir={sort.dir} onSort={() => toggle('date')} />
                  <th scope="col">Description</th>
                  <th scope="col" className="pay-hide-sm">
                    Method
                  </th>
                  <SortHeader label="Amount" numeric active={sort.key === 'amount'} dir={sort.dir} onSort={() => toggle('amount')} />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ node: t }) => (
                  <tr key={t.id}>
                    <td className="pay-date">
                      <time dateTime={t.createdAt} title={formatDate(t.createdAt)}>
                        {formatShortDate(t.createdAt)}
                      </time>
                    </td>
                    <td>
                      <span className="pay-desc">{t.description}</span>
                      <Badge tone={t.amount.cents < 0 ? 'ok' : 'neutral'}>{KIND[t.kind] ?? t.kind}</Badge>
                    </td>
                    <td className="pay-hide-sm pay-method">{t.method}</td>
                    <td className={t.amount.cents < 0 ? 'is-num pay-amt pay-credit' : 'is-num pay-amt'}>{signed(t.amount.cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pay-pad pay-pager">
            <Pagination
              page={page}
              hasNext={conn.pageInfo.hasNextPage}
              onPage={(next) => setCursors((c) => (next > c.length ? [...c, conn.pageInfo.endCursor] : c.slice(0, next)))}
              label="Payment history pages"
            />
          </div>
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
    return summary ? (
      <Card title="Your bill">
        <div className="pay-skel" aria-hidden="true">
          <div className="nui-kpis pay-kpis">
            {[0, 1].map((i) => (
              <div key={i} className="nui-kpi pay-skel-kpi">
                <Skeleton height={11} width="50%" />
                <Skeleton height={24} width="60%" />
                <Skeleton height={14} width="70%" />
              </div>
            ))}
          </div>
          <Skeleton height={14} width="45%" />
          <Skeleton height={32} width={112} />
        </div>
      </Card>
    ) : (
      <div className="pay" aria-hidden="true">
        <div className="pay-skel-head">
          <Skeleton height={26} width={140} />
          <Skeleton height={16} width={260} />
        </div>
        <div className="nui-kpis pay-kpis">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="nui-kpi pay-skel-kpi">
              <Skeleton height={11} width="50%" />
              <Skeleton height={24} width="60%" />
              <Skeleton height={14} width="70%" />
            </div>
          ))}
        </div>
      </div>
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
      <EmptyState icon={<Receipt size={22} strokeWidth={1.75} aria-hidden />} title="No billing account yet">
        Your balance and bills show up here once a line is active.
      </EmptyState>
    );
    return summary ? (
      <Card title="Your bill">{body}</Card>
    ) : (
      <div className="pay">
        <PageHeader title="Payments" description="Balance, bills, auto-pay and your cards" />
        <Card>{body}</Card>
      </div>
    );
  }

  const owed = Math.max(0, account.balance.cents);
  const credit = Math.max(0, -account.balance.cents);
  const bill = upcomingBill(account);
  const defaultCard = me.paymentMethods.find((c) => c.isDefault) ?? me.paymentMethods[0];
  const payDialog = payOpen && <PayDialog open={payOpen} onClose={() => setPayOpen(false)} me={me} account={account} props={props} />;
  const payLabel = owed ? `Pay ${formatMoney(owed)}` : 'Add funds';

  const status = owed ? (
    <Badge tone="warn" dot>
      Due now
    </Badge>
  ) : (
    <Badge tone="ok" dot>
      Paid up
    </Badge>
  );
  const balanceKpi = <Kpi label="Balance due" value={<CountUp id="payments.balance" value={owed} format={moneyText} />} tone={owed ? 'warn' : undefined} hint={status} />;
  const nextBillKpi = (
    <Kpi
      label="Next bill"
      value={bill ? <CountUp id="payments.next-bill" value={bill.total} format={moneyText} /> : '—'}
      hint={bill ? `Due ${formatRelative(bill.dueDate)}` : 'No active line'}
      chart={<ChargesSpark account={account} />}
    />
  );

  if (summary) {
    return (
      <Card
        className="pay-summary"
        title="Your bill"
        description={account.autopay ? `Auto-pay is on${defaultCard ? ` · ${cardLabel(defaultCard)}` : ''}` : 'Auto-pay is off'}
        action={
          <Button variant="tertiary" size="sm" icon={<ArrowRight size={16} strokeWidth={1.75} aria-hidden />} onClick={() => props.navigate(props.basePath)}>
            Billing
          </Button>
        }
      >
        <Kpis label="Your bill" className="pay-kpis">
          {balanceKpi}
          {nextBillKpi}
        </Kpis>
        {credit > 0 && (
          <p className="pay-credit-row">
            <span>Account credit</span>
            <span className="pay-credit">+{formatMoney(credit)}</span>
          </p>
        )}
        {owed > 0 && credit === 0 && bill && (
          <p className="pay-summary__note pay-muted">
            Includes {formatMoney(owed)} carried over. Your {formatMoney(bill.total)} bill is due {formatShortDate(bill.dueDate)}.
          </p>
        )}
        <div className="pay-summary__cta">
          <Button onClick={() => setPayOpen(true)} variant={owed ? 'primary' : 'secondary'}>
            {payLabel}
          </Button>
        </div>
        {payDialog}
      </Card>
    );
  }

  return (
    <div className="pay">
      <PageHeader
        title="Payments"
        description="Balance, bills, auto-pay and your cards"
        actions={
          <Button size="sm" variant={owed ? 'primary' : 'secondary'} onClick={() => setPayOpen(true)}>
            {payLabel}
          </Button>
        }
      />

      {account.status === 'PAYMENT_DUE' && owed > 0 && (
        <Notice
          tone="warn"
          title={`Payment of ${formatMoney(owed)} is due`}
          action={
            <Button size="sm" variant="secondary" onClick={() => setPayOpen(true)}>
              Pay now
            </Button>
          }
        >
          Pay now to keep your line active.
        </Notice>
      )}

      <Kpis label="Billing at a glance" className="pay-kpis">
        {balanceKpi}
        <Kpi
          label="Account credit"
          value={<CountUp id="payments.credit" value={credit} format={moneyText} />}
          tone={credit > 0 ? 'ok' : undefined}
          hint={credit > 0 ? 'Comes off your next bill first' : 'No credit on the account'}
        />
        {nextBillKpi}
        <Kpi label="Auto-pay" value={account.autopay ? 'On' : 'Off'} hint={account.autopay ? (defaultCard ? cardLabel(defaultCard) : 'No card on file') : 'You pay each bill yourself'} />
      </Kpis>

      <div className="pay-bottom">
        <History seed={account.recent} />

        <div className="pay-side">
          {bill && (
            <Card className="pay-bill" title="Upcoming bill" description={`Due ${formatDate(bill.dueDate)} · ${formatRelative(bill.dueDate)}`}>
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
              <p className="pay-bill__foot pay-muted">
                {account.autopay && defaultCard
                  ? `Auto-pay charges ${cardLabel(defaultCard)} on ${formatShortDate(bill.dueDate)}. Nothing for you to do.`
                  : `Auto-pay is off. Pay by ${formatShortDate(bill.dueDate)} to keep your line active.`}
              </p>
            </Card>
          )}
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
              description="Charge your default card on each bill date."
            />
            {autopayError && <Notice tone="bad" title={autopayError} />}
            <div className="pay-card">
              <span className="pay-card__chip" aria-hidden="true">
                <CreditCard size={18} strokeWidth={1.75} />
              </span>
              <div className="pay-card__text">
                <p className="pay-card__brand">{defaultCard ? cardLabel(defaultCard) : 'No card on file'}</p>
                {defaultCard && (
                  <p className="pay-card__exp">
                    Default · expires {expiry(defaultCard)}
                    {me.paymentMethods.length > 1 && ` · ${me.paymentMethods.length - 1} more`}
                  </p>
                )}
              </div>
            </div>
            <Button variant="secondary" size="sm" block onClick={() => setCardOpen(true)}>
              {defaultCard ? 'Manage cards' : 'Add card'}
            </Button>
          </div>
        </Card>
        <PromoCard promos={account.appliedPromos} props={props} />
        </div>
      </div>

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
