// Pure odds math for Novyn's pari-mutuel pools. Winners split the whole pool pro-rata to their stake.
// No fee is taken from stakes, so a winning stake receives: stake / winningPool * totalPool.

export type OddsRow = {
  index: number;
  pool: number;
  /** Share of the pool on this option, 0 to 1. With an empty pool every option is equal. */
  probability: number;
  /** What 1 zkLTC staked now would return if this option wins, including your own effect on the pool. */
  multiple: number;
};

export type Scenario = {
  label: string;
  kind: 'win' | 'lose' | 'void';
  payout: number;
  profit: number;
};

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function impliedProbabilities(pools: number[]): number[] {
  const total = sum(pools);
  if (pools.length === 0) return [];
  if (total <= 0) return pools.map(() => 1 / pools.length);
  return pools.map((p) => p / total);
}

/** Payout if `option` wins, when `stake` is added to it now. Own stake is included in both pools. */
export function payoutIfWins(pools: number[], option: number, stake: number): number {
  if (!(stake > 0) || option < 0 || option >= pools.length) return 0;
  const side = pools[option] + stake;
  const total = sum(pools) + stake;
  return (stake / side) * total;
}

export function oddsTable(pools: number[]): OddsRow[] {
  const probs = impliedProbabilities(pools);
  return pools.map((pool, index) => ({
    index,
    pool,
    probability: probs[index],
    multiple: payoutIfWins(pools, index, 1),
  }));
}

/** Pool shares after `stake` lands on `option`: shows how much a stake moves the odds. */
export function probabilitiesAfterStake(pools: number[], option: number, stake: number): number[] {
  if (!(stake > 0) || option < 0 || option >= pools.length) return impliedProbabilities(pools);
  return impliedProbabilities(pools.map((p, i) => (i === option ? p + stake : p)));
}

export function scenarios(labels: string[], pools: number[], option: number, stake: number): Scenario[] {
  if (!(stake > 0) || option < 0 || option >= labels.length) return [];
  const win = payoutIfWins(pools, option, stake);
  const out: Scenario[] = [
    { label: `${labels[option]} wins`, kind: 'win', payout: win, profit: win - stake },
    { label: `Another option wins`, kind: 'lose', payout: 0, profit: -stake },
    { label: 'Market is voided', kind: 'void', payout: stake, profit: 0 },
  ];
  return out;
}

/** Fraction of the pool held by the largest option. 1 / n means perfectly balanced; 1 means one-sided. */
export function concentration(pools: number[]): number {
  const total = sum(pools);
  if (total <= 0 || pools.length === 0) return 1 / Math.max(pools.length, 1);
  return Math.max(...pools) / total;
}
