/** A horse competing in a race, identified by its saddlecloth number. */
export class Runner {
  constructor(
    /** Unique number within the race (saddlecloth / barrier number). */
    public runnerNo: number,
    public runnerName: string,
    /** Current win odds displayed to the cashier (e.g. 2.40 → $2.40 per $1 staked). */
    public odds: number
  ) {}
}
