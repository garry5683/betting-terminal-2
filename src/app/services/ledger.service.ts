import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { LedgerEntry } from '../models/ledger-entry.model';

/**
 * Maintains an in-memory financial ledger with two distinct scopes:
 *   • Terminal ledger — a single shared log of all cash received.
 *   • Client ledgers  — one per client ID, recording account debits.
 *
 * Both scopes are exposed as BehaviorSubject-backed Observables so that
 * modal components always receive the latest entries on subscription.
 * Entries are prepended so the most recent transaction appears first.
 */
@Injectable({ providedIn: 'root' })
export class LedgerService {
  private terminalLedgerSubject = new BehaviorSubject<LedgerEntry[]>([]);

  /** Observable stream of all terminal-level transactions. */
  terminalLedger$: Observable<LedgerEntry[]> = this.terminalLedgerSubject.asObservable();

  /** Per-client ledger subjects, keyed by uppercase client ID. */
  private clientLedgers = new Map<string, BehaviorSubject<LedgerEntry[]>>();

  /** Auto-incrementing counter shared across terminal and client entries. */
  private nextId = 1;

  /**
   * Records a cash credit to the terminal ledger (anonymous bet or client bet
   * contribution).  Creates a CREDIT entry with the resulting terminal balance.
   */
  recordTerminalTransaction(description: string, amount: number, resultingBalance: number): void {
    const entry = new LedgerEntry(
      `T${this.nextId++}`,
      new Date(),
      description,
      amount,
      resultingBalance,
      'CREDIT'
    );
    const current = this.terminalLedgerSubject.getValue();
    this.terminalLedgerSubject.next([entry, ...current]);
  }

  /**
   * Records a debit against a registered client's account.
   * Creates the per-client BehaviorSubject on first use so callers
   * never need to pre-register clients.
   */
  recordClientTransaction(clientId: string, description: string, amount: number, resultingBalance: number): void {
    if (!this.clientLedgers.has(clientId)) {
      this.clientLedgers.set(clientId, new BehaviorSubject<LedgerEntry[]>([]));
    }
    const subject = this.clientLedgers.get(clientId)!;
    const entry = new LedgerEntry(
      `C${this.nextId++}`,
      new Date(),
      description,
      amount,
      resultingBalance,
      'DEBIT'
    );
    subject.next([entry, ...subject.getValue()]);
  }

  /**
   * Returns the appropriate ledger as an Observable:
   *   • Pass a client ID to get that client's debit history.
   *   • Pass null to get the terminal's credit history.
   *
   * A new empty subject is created for a client ID that has no transactions yet,
   * so the returned Observable always emits (initially an empty array).
   */
  getLedger(clientId: string | null): Observable<LedgerEntry[]> {
    if (clientId) {
      if (!this.clientLedgers.has(clientId)) {
        this.clientLedgers.set(clientId, new BehaviorSubject<LedgerEntry[]>([]));
      }
      return this.clientLedgers.get(clientId)!.asObservable();
    }
    return this.terminalLedger$;
  }
}
