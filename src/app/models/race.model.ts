import { MarketType } from './market-type.model';
import { Runner } from './runner.model';

/** A single race within a meeting, with its runner list and the markets available for wagering. */
export class Race {
  constructor(
    public raceNo: number,
    public raceName: string,
    /**
     * Markets accepted on this race.  A race that appears as leg 2–4 of a PICK_4
     * does NOT need PICK_4 in its own list — only the starting race of the leg
     * declares PICK_4 support.
     */
    public supportedMarkets: MarketType[],
    public runners: Runner[]
  ) {}

  /** Returns the runner matching the given number, or undefined if the number is invalid. */
  findRunner(runnerNo: number): Runner | undefined {
    return this.runners.find(r => r.runnerNo === runnerNo);
  }

  /** Returns true when this race can accept bets of the given market type. */
  supportsMarket(market: MarketType): boolean {
    return this.supportedMarkets.includes(market);
  }
}
