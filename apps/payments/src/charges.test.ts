import { describe, expect, it } from 'vitest';
import { monthlyCharges } from './charges';

const tx = (createdAt: string, cents: number) => ({ node: { createdAt, amount: { cents } } });

describe('monthlyCharges', () => {
  it('sums charges per month, oldest first, and leaves out credits', () => {
    const recent = { edges: [tx('2026-12-12T10:00:00Z', 3500), tx('2026-12-16T10:00:00Z', -1250), tx('2026-11-12T10:00:00Z', 3500), tx('2026-11-20T10:00:00Z', 1000)] };
    expect(monthlyCharges(recent)).toEqual([
      { month: '2026-11', cents: 4500 },
      { month: '2026-12', cents: 3500 },
    ]);
  });

  it('keeps only the last six months', () => {
    const edges = Array.from({ length: 9 }, (_, i) => tx(`2026-0${i + 1}-15T00:00:00Z`, 100 * (i + 1)));
    const months = monthlyCharges({ edges });
    expect(months).toHaveLength(6);
    expect(months[0]).toEqual({ month: '2026-04', cents: 400 });
    expect(months[5]).toEqual({ month: '2026-09', cents: 900 });
  });

  it('handles no history', () => {
    expect(monthlyCharges(null)).toEqual([]);
    expect(monthlyCharges({ edges: [] })).toEqual([]);
  });
});
