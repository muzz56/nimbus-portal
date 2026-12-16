import { GraphQLError } from 'graphql';
import {
  ACCOUNT_PROMOS,
  ADD_ONS,
  DEVICES,
  PLANS,
  STORES,
  TEST_CARDS,
  TRADE_IN_MODELS,
  getDb,
  nextId,
  resetDb,
  saveDb,
  skuOf,
  time,
  type CardRow,
  type CustomerRow,
  type OrderRow,
  type PlanRow,
} from './db';

export interface MockContext {
  token: string | null;
}

/* ------------------------------------------------------------------ helpers */

const money = (cents: number) => ({
  cents,
  amount: cents / 100,
  currency: 'USD',
  formatted: `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`,
});

const unauthenticated = (message = 'Sign in to continue.', reason?: string) =>
  new GraphQLError(message, { extensions: { code: 'UNAUTHENTICATED', ...(reason ? { reason } : {}) } });

const ACCESS_TTL = 15 * 60_000;
const SANDBOX_TTL = 60 * 60_000;
const validation = (message: string, field = 'input') => ({ __typename: 'ValidationError', code: 'VALIDATION_FAILED', message, issues: [{ field, message }] });
const notEligible = (reason: string) => ({ __typename: 'NotEligibleError', code: 'NOT_ELIGIBLE', message: reason, reason });
const declined = () => ({ __typename: 'PaymentDeclinedError', code: 'PAYMENT_DECLINED', message: 'Your card was declined. Try another card.', declineCode: 'card_declined' });

/** Like the API: a missing, expired or unknown access token is simply signed out (me is null, mutations throw). */
function customerFor(ctx: MockContext): CustomerRow | null {
  if (!ctx.token) return null;
  const db = getDb();
  const session = db.sessions[ctx.token];
  if (!session || session.expiresAt <= Date.now()) return null;
  if ((db.sandboxes[session.customerId] ?? Infinity) <= Date.now()) return null;
  return db.customers.find((c) => c.id === session.customerId) ?? null;
}

/** A fresh access + refresh token pair, and the sandbox pushed back an hour. */
function issueSession(customer: CustomerRow) {
  const db = getDb();
  const now = Date.now();
  const accessToken = `mock_at_${nextId(customer.id)}`;
  const refreshToken = `mock_rt_${nextId(customer.id)}`;
  db.sessions[accessToken] = { customerId: customer.id, expiresAt: now + ACCESS_TTL };
  db.refreshTokens[refreshToken] = customer.id;
  db.sandboxes[customer.id] = now + SANDBOX_TTL;
  saveDb();
  return { accessToken, refreshToken, accessTokenExpiresAt: new Date(now + ACCESS_TTL).toISOString(), isNewCustomer: false, customer: customerView(customer) };
}

function requireCustomer(ctx: MockContext): CustomerRow {
  const c = customerFor(ctx);
  if (!c) throw unauthenticated();
  return c;
}

const planView = (p: PlanRow) => ({ ...p, price: money(p.priceCents), isTrial: Boolean(p.trialDays), trialDays: p.trialDays ?? null });
const planById = (id: string) => PLANS.find((p) => p.id === id);
const addOnView = (a: (typeof ADD_ONS)[number]) => ({ ...a, price: money(a.priceCents) });
const cardView = (c: CardRow) => ({ ...c });
const cardLabel = (c: CardRow) => `${c.brand === 'MASTERCARD' ? 'Mastercard' : c.brand[0] + c.brand.slice(1).toLowerCase()} •••• ${c.last4}`;
const defaultCard = (c: CustomerRow) => c.cards.find((x) => x.isDefault) ?? c.cards[0] ?? null;

function cycle(now = Date.now()) {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), 8);
  if (start.getTime() > now) start.setMonth(start.getMonth() - 1);
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  return { start, end, daysLeft: Math.max(1, Math.ceil((end.getTime() - now) / time.DAY)) };
}

const meter = (used: number, allowance: number | null, unit: string) => ({
  used: Math.round(used * 10) / 10,
  allowance,
  unit,
  percentUsed: allowance ? Math.min(100, Math.round((used / allowance) * 1000) / 10) : null,
});

