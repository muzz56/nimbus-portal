import { gql } from '@apollo/client';

/*
 * Every operation here is validated against the Nimbus API schema by packages/mock-api/src/contract.test.ts.
 * Keep each one self-contained (no ${fragment} interpolation) so the test can parse it on its own.
 */

export const CATALOG = gql`
  query ShopCatalog {
    addOns {
      id
      name
      description
      kind
      amount
      unit
      price {
        cents
      }
    }
    plans {
      id
      name
      tagline
      dataGb
      minutes
      texts
      hotspotGb
      speed
      perks
      popular
      isTrial
      price {
        cents
      }
    }
    me {
      id
      account {
        id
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
          }
          pendingPlan {
            id
            name
          }
        }
      }
    }
  }
`;

export const PURCHASE_ADD_ON = gql`
  mutation PurchaseAddOn($input: PurchaseAddOnInput!) {
    purchaseAddOn(input: $input) {
      __typename
      ... on Order {
        id
        number
        status
        dueToday {
          cents
        }
      }
      ... on PaymentDeclinedError {
        message
      }
      ... on NotEligibleError {
        message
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

export const CHANGE_PLAN = gql`
  mutation ChangePlan($input: ChangePlanInput!) {
    changePlan(input: $input) {
      id
      cycleEnd
      plan {
        id
        name
      }
      pendingPlan {
        id
        name
      }
    }
  }
`;

export const UPGRADE_START = gql`
  query UpgradeStart {
    upgradeEligibility {
      eligible
      reason
      subscriptionId
      devicePaymentsLeft {
        cents
      }
      currentPlan {
        id
        name
      }
    }
    devices {
      id
      name
      maker
      blurb
      colors {
        id
        name
        hex
      }
      fromPrice {
        cents
      }
      variants {
        sku
        colorId
        storageGb
        storageLabel
        inStock
        price {
          cents
        }
      }
    }
    tradeInModels {
      id
      name
    }
    stores {
      id
      name
      address
      hours
    }
    me {
      id
      name
      paymentMethods {
        id
        brand
        last4
        isDefault
      }
    }
  }
`;

export const TRADE_IN_QUOTE = gql`
  query TradeInQuote($input: TradeInInput!) {
    tradeInQuote(input: $input) {
      __typename
      ... on TradeInQuote {
        id
        condition
        expiresAt
        credit {
          cents
        }
        model {
          id
          name
        }
      }
      ... on NotEligibleError {
        message
      }
      ... on ServiceUnavailableError {
        message
      }
    }
  }
`;

export const FINANCING_QUOTE = gql`
  query FinancingQuote($input: FinancingInput!) {
    financingQuote(input: $input) {
      sku
      months
      aprPercent
      devicePrice {
        cents
      }
      tradeInCredit {
        cents
      }
      downPayment {
        cents
      }
      financedAmount {
        cents
      }
      monthlyPayment {
        cents
      }
      dueToday {
        cents
      }
    }
  }
`;

export const PLACE_UPGRADE_ORDER = gql`
  mutation PlaceUpgradeOrder($input: PlaceUpgradeOrderInput!) {
    placeUpgradeOrder(input: $input) {
      __typename
      ... on Order {
        id
        number
        status
      }
      ... on PaymentDeclinedError {
        message
      }
      ... on OutOfStockError {
        message
      }
      ... on NotEligibleError {
        message
      }
      ... on QuoteExpiredError {
        message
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

export const ORDER = gql`
  query OrderTracking($id: ID!) {
    order(id: $id) {
      id
      number
      type
      status
      isTerminal
      placedAt
      dueToday {
        cents
      }
      monthly {
        cents
      }
      lines {
        label
        detail
        monthly
        amount {
          cents
        }
      }
      events {
        status
        at
        note
      }
      delivery {
        method
        store {
          id
          name
        }
      }
      tracking {
        carrier
        trackingNumber
        status
      }
    }
  }
`;

/* ------------------------------------------------------------------ types */

export type AddOnKind = 'DATA' | 'HOTSPOT' | 'INTL' | 'ROAM';
export interface AddOn {
  id: string;
  name: string;
  description: string;
  kind: AddOnKind;
  amount: number;
  unit: string;
  price: { cents: number };
}
export interface Plan {
  id: string;
  name: string;
  tagline: string;
  dataGb: number | null;
  minutes: number | null;
  texts: number | null;
  hotspotGb: number;
  speed: string;
  perks: string[];
  popular: boolean;
  isTrial: boolean;
  price: { cents: number };
}
export interface Line {
  id: string;
  status: string;
  cycleEnd: string;
  plan: { id: string; name: string };
  pendingPlan: { id: string; name: string } | null;
}
export interface CatalogData {
  addOns: AddOn[];
  plans: Plan[];
  me: { id: string; account: { id: string; balance: { cents: number }; subscriptions: Line[] } | null } | null;
}
export interface DeviceVariant {
  sku: string;
  colorId: string;
  storageGb: number;
  storageLabel: string;
  inStock: boolean;
  price: { cents: number };
}
export interface Device {
  id: string;
  name: string;
  maker: string;
  blurb: string;
  colors: { id: string; name: string; hex: string }[];
  fromPrice: { cents: number } | null;
  variants: DeviceVariant[];
}
export type OrderStatus = 'PLACED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'READY_FOR_PICKUP' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
export interface Order {
  id: string;
  number: string;
  type: 'ACTIVATION' | 'ADD_ON' | 'UPGRADE';
  status: OrderStatus;
  isTerminal: boolean;
  placedAt: string;
  dueToday: { cents: number };
  monthly: { cents: number };
  lines: { label: string; detail: string | null; monthly: boolean; amount: { cents: number } }[];
  events: { status: OrderStatus; at: string; note: string }[];
  delivery: { method: 'NONE' | 'PICKUP' | 'SHIP'; store: { id: string; name: string } | null } | null;
  tracking: { carrier: string | null; trackingNumber: string | null; status: string } | null;
}
/** Every mutation result in the API is a union of the success type and typed errors that carry a message. */
export type UnionResult = { __typename: string; message?: string };

export const activeLine = (data: CatalogData | undefined) => data?.me?.account?.subscriptions.find((s) => s.status !== 'CANCELLED') ?? null;
export const newIdempotencyKey = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
