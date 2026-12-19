/** The three wagering markets supported by this terminal. */
export type MarketType = 'WIN' | 'TRIFECTA' | 'PICK_4';

/** Returns the display label for a market, normalising PICK_4 to 'PICK 4'. */
export function formatMarketLabel(market: MarketType): string {
  return market === 'PICK_4' ? 'PICK 4' : market;
}

/**
 * Rounds a monetary value to exactly 2 decimal places.
 * Number.EPSILON is added before rounding to avoid floating-point drift
 * (e.g. 0.1 + 0.2 evaluates to 0.30000000000000004 without it).
 */
export function roundCurrency(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}