/** The phone on the line: the seeded one, or the newest upgrade once it has been delivered or picked up. */
function lineDevice(c: CustomerRow) {
  const delivered = c.orders.map(orderView).find((o) => o.type === 'UPGRADE' && (o.status === 'DELIVERED' || o.status === 'COMPLETED'));
  const details = delivered?.details as { sku?: string; monthlyCents?: number } | undefined;
  const current = details?.sku
    ? { sku: details.sku, since: delivered!.updatedAt, financing: details.monthlyCents ? { monthlyCents: details.monthlyCents, monthsLeft: 24 } : null }
    : c.line?.device;
  if (!current) return null;
  const found = findSku(current.sku);
  if (!found) return null;
  const color = found.device.colors.find((x) => x.id === found.colorId) ?? null;
  const gb = found.storage.gb;
  return {
    sku: skuOf(found.device.id, found.colorId, gb),
    device: deviceView(found.device),
    color: color ? { ...color, legacyIds: [] } : null,
    storageGb: gb,
    storageLabel: gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`,
    since: current.since,
    financing: current.financing
      ? { monthlyPayment: money(current.financing.monthlyCents), monthsLeft: current.financing.monthsLeft, remaining: money(current.financing.monthlyCents * current.financing.monthsLeft) }
      : null,
  };
}

function subscriptionView(c: CustomerRow) {
  const line = c.line!;
  const plan = planById(line.planId)!;
  const { start, end, daysLeft } = cycle();
  const owned = line.addOns.map((o) => ({ ...o, addOn: ADD_ONS.find((a) => a.id === o.addOnId)! }));
  const bonus = (kind: string) => owned.filter((o) => o.addOn.kind === kind).reduce((s, o) => s + o.addOn.amount, 0);
  return {
    id: line.id,
    phoneNumber: line.phoneNumber,
    // Like the API's seed: a line on an account with a payment due is suspended until the balance is paid.
    status: c.status === 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED',
    device: lineDevice(c),
    simType: 'ESIM',
    activatedAt: line.activatedAt,
    cycleStart: start.toISOString(),
    cycleEnd: end.toISOString(),
    daysLeftInCycle: daysLeft,
    plan: planView(plan),
    pendingPlan: line.pendingPlanId ? planView(planById(line.pendingPlanId)!) : null,
    usage: {
      data: meter(line.usage.dataGb, plan.dataGb === null ? null : plan.dataGb + bonus('DATA'), 'GB'),
      minutes: meter(line.usage.minutes, plan.minutes, 'min'),
      texts: meter(line.usage.texts, plan.texts, 'texts'),
      hotspot: meter(line.usage.hotspotGb, plan.hotspotGb + bonus('HOTSPOT'), 'GB'),
    },
    addOns: owned.map((o) => ({ id: o.id, purchasedAt: o.purchasedAt, expiresAt: end.toISOString(), used: o.used, addOn: addOnView(o.addOn) })),
  };
}

const encodeCursor = (i: number) => btoa(`i:${i}`);
const decodeCursor = (c: string | null | undefined) => (c ? Number(atob(c).slice(2)) + 1 : 0);

function connection<T>(items: T[], first: number | null | undefined, after: string | null | undefined) {
  const size = Math.min(Math.max(1, first ?? 20), 50);
  const start = decodeCursor(after);
  const slice = items.slice(start, start + size);
  return {
    edges: slice.map((node, i) => ({ cursor: encodeCursor(start + i), node })),
    pageInfo: { hasNextPage: start + size < items.length, endCursor: slice.length ? encodeCursor(start + slice.length - 1) : null },
  };
}

/** Upgrade orders move through their statuses on a timer, so tracking visibly progresses during a demo. */
const SHIP_FLOW = [
  { status: 'PLACED', at: 0, note: 'Order received' },
  { status: 'PROCESSING', at: 6_000, note: 'Payment confirmed, picking your phone' },
  { status: 'SHIPPED', at: 16_000, note: 'Handed to Parcelwind' },
  { status: 'DELIVERED', at: 32_000, note: 'Delivered to your door' },
];
const PICKUP_FLOW = [
  { status: 'PLACED', at: 0, note: 'Order received' },
  { status: 'PROCESSING', at: 6_000, note: 'Payment confirmed' },
  { status: 'READY_FOR_PICKUP', at: 16_000, note: 'Ready at the store' },
  { status: 'COMPLETED', at: 32_000, note: 'Picked up' },
];
const ADDON_FLOW = [
  { status: 'PLACED', at: 0, note: 'Order received' },
  { status: 'COMPLETED', at: 0, note: 'Added to your line' },
];

function orderView(o: OrderRow) {
  const placed = Date.parse(o.placedAt);
  const flow = o.type === 'ADD_ON' ? ADDON_FLOW : o.delivery?.method === 'PICKUP' ? PICKUP_FLOW : SHIP_FLOW;
  const elapsed = Date.now() - placed;
  const reached = flow.filter((s) => elapsed >= s.at);
  const status = reached[reached.length - 1]!.status;
  const store = o.delivery?.storeId ? STORES.find((s) => s.id === o.delivery?.storeId) ?? null : null;
  return {
    id: o.id,
    number: o.number,
    type: o.type,
    status,
    isTerminal: ['DELIVERED', 'COMPLETED', 'CANCELLED', 'FAILED'].includes(status),
    canCancel: status === 'PLACED' || status === 'PROCESSING',
    placedAt: o.placedAt,
    updatedAt: new Date(placed + reached[reached.length - 1]!.at).toISOString(),
    lines: o.lines.map((l) => ({ ...l, amount: money(l.amountCents) })),
    dueToday: money(o.dueTodayCents),
    monthly: money(o.monthlyCents),
    tax: money(0),
    discount: money(0),
    delivery: o.delivery ? { method: o.delivery.method, address: o.delivery.address ?? null, store } : null,
    tracking:
      o.type === 'UPGRADE' && o.delivery?.method === 'SHIP' && ['SHIPPED', 'DELIVERED'].includes(status)
        ? { carrier: 'Parcelwind', trackingNumber: `PW${o.number.replace(/\D/g, '')}US`, status: status === 'DELIVERED' ? 'Delivered' : 'In transit' }
        : null,
    events: reached.map((s) => ({ status: s.status, note: s.note, at: new Date(placed + s.at).toISOString() })),
    details: o.details,
  };
}

function charge(c: CustomerRow, amountCents: number, description: string, kind: 'ADD_ON' | 'DEVICE' | 'TOP_UP') {
  const card = defaultCard(c);
  if (!card) return validation('Add a payment method first.', 'paymentMethodId');
  if (card.last4 === '0002') return declined();
  c.transactions.unshift({ id: nextId('txn'), kind, description, method: cardLabel(card), amountCents, createdAt: new Date().toISOString() });
  return null;
}

const orderNumber = () => `NB-${Math.floor(100000 + Math.random() * 900000)}`;

/* ---------------------------------------------------------------- resolvers */

function customerView(c: CustomerRow) {
  return {
    id: c.id,
    email: c.email,
    name: c.name,
    phone: c.phone,
    isDemo: true,
    sandboxExpiresAt: getDb().sandboxes[c.id] ? new Date(getDb().sandboxes[c.id]!).toISOString() : null,
    createdAt: c.createdAt,
    paymentMethods: c.cards.map(cardView),
    orders: ({ first, after, type }: { first?: number; after?: string; type?: string }) =>
      connection(
        c.orders.filter((o) => !type || o.type === type).map(orderView),
        first,
        after,
      ),
    account: {
      id: `acc_${c.id}`,
      accountNumber: c.accountNumber,
      status: c.status,
      autopay: c.autopay,
      balance: money(c.balanceCents),
      appliedPromos: c.promos.map((p) => ({ code: p.code, label: p.label, appliedAt: p.appliedAt, credit: money(p.creditCents) })),
      subscriptions: c.line ? [subscriptionView(c)] : [],
      transactions: ({ first, after }: { first?: number; after?: string }) =>
        connection(
          c.transactions.map((t) => ({ ...t, amount: money(t.amountCents) })),
          first,
          after,
        ),
    },
  };
}

const accountView = (c: CustomerRow) => customerView(c).account;

function deviceView(d: (typeof DEVICES)[number]) {
  const variants = d.colors.flatMap((color) =>
    d.storage.map((s) => ({
      sku: skuOf(d.id, color.id, s.gb),
      colorId: color.id,
      storageGb: s.gb,
      storageLabel: s.gb >= 1024 ? `${s.gb / 1024} TB` : `${s.gb} GB`,
      price: money(s.priceCents),
      inStock: s.stock > 0,
      stock: s.stock,
    })),
  );
  return { ...d, colors: d.colors.map((c) => ({ ...c, legacyIds: [] })), fromPrice: money(Math.min(...d.storage.map((s) => s.priceCents))), variants };
}

/** graphql-js root resolvers (rootValue). Field functions receive (args, context). Unions resolve on __typename. */
export const rootValue = {
  /* ------------------------------ queries */
  me: (_: unknown, ctx: MockContext) => {
    const c = customerFor(ctx);
    return c ? customerView(c) : null;
  },
  plans: () => PLANS.map(planView),
  addOns: () => ADD_ONS.map(addOnView),
  devices: () => DEVICES.map(deviceView),
  stores: () => STORES,
  testCards: () => TEST_CARDS,
  tradeInModels: () => TRADE_IN_MODELS.map(({ id, name }) => ({ id, name })),
  demoUsers: () => getDb().customers.map((c) => ({ email: c.email, name: c.name, description: c.description })),
  upgradeEligibility: (_: unknown, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    if (!c.line) return { eligible: false, reason: 'You need an active Nimbus line to upgrade. Activate one first.', subscriptionId: null, currentPlan: null, devicePaymentsLeft: money(0) };
    const left = lineDevice(c)?.financing?.remaining ?? money(0);
    if (c.status === 'PAYMENT_DUE') return { eligible: false, reason: 'Pay your balance to unlock upgrades.', subscriptionId: c.line.id, currentPlan: planView(planById(c.line.planId)!), devicePaymentsLeft: money(0) };
    return { eligible: true, reason: null, subscriptionId: c.line.id, currentPlan: planView(planById(c.line.planId)!), devicePaymentsLeft: left };
  },
  tradeInQuote: ({ input }: { input: { modelId: string; condition: 'GOOD' | 'CRACKED' | 'DEAD' } }, ctx: MockContext) => {
    requireCustomer(ctx);
    const model = TRADE_IN_MODELS.find((m) => m.id === input.modelId);
    if (!model) return notEligible('We don’t take that model yet.');
    const factor = { GOOD: 1, CRACKED: 0.5, DEAD: 0.1 }[input.condition];
    const creditCents = Math.round((model.valueCents * factor) / 100) * 100;
    const id = nextId('tq');
    const expiresAt = new Date(Date.now() + 7 * time.DAY).toISOString();
    getDb().tradeIns[id] = { modelId: model.id, condition: input.condition, creditCents, expiresAt };
    saveDb();
    return { __typename: 'TradeInQuote', id, condition: input.condition, credit: money(creditCents), expiresAt, model: { id: model.id, name: model.name } };
  },
  financingQuote: ({ input }: { input: { sku: string; tradeInQuoteId?: string | null; downPaymentCents?: number | null } }) => {
    const price = priceOfSku(input.sku);
    if (price === null) throw new GraphQLError('Unknown SKU', { extensions: { code: 'BAD_USER_INPUT' } });
    const credit = input.tradeInQuoteId ? (getDb().tradeIns[input.tradeInQuoteId]?.creditCents ?? 0) : 0;
    const down = Math.max(0, input.downPaymentCents ?? 0);
    const financed = Math.max(0, price - credit - down);
    return {
      sku: input.sku,
      months: 24,
      aprPercent: 0,
      devicePrice: money(price),
      downPayment: money(down),
      tradeInCredit: money(credit),
      financedAmount: money(financed),
      monthlyPayment: money(Math.ceil(financed / 24)),
      dueToday: money(down),
    };
  },
  order: ({ id }: { id: string }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    const o = c.orders.find((x) => x.id === id);
    return o ? orderView(o) : null;
  },

  /* ------------------------------ auth */
  requestSignInCode: ({ email }: { email: string }) => {
    const db = getDb();
    const normalized = email.trim().toLowerCase();
    const code = String(Math.floor(100000 + Math.random() * 900000));
    db.codes[normalized] = code;
    saveDb();
    return { email: normalized, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(), demoCode: code };
  },
  verifySignInCode: ({ email, code }: { email: string; code: string }) => {
    const db = getDb();
    const normalized = email.trim().toLowerCase();
    if (!/^\d{6}$/.test(code)) return validation('Enter the 6-digit code.', 'code');
    if (db.codes[normalized] !== code) return { __typename: 'InvalidSignInCodeError', code: 'INVALID_CODE', message: 'That code doesn’t match. Check it and try again.', attemptsLeft: 4 };
    const customer = db.customers.find((c) => c.email === normalized);
    if (!customer) return validation('This demo only knows the seeded customers. Pick one from the list.', 'email');
    delete db.codes[normalized];
    // An ended sandbox comes back as a fresh copy of the seed, like a new sign-in on the API.
    if ((db.sandboxes[customer.id] ?? Infinity) <= Date.now()) resetDb(customer.id);
    const fresh = db.customers.find((c) => c.id === customer.id)!;
    return { __typename: 'AuthPayload', ...issueSession(fresh) };
  },
  refreshSession: ({ refreshToken }: { refreshToken: string }) => {
    const db = getDb();
    const customerId = db.refreshTokens[refreshToken];
    if (!customerId) throw unauthenticated('Your session has ended. Sign in again.');
    delete db.refreshTokens[refreshToken];
    if ((db.sandboxes[customerId] ?? Infinity) <= Date.now()) {
      saveDb();
      throw unauthenticated('This demo session has ended. Sign in again for a fresh copy.', 'DEMO_SESSION_EXPIRED');
    }
    const customer = db.customers.find((c) => c.id === customerId);
    if (!customer) throw unauthenticated('Your session has ended. Sign in again.');
    return issueSession(customer);
  },
  signOut: ({ refreshToken }: { refreshToken: string }, ctx: MockContext) => {
    const db = getDb();
    if (ctx.token) delete db.sessions[ctx.token];
    delete db.refreshTokens[refreshToken];
    saveDb();
    return true;
  },
  applyAccountPromo: ({ code }: { code: string }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    const entered = code.trim().toUpperCase();
    if (!entered) return validation('Enter a promo code.', 'code');
    const promo = ACCOUNT_PROMOS[entered];
    if (!promo) return { __typename: 'InvalidCodeError', code: 'INVALID_CODE', codeEntered: code, message: 'That code is not valid. Try CLOUD9, SKYHIGH or WELCOME10.' };
    if (c.promos.some((p) => p.code === entered)) return { __typename: 'InvalidCodeError', code: 'INVALID_CODE', codeEntered: code, message: `You have already used ${entered} on this account.` };
    const planCents = c.line ? (planById(c.line.planId)?.priceCents ?? 0) : 0;
    const creditCents = promo.credit(planCents);
    const appliedAt = new Date().toISOString();
    c.promos.unshift({ code: entered, label: promo.label, creditCents, appliedAt });
    c.balanceCents -= creditCents;
    if (c.balanceCents <= 0 && c.status === 'PAYMENT_DUE') c.status = 'ACTIVE';
    c.transactions.unshift({ id: nextId('txn'), kind: 'PROMO_CREDIT', description: `Promo ${entered}`, method: 'Account credit', amountCents: -creditCents, createdAt: appliedAt });
    saveDb();
    return { __typename: 'Account', ...accountView(c) };
  },
  resetDemoData: (_: unknown, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    resetDb(c.id);
    return customerView(requireCustomer(ctx));
  },

  /* ------------------------------ payments */
  setAutopay: ({ enabled, paymentMethodId }: { enabled: boolean; paymentMethodId?: string | null }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    if (enabled && !c.cards.length) throw new GraphQLError('Add a payment method before turning on auto-pay.', { extensions: { code: 'BAD_USER_INPUT' } });
    if (paymentMethodId) c.cards = c.cards.map((x) => ({ ...x, isDefault: x.id === paymentMethodId }));
    c.autopay = enabled;
    saveDb();
    return accountView(c);
  },
  addFunds: ({ input }: { input: { amountCents: number; paymentMethodId: string; idempotencyKey: string } }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    if (!Number.isInteger(input.amountCents) || input.amountCents < 500) return validation('Add at least $5.00.', 'amountCents');
    if (input.amountCents > 50_000) return validation('That’s more than this demo allows.', 'amountCents');
    const card = c.cards.find((x) => x.id === input.paymentMethodId);
    if (!card) return validation('Pick a saved card.', 'paymentMethodId');
    if (card.last4 === '0002') return declined();
    c.balanceCents -= input.amountCents;
    if (c.balanceCents <= 0 && c.status === 'PAYMENT_DUE') c.status = 'ACTIVE';
    const createdAt = new Date().toISOString();
    const id = nextId('pay');
    c.transactions.unshift({ id: nextId('txn'), kind: 'TOP_UP', description: 'Payment', method: cardLabel(card), amountCents: -input.amountCents, createdAt });
    saveDb();
    return { __typename: 'Payment', id, status: 'SUCCEEDED', amount: money(input.amountCents), refunded: money(0), createdAt, description: 'Payment', paymentMethod: cardView(card) };
  },
  addPaymentMethod: ({ input }: { input: { token?: string | null; card?: unknown; makeDefault?: boolean | null } }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    // tok_test_<last4><brand>_… comes from the portal's test tokenizer; the mock never sees a card number.
    const m = /^tok_test_(\d{4})_(visa|mastercard|amex)_(\d{2})(\d{2})_[a-z0-9]+$/i.exec(input.token ?? '');
    if (!m) return validation('Card token is invalid. Tokenize the card first.', 'token');
    const makeDefault = input.makeDefault ?? true;
    const card: CardRow = {
      id: nextId('pm'),
      brand: m[2]!.toUpperCase() as CardRow['brand'],
      last4: m[1]!,
      expMonth: Number(m[3]),
      expYear: 2000 + Number(m[4]),
      holderName: c.name,
      isDefault: makeDefault || c.cards.length === 0,
      createdAt: new Date().toISOString(),
    };
    if (card.isDefault) c.cards = c.cards.map((x) => ({ ...x, isDefault: false }));
    c.cards.push(card);
    saveDb();
    return { __typename: 'PaymentMethod', ...card };
  },
  setDefaultPaymentMethod: ({ id }: { id: string }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    if (!c.cards.some((x) => x.id === id)) throw new GraphQLError('Unknown payment method', { extensions: { code: 'NOT_FOUND' } });
    c.cards = c.cards.map((x) => ({ ...x, isDefault: x.id === id }));
    saveDb();
    return cardView(c.cards.find((x) => x.id === id)!);
  },
  removePaymentMethod: ({ id }: { id: string }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    const target = c.cards.find((x) => x.id === id);
    if (!target) return false;
    if (target.isDefault && c.autopay && c.cards.length === 1) throw new GraphQLError('Turn off auto-pay before removing your only card.', { extensions: { code: 'BAD_USER_INPUT' } });
    c.cards = c.cards.filter((x) => x.id !== id);
    if (target.isDefault && c.cards[0]) c.cards[0].isDefault = true;
    saveDb();
    return true;
  },

  /* ------------------------------ plans and shop */
  changePlan: ({ input }: { input: { planId: string; subscriptionId: string; timing?: 'NOW' | 'NEXT_CYCLE' } }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    if (!c.line || c.line.id !== input.subscriptionId) throw new GraphQLError('Unknown subscription', { extensions: { code: 'NOT_FOUND' } });
    if (!planById(input.planId)) throw new GraphQLError('Unknown plan', { extensions: { code: 'BAD_USER_INPUT' } });
    if ((input.timing ?? 'NEXT_CYCLE') === 'NOW') {
      c.line.planId = input.planId;
      c.line.pendingPlanId = null;
    } else {
      c.line.pendingPlanId = input.planId === c.line.planId ? null : input.planId;
    }
    saveDb();
    return subscriptionView(c);
  },
  purchaseAddOn: ({ input }: { input: { addOnId: string; subscriptionId: string; payWith?: 'CARD' | 'BALANCE'; idempotencyKey: string } }, ctx: MockContext) => {
    const c = requireCustomer(ctx);
    if (!c.line || c.line.id !== input.subscriptionId) return notEligible('You need an active line for add-ons.');
    const addOn = ADD_ONS.find((a) => a.id === input.addOnId);
    if (!addOn) return validation('Unknown add-on.', 'addOnId');
    if (input.payWith === 'BALANCE') {
      if (-c.balanceCents < addOn.priceCents) return validation('Not enough account credit. Pay by card instead.', 'payWith');
      c.balanceCents += addOn.priceCents;
      c.transactions.unshift({ id: nextId('txn'), kind: 'ADD_ON', description: addOn.name, method: 'Account credit', amountCents: addOn.priceCents, createdAt: new Date().toISOString() });
    } else {
      const failure = charge(c, addOn.priceCents, addOn.name, 'ADD_ON');
      if (failure) return failure;
    }
    c.line.addOns.push({ id: nextId('own'), addOnId: addOn.id, purchasedAt: new Date().toISOString(), used: 0 });
    const order: OrderRow = {
      id: nextId('ord'),
      number: orderNumber(),
      type: 'ADD_ON',
      placedAt: new Date().toISOString(),
      lines: [{ label: addOn.name, detail: addOn.description, amountCents: addOn.priceCents, monthly: false }],
      dueTodayCents: addOn.priceCents,
      monthlyCents: 0,
      delivery: { method: 'NONE' },
      details: { addOnId: addOn.id, payWith: input.payWith ?? 'CARD' },
    };
    c.orders.unshift(order);
    saveDb();
    return { __typename: 'Order', ...orderView(order) };
  },
  placeUpgradeOrder: (
    {
      input,
    }: {
      input: {
        sku: string;
        financing: boolean;
        paymentMethodId: string;
        tradeInQuoteId?: string | null;
        downPaymentCents?: number | null;
        delivery: { method: 'SHIP' | 'PICKUP' | 'NONE'; address?: Record<string, string | null> | null; storeId?: string | null };
        idempotencyKey: string;
      };
    },
    ctx: MockContext,
  ) => {
    const c = requireCustomer(ctx);
    if (!c.line) return notEligible('You need an active line to upgrade.');
    if (c.status === 'PAYMENT_DUE') return notEligible('Pay your balance to unlock upgrades.');
    const found = findSku(input.sku);
    if (!found) return validation('Unknown phone.', 'sku');
    if (found.storage.stock <= 0) return { __typename: 'OutOfStockError', code: 'OUT_OF_STOCK', message: `${found.device.name} ${found.storage.gb} GB is out of stock.`, sku: input.sku };
    if (input.delivery.method === 'SHIP' && !input.delivery.address) return validation('Add a shipping address.', 'delivery.address');
    if (input.delivery.method === 'PICKUP' && !STORES.some((s) => s.id === input.delivery.storeId)) return validation('Pick a store.', 'delivery.storeId');
    const card = c.cards.find((x) => x.id === input.paymentMethodId);
    if (!card) return validation('Pick a saved card.', 'paymentMethodId');
    const credit = input.tradeInQuoteId ? (getDb().tradeIns[input.tradeInQuoteId]?.creditCents ?? 0) : 0;
    const price = found.storage.priceCents;
    const down = Math.max(0, input.downPaymentCents ?? 0);
    const dueToday = input.financing ? down : Math.max(0, price - credit);
    const monthly = input.financing ? Math.ceil(Math.max(0, price - credit - down) / 24) : 0;
    if (dueToday > 0) {
      const failure = charge(c, dueToday, `${found.device.name} ${found.storage.gb} GB`, 'DEVICE');
      if (failure) return failure;
    } else if (card.last4 === '0002') return declined();
    found.storage.stock -= 1;
    const color = found.device.colors.find((x) => x.id === found.colorId)!;
    const order: OrderRow = {
      id: nextId('ord'),
      number: orderNumber(),
      type: 'UPGRADE',
      placedAt: new Date().toISOString(),
      lines: [
        { label: `${found.device.name}, ${found.storage.gb} GB, ${color.name}`, detail: input.financing ? '24 monthly payments, 0% APR' : 'Paid in full', amountCents: price, monthly: false },
        ...(credit ? [{ label: 'Trade-in credit', detail: null, amountCents: -credit, monthly: false }] : []),
        ...(monthly ? [{ label: 'Device payment', detail: '24 months', amountCents: monthly, monthly: true }] : []),
      ],
      dueTodayCents: dueToday,
      monthlyCents: monthly,
      delivery: { method: input.delivery.method, address: input.delivery.address ?? undefined, storeId: input.delivery.storeId ?? undefined },
      details: { sku: skuOf(found.device.id, found.colorId, found.storage.gb), financing: input.financing, monthlyCents: monthly, tradeInQuoteId: input.tradeInQuoteId ?? null },
    };
    c.orders.unshift(order);
    saveDb();
    return { __typename: 'Order', ...orderView(order) };
  },
};

function findSku(sku: string) {
  for (const device of DEVICES) {
    for (const color of device.colors) {
      for (const storage of device.storage) {
        if (skuOf(device.id, color.id, storage.gb) === sku.toUpperCase()) return { device, colorId: color.id, storage };
      }
    }
  }
  return null;
}

function priceOfSku(sku: string): number | null {
  return findSku(sku)?.storage.priceCents ?? null;
}
