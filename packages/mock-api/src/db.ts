/**
 * In-memory data for the fictional carrier Nimbus Mobile, persisted to localStorage so a reload keeps your changes.
 * Catalogue ids and the demo customers mirror the Nimbus API's seed data, so switching PUBLIC_API_MODE to "live"
 * shows the same people, plans and phones.
 */

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString();

export interface PlanRow {
  id: string;
  name: string;
  priceCents: number;
  dataGb: number | null;
  minutes: number | null;
  texts: number | null;
  hotspotGb: number;
  network: string;
  speed: string;
  tagline: string;
  perks: string[];
  popular: boolean;
}

export const PLANS: PlanRow[] = [
  { id: 'drizzle', name: 'Drizzle', priceCents: 2500, dataGb: 10, minutes: null, texts: null, hotspotGb: 2, network: '5G', speed: 'Up to 250 Mbps', tagline: 'For light scrollers', perks: ['10 GB data', 'Unlimited talk and text', 'Wi-Fi calling'], popular: false },
  { id: 'breeze', name: 'Breeze', priceCents: 3500, dataGb: 40, minutes: null, texts: null, hotspotGb: 10, network: '5G+', speed: 'Up to 1 Gbps', tagline: 'The everyday pick', perks: ['40 GB data', 'Unlimited talk and text', '10 GB hotspot', 'Wi-Fi calling'], popular: true },
  { id: 'gale', name: 'Gale', priceCents: 4500, dataGb: 80, minutes: null, texts: null, hotspotGb: 25, network: '5G+', speed: 'Up to 1 Gbps', tagline: 'Stream without counting', perks: ['80 GB data', 'Unlimited talk and text', '25 GB hotspot', 'Calls to 20 countries'], popular: false },
  { id: 'storm', name: 'Storm', priceCents: 6000, dataGb: null, minutes: null, texts: null, hotspotGb: 50, network: '5G+', speed: 'Up to 2 Gbps', tagline: 'No ceiling at all', perks: ['Unlimited data', 'Unlimited talk and text', '50 GB hotspot', 'Calls to 60 countries'], popular: false },
];

export interface AddOnRow {
  id: string;
  name: string;
  priceCents: number;
  description: string;
  kind: 'DATA' | 'HOTSPOT' | 'INTL' | 'ROAM';
  amount: number;
  unit: string;
}

export const ADD_ONS: AddOnRow[] = [
  { id: 'data-5', name: '5 GB data top-up', priceCents: 1000, description: 'Adds 5 GB of data to this cycle.', kind: 'DATA', amount: 5, unit: 'GB' },
  { id: 'data-15', name: '15 GB data top-up', priceCents: 2500, description: 'Adds 15 GB of data to this cycle.', kind: 'DATA', amount: 15, unit: 'GB' },
  { id: 'intl-300', name: 'World calling 300', priceCents: 800, description: '300 minutes to 80 countries this cycle.', kind: 'INTL', amount: 300, unit: 'min' },
  { id: 'roam-day', name: 'Roam day pass', priceCents: 700, description: 'Use your plan abroad for 24 hours.', kind: 'ROAM', amount: 1, unit: 'day' },
  { id: 'roam-week', name: 'Roam week pass', priceCents: 3500, description: 'Seven days of roaming in 140 destinations.', kind: 'ROAM', amount: 7, unit: 'days' },
  { id: 'hotspot-10', name: 'Hotspot boost', priceCents: 500, description: 'Adds 10 GB of hotspot this cycle.', kind: 'HOTSPOT', amount: 10, unit: 'GB' },
];

type Color = { id: string; name: string; hex: string };
export interface DeviceRow {
  id: string;
  name: string;
  maker: string;
  blurb: string;
  specs: string[];
  foldable: boolean;
  colors: Color[];
  storage: { gb: number; priceCents: number; stock: number }[];
}

