import { inject, Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { Bet } from '../models/bet.model';
import { formatMarketLabel, roundCurrency } from '../models/market-type.model';
import { Meeting } from '../models/meeting.model';
import { Ticket } from '../models/ticket.model';
import { ClientService } from './client.service';
import { LedgerService } from './ledger.service';
import { TerminalService } from './terminal.service';

/**
 * Orchestrates bet placement: validates the wager, processes payment,
 * records ledger entries, and issues the ticket.
 *
 * Payment rules:
 *   • Anonymous bets (no clientId) — stake is taken as physical cash; terminal balance increases.
 *   • Client bets (clientId set) — stake is deducted from the client's account; terminal
 *     balance still increases because the terminal holds the funds on behalf of the client.
 *
 * Atomicity guarantee: the ticket number is reserved but NOT consumed until payment
 * succeeds.  If payment throws, no ticket is issued and no ledger entry is written.
 */
@Injectable({ providedIn: 'root' })
export class TicketService {
  private readonly terminalService = inject(TerminalService);
  private readonly clientService = inject(ClientService);
  private readonly ledgerService = inject(LedgerService);

  private ticketsSubject = new BehaviorSubject<Ticket[]>([]);

  /** Emits the full ticket list (newest first) whenever a new ticket is placed. */
  tickets$: Observable<Ticket[]> = this.ticketsSubject.asObservable();

  /** Starting ticket number; increments only after a successful placement. */
  private nextTicketNo = 1001;

  /**
   * Places a bet against the given meeting.
   * Returns an Observable that emits the issued Ticket on success,
   * or errors with a user-facing message on any validation or payment failure.
   */
  placeBet(bet: Bet, meeting: Meeting): Observable<Ticket> {
    const validation = bet.validate(meeting);
    if (!validation.valid) {
      return throwError(() => new Error(validation.error));
    }

    const stake = roundCurrency(bet.stake);
    if (!Number.isFinite(stake) || stake <= 0) {
      return throwError(() => new Error('Stake must be greater than 0'));
    }

    // A client bet is only accepted when that exact client is currently logged in.
    // This prevents one cashier session from charging a different client's account.
    const payingClient = bet.clientId ? this.clientService.activeClient : null;
    if (bet.clientId) {
      const sameClient =
        payingClient !== null &&
        payingClient.clientId.toUpperCase() === bet.clientId.trim().toUpperCase();
      if (!sameClient) {
        return throwError(() => new Error(`Client ${bet.clientId} is not logged in`));
      }
      if (payingClient.balance < stake) {
        return throwError(() => new Error(
          `Insufficient balance. Available: $${payingClient.balance.toFixed(2)}`
        ));
      }
    }

    const selections = bet.toTicketSelections(meeting);
    const marketLabel = formatMarketLabel(bet.marketType);

    // Reserve the number before payment so the description can reference it,
    // but only increment nextTicketNo after payment succeeds.
    const ticketNo = this.nextTicketNo;
    const description = `${marketLabel} bet, Ticket ${ticketNo}`;

    // Move the money first.  If payment throws, nothing is issued or recorded.
    try {
      if (payingClient) {
        // Deduct from the client's account and record the client-side debit
        const newClientBalance = this.clientService.deductBalance(payingClient.clientId, stake);
        this.ledgerService.recordClientTransaction(
          payingClient.clientId,
          description,
          stake,
          newClientBalance
        );
        // Terminal also receives the funds — record with client ID tagged in the description
        const newTerminalBalance = this.terminalService.addCash(stake);
        this.ledgerService.recordTerminalTransaction(
          `${description} [${payingClient.clientId}]`,
          stake,
          newTerminalBalance
        );
      } else {
        // Anonymous cash bet: only the terminal ledger is updated
        const newBalance = this.terminalService.addCash(stake);
        this.ledgerService.recordTerminalTransaction(description, stake, newBalance);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment failed';
      return throwError(() => new Error(message));
    }

    // Payment succeeded — consume the reserved ticket number and emit the ticket
    this.nextTicketNo++;
    const ticket = new Ticket(
      ticketNo,
      bet.marketType,
      bet.raceNumber,
      selections,
      stake,
      new Date(),
      payingClient?.clientId
    );
    this.ticketsSubject.next([ticket, ...this.ticketsSubject.getValue()]);

    return of(ticket);
  }

  /**
   * Filters the ticket list by a free-text query.
   * Matches against ticket number, market name (raw and formatted), and runner names.
   * Returns all tickets when the query is empty.
   */
  searchTickets(query: string): Observable<Ticket[]> {
    const tickets = this.ticketsSubject.getValue();
    const q = query.trim().toLowerCase();
    if (!q) return of([...tickets]);

    // Normalise underscores so "pick_4" matches "pick 4" and vice versa
    const normalizedQuery = q.replace(/_/g, ' ');
    const results = tickets.filter(t => {
      const marketDisplay = formatMarketLabel(t.market).toLowerCase();
      return (
        String(t.ticketNo).includes(q) ||
        t.market.toLowerCase().includes(q) ||
        marketDisplay.includes(normalizedQuery) ||
        t.selections.some(s => s.runnerName.toLowerCase().includes(q))
      );
    });
    return of(results);
  }
}
