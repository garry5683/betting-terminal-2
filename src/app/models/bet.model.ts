import { formatMarketLabel, MarketType } from './market-type.model';
import { Meeting } from './meeting.model';
import { TicketSelection } from './ticket.model';

/** Result returned by Bet.validate() before any payment is attempted.
 *  Discriminated union: `error` is only present (and required) on the failure branch,
 *  so TypeScript enforces that callers narrow `valid === false` before accessing it. */
export type ValidationResult =
  | { valid: true }
  | { valid: false; error: string };

/** Returns true only for positive integers in the range 1–99 — rejects undefined, floats, zero, and unrealistic numbers. */
function isValidRunnerNo(runnerNo: number | undefined): runnerNo is number {
  return typeof runnerNo === 'number' && Number.isInteger(runnerNo) && runnerNo >= 1 && runnerNo <= 99;
}

/**
 * Base class for all wager types.
 * Subclasses implement market-specific validation, label generation,
 * and ticket-selection building.  The factory function createBet()
 * is the preferred way to instantiate a concrete bet.
 */
export abstract class Bet {
  constructor(
    public marketType: MarketType,
    public raceNumber: number,
    /** Ordered runner numbers, one per required input slot. */
    public selections: number[],
    public stake: number,
    /** Set when the wager is charged to a client account; absent for anonymous cash bets. */
    public clientId?: string
  ) {}

  /** Validates all selections against the live meeting data. Must pass before payment. */
  abstract validate(meeting: Meeting): ValidationResult;

  /** Number of runner input fields the bet slip must render (1 for WIN, 3 for TRIFECTA, 4 for PICK_4). */
  abstract getRequiredInputCount(): number;

  /** Human-readable labels for each runner input slot shown in the bet slip. */
  abstract getSelectionLabels(startRaceNo?: number): string[];

  /** Race numbers that this bet touches — used to highlight the relevant cards on the board. */
  abstract getTargetRaceNumbers(): number[];

  /** Converts selections to the TicketSelection format used on the issued ticket. */
  abstract toTicketSelections(meeting: Meeting): TicketSelection[];

  /** One-line description suitable for ledger entries and status messages. */
  abstract getSummary(): string;
}

/** Win bet: pick one runner to finish first in a single race. */
export class WinBet extends Bet {
  constructor(raceNumber: number, selections: number[], stake: number, clientId?: string) {
    super('WIN', raceNumber, selections, stake, clientId);
  }

  getRequiredInputCount(): number { return 1; }

  getSelectionLabels(): string[] { return ['Runner']; }

  getTargetRaceNumbers(): number[] { return [this.raceNumber]; }

  validate(meeting: Meeting): ValidationResult {
    const race = meeting.findRace(this.raceNumber);
    if (!race) return { valid: false, error: `Race ${this.raceNumber} not found` };
    if (!race.supportsMarket(this.marketType)) {
      return { valid: false, error: `${formatMarketLabel(this.marketType)} is not supported on Race ${this.raceNumber}` };
    }
    const runnerNo = this.selections[0];
    if (!isValidRunnerNo(runnerNo)) {
      return { valid: false, error: 'Please enter a valid runner number' };
    }
    if (!race.findRunner(runnerNo)) {
      return { valid: false, error: `Runner ${runnerNo} does not exist in Race ${this.raceNumber}` };
    }
    return { valid: true };
  }

  toTicketSelections(meeting: Meeting): TicketSelection[] {
    const race = meeting.findRace(this.raceNumber)!;
    const runner = race.findRunner(this.selections[0])!;
    return [{
      raceNo: this.raceNumber,
      runnerNo: runner.runnerNo,
      runnerName: runner.runnerName,
      odds: runner.odds
    }];
  }

  getSummary(): string {
    return `Win bet on Runner ${this.selections[0]} in Race ${this.raceNumber}`;
  }
}

/** Trifecta bet: predict the exact 1st, 2nd, and 3rd finishers in a single race. */
export class TrifectaBet extends Bet {
  constructor(raceNumber: number, selections: number[], stake: number, clientId?: string) {
    super('TRIFECTA', raceNumber, selections, stake, clientId);
  }

  getRequiredInputCount(): number { return 3; }

  getSelectionLabels(): string[] { return ['Runner 1 (1st)', 'Runner 2 (2nd)', 'Runner 3 (3rd)']; }

  getTargetRaceNumbers(): number[] { return [this.raceNumber]; }