export const DEVICES: DeviceRow[] = [
  { id: 'lumio-one', name: 'Lumio One', maker: 'Lumio', blurb: '6.1" OLED, all-day battery, dual camera.', specs: ['6.1" OLED', 'Dual 48 MP camera', '5G'], foldable: false, colors: [{ id: 'dusk', name: 'Dusk', hex: '#5A5FA8' }, { id: 'mint', name: 'Mint', hex: '#9BE3C4' }, { id: 'chalk', name: 'Chalk', hex: '#E9E6F2' }], storage: [{ gb: 128, priceCents: 49900, stock: 12 }, { gb: 256, priceCents: 57900, stock: 8 }] },
  { id: 'lumio-one-pro', name: 'Lumio One Pro', maker: 'Lumio', blurb: '6.7" 120 Hz display, 5x zoom, titanium frame.', specs: ['6.7" 120 Hz', '5x zoom', 'Titanium'], foldable: false, colors: [{ id: 'graphite', name: 'Graphite', hex: '#5A5C6E' }, { id: 'aurora', name: 'Aurora', hex: '#B9A7FF' }, { id: 'sand', name: 'Sand', hex: '#D8C3A0' }], storage: [{ gb: 256, priceCents: 89900, stock: 6 }, { gb: 512, priceCents: 104900, stock: 3 }, { gb: 1024, priceCents: 122900, stock: 0 }] },
  { id: 'vela-5', name: 'Vela 5', maker: 'Vela', blurb: 'Big battery, bright screen, great value.', specs: ['6.5" LCD', '5000 mAh', '5G'], foldable: false, colors: [{ id: 'ocean', name: 'Ocean', hex: '#3E8ED0' }, { id: 'coral', name: 'Coral', hex: '#FF8A7A' }], storage: [{ gb: 128, priceCents: 29900, stock: 20 }, { gb: 256, priceCents: 34900, stock: 9 }] },
  { id: 'kestrel-fold', name: 'Kestrel Fold', maker: 'Kestrel', blurb: 'Opens to a 7.6" tablet. Closes to a pocket.', specs: ['7.6" foldable', 'Dual screen', '5G+'], foldable: true, colors: [{ id: 'night', name: 'Night', hex: '#4A4F96' }, { id: 'frost', name: 'Frost', hex: '#BFE6FF' }], storage: [{ gb: 256, priceCents: 129900, stock: 4 }, { gb: 512, priceCents: 141900, stock: 2 }] },
];

export const TRADE_IN_MODELS = [
  { id: 'lumio-one-2023', name: 'Lumio One (2023)', valueCents: 24000 },
  { id: 'lumio-mini', name: 'Lumio Mini', valueCents: 16000 },
  { id: 'vela-4', name: 'Vela 4', valueCents: 11000 },
  { id: 'kestrel-flip', name: 'Kestrel Flip', valueCents: 32000 },
];

export const STORES = [
  { id: 'harbor', name: 'Nimbus Store, Harbor Point', address: '120 Pier Avenue, Seattle, WA', hours: 'Open today until 8 pm' },
  { id: 'lakeside', name: 'Nimbus Store, Lakeside Mall', address: '4400 Lakeside Drive, Austin, TX', hours: 'Open today until 9 pm' },
];

/** Published processor test numbers. 4000 0000 0000 0002 tokenizes but declines when charged. */
export const TEST_CARDS = [
  { number: '4242424242424242', label: 'Visa, approves' },
  { number: '5555555555554444', label: 'Mastercard, approves' },
  { number: '4000000000000002', label: 'Visa, declines' },
];

export interface CardRow {
  id: string;
  brand: 'VISA' | 'MASTERCARD' | 'AMEX' | 'DISCOVER';
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string;
  isDefault: boolean;
  createdAt: string;
}

export interface TransactionRow {
  id: string;
  kind: 'ADD_ON' | 'ADJUSTMENT' | 'DEVICE' | 'PLAN_CHARGE' | 'PROMO_CREDIT' | 'REFERRAL_CREDIT' | 'REFUND' | 'TOP_UP' | 'VOUCHER';
  description: string;
  method: string;
  amountCents: number; // positive charge, negative credit
  createdAt: string;
}

export interface OrderRow {
  id: string;
  number: string;
  type: 'ADD_ON' | 'UPGRADE';
  placedAt: string;
  lines: { label: string; detail: string | null; amountCents: number; monthly: boolean }[];
  dueTodayCents: number;
  monthlyCents: number;
  delivery: { method: 'SHIP' | 'PICKUP' | 'NONE'; address?: Record<string, string | null>; storeId?: string } | null;
  details: Record<string, unknown>;
}

export interface CustomerRow {
  id: string;
  email: string;
  name: string;
  description: string;
  phone: string | null;
  createdAt: string;
  accountNumber: string;
  status: 'ACTIVE' | 'PAYMENT_DUE' | 'SUSPENDED';
  autopay: boolean;
  balanceCents: number; // positive owed, negative credit
  line: {
    id: string;
    planId: string;
    pendingPlanId: string | null;
    phoneNumber: string;
    activatedAt: string;
    usage: { dataGb: number; minutes: number; texts: number; hotspotGb: number };
    addOns: { id: string; addOnId: string; purchasedAt: string; used: number }[];
  } | null;
  cards: CardRow[];
  transactions: TransactionRow[];
  orders: OrderRow[];
}

