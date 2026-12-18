export type RecentCharges = { edges: { node: { createdAt: string; amount: { cents: number } } }[] } | null | undefined;

/** Charges per calendar month (credits and payments left out), oldest first, at most the last six months. */
export function monthlyCharges(recent: RecentCharges) {
  const byMonth = new Map<string, number>();
  for (const { node } of recent?.edges ?? []) {
    if (node.amount.cents <= 0) continue;
    const month = node.createdAt.slice(0, 7);
    byMonth.set(month, (byMonth.get(month) ?? 0) + node.amount.cents);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, cents]) => ({ month, cents }));
}
