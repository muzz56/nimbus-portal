/**
 * Help content ships with the Support remote. The Nimbus API has no help-centre endpoint, and
 * content like this would normally come from a CMS, so it is versioned and deployed with the
 * team that owns it (Team Beacon), independently of everyone else.
 */
export interface HelpTopic {
  id: string;
  category: 'Billing' | 'Plans' | 'Devices' | 'Network' | 'Travel';
  title: string;
  summary: string;
}

export const HELP_TOPICS: HelpTopic[] = [
  { id: 'bill-explained', category: 'Billing', title: 'Understanding your bill', summary: 'Your plan is billed on the same day each month. Add-ons appear as one-off charges, and any account credit is applied before your card is charged.' },
  { id: 'autopay', category: 'Billing', title: 'Turning auto-pay on or off', summary: 'Go to Payments and flip the auto-pay switch. Your default card is charged on each bill date, and you can change cards at any time.' },
  { id: 'declined', category: 'Billing', title: 'My payment was declined', summary: 'Check the card’s expiry date, or add another card in Payments and make it your default. Your line stays active for a few days while you sort it out.' },
  { id: 'change-plan', category: 'Plans', title: 'Changing your plan', summary: 'Pick a new plan in Shop. Switch right away and this month’s usage carries over, or schedule it for your next bill date.' },
  { id: 'data-topup', category: 'Plans', title: 'Running low on data', summary: 'Add a 5 GB or 15 GB top-up from Shop. It works straight away and lasts until the end of your billing cycle.' },
  { id: 'esim', category: 'Devices', title: 'Setting up an eSIM', summary: 'Open the Nimbus app on your new phone and follow the eSIM steps. Keep Wi-Fi on; the profile downloads in about a minute.' },
  { id: 'upgrade', category: 'Devices', title: 'Upgrading your phone', summary: 'Shop checks your eligibility, quotes your trade-in, and lets you pay in full or over 24 months at 0% APR.' },
  { id: 'trade-in', category: 'Devices', title: 'How trade-in credit works', summary: 'Your quote is locked for 7 days. Credit is applied once we receive and check your old phone.' },
  { id: 'coverage', category: 'Network', title: 'Poor signal at home', summary: 'Restart your phone and turn on Wi-Fi calling in settings. If it keeps happening, contact us and we’ll check the network near you.' },
  { id: 'roaming', category: 'Travel', title: 'Using your phone abroad', summary: 'Buy a roam day or week pass in Shop before you go. Your plan’s data, talk and text then work in 140 destinations.' },
];