function seedCustomers(now = Date.now()): CustomerRow[] {
  const history = (method: string, planName: string, cents: number, months: number): TransactionRow[] =>
    Array.from({ length: months }, (_, i) => ({
      id: `txn-${planName.toLowerCase()}-${i}`,
      kind: i % 5 === 2 ? 'ADD_ON' : 'PLAN_CHARGE',
      description: i % 5 === 2 ? '5 GB data top-up' : `${planName} plan`,
      method,
      amountCents: i % 5 === 2 ? 1000 : cents,
      createdAt: iso(now - (i * 30 + 6) * DAY),
    }));
  return [
    {
      id: 'cus_alex',
      email: 'alex@nimbus.example',
      name: 'Alex Moreno',
      description: 'Active Breeze line with usage, add-ons, auto-pay and history. Try upgrades, add-ons and plan changes.',
      phone: '2065550142',
      createdAt: iso(now - 600 * DAY),
      accountNumber: 'NB-204-118',
      status: 'ACTIVE',
      autopay: true,
      balanceCents: -1250,
      line: {
        id: 'sub_alex',
        planId: 'breeze',
        pendingPlanId: null,
        phoneNumber: '2065550142',
        activatedAt: iso(now - 600 * DAY),
        usage: { dataGb: 27.4, minutes: 312, texts: 845, hotspotGb: 3.2 },
        addOns: [{ id: 'own_alex_1', addOnId: 'data-5', purchasedAt: iso(now - 4 * DAY), used: 1.5 }],
      },
      cards: [{ id: 'pm_alex_visa', brand: 'VISA', last4: '4242', expMonth: 9, expYear: 2029, holderName: 'Alex Moreno', isDefault: true, createdAt: iso(now - 600 * DAY) }],
      transactions: [
        { id: 'txn-alex-credit', kind: 'PROMO_CREDIT', description: 'Loyalty credit', method: 'Account credit', amountCents: -1250, createdAt: iso(now - 2 * DAY) },
        ...history('Visa •••• 4242', 'Breeze', 3500, 12),
      ],
      orders: [],
    },
    {
      id: 'cus_sam',
      email: 'sam@nimbus.example',
      name: 'Sam Rivera',
      description: 'Payment due on a Drizzle line, with a card that declines. Shows failure and recovery paths.',
      phone: '3125550177',
      createdAt: iso(now - 200 * DAY),
      accountNumber: 'NB-377-905',
      status: 'PAYMENT_DUE',
      autopay: false,
      balanceCents: 3500,
      line: {
        id: 'sub_sam',
        planId: 'drizzle',
        pendingPlanId: null,
        phoneNumber: '3125550177',
        activatedAt: iso(now - 200 * DAY),
        usage: { dataGb: 9.1, minutes: 488, texts: 1290, hotspotGb: 1.6 },
        addOns: [],
      },
      cards: [{ id: 'pm_sam_visa', brand: 'VISA', last4: '0002', expMonth: 4, expYear: 2028, holderName: 'Sam Rivera', isDefault: true, createdAt: iso(now - 200 * DAY) }],
      transactions: history('Visa •••• 0002', 'Drizzle', 2500, 6),
      orders: [],
    },
    {
      id: 'cus_jo',
      email: 'jo@nimbus.example',
      name: 'Jo Park',
      description: 'New customer with no line yet. Shows the empty states.',
      phone: null,
      createdAt: iso(now - 3 * DAY),
      accountNumber: 'NB-512-660',
      status: 'ACTIVE',
      autopay: false,
      balanceCents: 0,
      line: null,
      cards: [],
      transactions: [],
      orders: [],
    },
  ];
}

export interface Db {
  version: number;
  customers: CustomerRow[];
  sessions: Record<string, string>; // access token → customer id
  codes: Record<string, string>; // email → pending sign-in code
  tradeIns: Record<string, { modelId: string; condition: string; creditCents: number; expiresAt: string }>;
  seq: number;
}

const STORAGE_KEY = 'nimbus.mockdb.v2';
const DB_VERSION = 2;

const fresh = (): Db => ({ version: DB_VERSION, customers: seedCustomers(), sessions: {}, codes: {}, tradeIns: {}, seq: 1 });

let memory: Db | null = null;

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function getDb(): Db {
  if (memory) return memory;
  const raw = storage()?.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Db;
      if (parsed.version === DB_VERSION) return (memory = parsed);
    } catch {
      /* fall through */
    }
  }
  return (memory = fresh());
}

export function saveDb(): void {
  if (memory) storage()?.setItem(STORAGE_KEY, JSON.stringify(memory));
}

/** Reset everything, or just one customer back to their seed. */
export function resetDb(customerId?: string): void {
  if (!customerId) {
    memory = fresh();
  } else {
    const db = getDb();
    const seed = seedCustomers().find((c) => c.id === customerId);
    if (seed) db.customers = db.customers.map((c) => (c.id === customerId ? seed : c));
  }
  saveDb();
}

export function nextId(prefix: string): string {
  const db = getDb();
  db.seq += 1;
  return `${prefix}_${Date.now().toString(36)}${db.seq}`;
}

export const MOCK_STORAGE_KEY = STORAGE_KEY;
export const time = { DAY, iso };