  validate(meeting: Meeting): ValidationResult {
    const race = meeting.findRace(this.raceNumber);
    if (!race) return { valid: false, error: `Race ${this.raceNumber} not found` };
    if (!race.supportsMarket(this.marketType)) {
      return { valid: false, error: `${formatMarketLabel(this.marketType)} is not supported on Race ${this.raceNumber}` };
    }

    for (let i = 0; i < 3; i++) {
      const runnerNo = this.selections[i];
      if (!isValidRunnerNo(runnerNo)) {
        return { valid: false, error: `Please enter a valid runner number for Runner ${i + 1}` };
      }
      if (!race.findRunner(runnerNo)) {
        return { valid: false, error: `Runner ${runnerNo} does not exist in Race ${this.raceNumber}` };
      }
    }

    // All three positions must be distinct runners
    const unique = new Set(this.selections.slice(0, 3));
    if (unique.size < 3) {
      return { valid: false, error: 'Trifecta selections must be 3 unique runners' };
    }

    return { valid: true };
  }

  toTicketSelections(meeting: Meeting): TicketSelection[] {
    const race = meeting.findRace(this.raceNumber)!;
    return this.selections.slice(0, 3).map(runnerNo => {
      const runner = race.findRunner(runnerNo)!;
      return {
        raceNo: this.raceNumber,
        runnerNo: runner.runnerNo,
        runnerName: runner.runnerName,
        odds: runner.odds
      };
    });
  }

  getSummary(): string {
    return `Trifecta bet: ${this.selections.slice(0, 3).join(', ')} in Race ${this.raceNumber}`;
  }
}

/**
 * Pick 4 bet: select one winner from each of four consecutive races.
 * raceNumber is the starting race; legs cover raceNumber through raceNumber+3.
 * Only races that declare PICK_4 in their supportedMarkets list are valid starting races.
 */
export class Pick4Bet extends Bet {
  constructor(raceNumber: number, selections: number[], stake: number, clientId?: string) {
    super('PICK_4', raceNumber, selections, stake, clientId);
  }

  getRequiredInputCount(): number { return 4; }

  getSelectionLabels(startRaceNo?: number): string[] {
    const base = startRaceNo ?? this.raceNumber;
    return [
      `Race ${base} Runner`,
      `Race ${base + 1} Runner`,
      `Race ${base + 2} Runner`,
      `Race ${base + 3} Runner`
    ];
  }

  /** Returns all four race numbers in the consecutive leg sequence. */
  getTargetRaceNumbers(): number[] {
    return [this.raceNumber, this.raceNumber + 1, this.raceNumber + 2, this.raceNumber + 3];
  }

  validate(meeting: Meeting): ValidationResult {
    const startRace = meeting.findRace(this.raceNumber);
    if (!startRace) {
      return { valid: false, error: `Race ${this.raceNumber} not found` };
    }
    if (!startRace.supportsMarket(this.marketType)) {
      return { valid: false, error: `${formatMarketLabel(this.marketType)} is not supported from Race ${this.raceNumber}` };
    }

    // Validate each leg individually — a missing race means the consecutive chain is broken
    for (let i = 0; i < 4; i++) {
      const targetRaceNo = this.raceNumber + i;
      const race = meeting.findRace(targetRaceNo);
      if (!race) {
        return { valid: false, error: `Race ${targetRaceNo} not found — Pick 4 requires 4 consecutive races` };
      }
      const runnerNo = this.selections[i];
      if (!isValidRunnerNo(runnerNo)) {
        return { valid: false, error: `Please enter a valid runner number for Race ${targetRaceNo}` };
      }
      if (!race.findRunner(runnerNo)) {
        return { valid: false, error: `Runner ${runnerNo} does not exist in Race ${targetRaceNo}` };
      }
    }
    return { valid: true };
  }

  toTicketSelections(meeting: Meeting): TicketSelection[] {
    return this.selections.slice(0, 4).map((runnerNo, i) => {
      const race = meeting.findRace(this.raceNumber + i)!;
      const runner = race.findRunner(runnerNo)!;
      return {
        raceNo: race.raceNo,
        runnerNo: runner.runnerNo,
        runnerName: runner.runnerName,
        odds: runner.odds
      };
    });
  }

  getSummary(): string {
    return `Pick 4 bet from Race ${this.raceNumber}: runners ${this.selections.slice(0, 4).join(', ')}`;
  }
}

/**
 * Factory that creates the correct Bet subclass for a given market.
 * Prefer this over calling constructors directly so switch exhaustiveness
 * is enforced at compile time.
 */
export function createBet(
  market: MarketType,
  raceNumber: number,
  selections: number[] = [],
  stake = 0,
  clientId?: string
): Bet {
  switch (market) {
    case 'WIN':
      return new WinBet(raceNumber, selections, stake, clientId);
    case 'TRIFECTA':
      return new TrifectaBet(raceNumber, selections, stake, clientId);
    case 'PICK_4':
      return new Pick4Bet(raceNumber, selections, stake, clientId);
  }
}
