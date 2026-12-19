import { MarketType } from './market-type.model';

/** A runner selection snapshot stored on the ticket at the time it is issued. */
export interface TicketSelection {
  raceNo: number;
  runnerNo: number;
  runnerName: string;
  /** Odds captured at booking time for all market types; used to compute the estimated return. */
  odds?: number;
}

/** An immutable record of a placed bet produced after payment has been confirmed. */
export class Ticket {
  constructor(
    /** Sequential ticket number assigned by TicketService, starting at 1001. */
    public ticketNo: number,
    public market: MarketType,
    /** For PICK_4, the number of the first race in the four-leg sequence. */
    public raceNo: number,
    /** Ordered runner selections — one per race for WIN/TRIFECTA, four for PICK_4. */
    public selections: TicketSelection[],
    public stake: number,
    public timestamp: Date,
    /** Present when the bet was charged to a registered client account; absent for cash bets. */
    public clientId?: string
  ) {}
}
