import { gql } from '@apollo/client';

/** Prefills the contact form and tailors the topic list. The only API call this remote makes. */
export const SUPPORT_PROFILE = gql`
  query SupportProfile {
    me {
      id
      name
      phone
      account {
        id
        status
        subscriptions {
          id
          status
          phoneNumber
        }
      }
    }
  }
`;

export interface SupportProfile {
  me: {
    id: string;
    name: string;
    phone: string | null;
    account: { id: string; status: 'ACTIVE' | 'PAYMENT_DUE' | 'SUSPENDED'; subscriptions: { id: string; status: string; phoneNumber: string | null }[] } | null;
  } | null;
}
