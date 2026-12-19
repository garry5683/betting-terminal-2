import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { delay, map } from 'rxjs/operators';
import { Client, ClientSession } from '../models/client.model';
import { roundCurrency } from '../models/market-type.model';

/**
 * Manages client authentication and the active session.
 *
 * Client records (including PINs) are confined to this service.
 * All public APIs expose only ClientSession — a PIN-free snapshot —
 * so credentials never reach components or other services.
 */
/** Maximum consecutive failed login attempts before the account is locked. */
const MAX_LOGIN_ATTEMPTS = 5;
/** Lockout duration in milliseconds (30 seconds). */
const LOCKOUT_DURATION_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class ClientService {
  /** In-memory client store (would be replaced by a backend call in production). */
  private clients: Client[] = [
    new Client('C101', '1234', 'Aarav Nair', 500),
    new Client('C102', '5678', 'Maya Menon', 120),
    new Client('C103', '9999', 'Rohan Sharma', 1000),
  ];

  private activeClientSubject = new BehaviorSubject<ClientSession | null>(null);

  /** Tracks failed login attempts per normalised client ID for rate limiting. */
  private loginAttempts = new Map<string, { count: number; lockedUntil: number }>();

  /** Emits the active client session whenever a login or logout occurs. */
  activeClient$: Observable<ClientSession | null> = this.activeClientSubject.asObservable();

  /** Synchronous snapshot of the active session; null when no client is logged in. */
  get activeClient(): ClientSession | null {
    return this.activeClientSubject.getValue();
  }

  /**
   * Attempts to authenticate using the supplied credentials.
   * Both client ID and PIN comparisons are case-/whitespace-normalised.
   * A 150 ms artificial delay simulates a real authentication round-trip.
   * Emits the new ClientSession on success; errors with a generic message on failure
   * to avoid leaking whether the ID or PIN was wrong.
   */
  login(clientId: string, pin: string): Observable<ClientSession> {
    const normalizedId = clientId.trim().toUpperCase();

    // Rate limiting: reject immediately when the client ID is locked out
    const attempt = this.loginAttempts.get(normalizedId);
    if (attempt && attempt.lockedUntil > Date.now()) {
      const secsLeft = Math.ceil((attempt.lockedUntil - Date.now()) / 1000);
      return throwError(() => new Error(`Too many failed attempts. Try again in ${secsLeft}s.`));
    }

    const normalizedPin = pin.trim();
    const client = this.clients.find(
      c => c.clientId.toUpperCase() === normalizedId && c.pin === normalizedPin
    );
    if (!client) {
      const current = this.loginAttempts.get(normalizedId) ?? { count: 0, lockedUntil: 0 };
      const newCount = current.count + 1;
      const lockedUntil = newCount >= MAX_LOGIN_ATTEMPTS ? Date.now() + LOCKOUT_DURATION_MS : 0;
      this.loginAttempts.set(normalizedId, { count: newCount, lockedUntil });
      const remaining = MAX_LOGIN_ATTEMPTS - newCount;
      const suffix = lockedUntil
        ? ` Account locked for 30s.`
        : remaining > 0 ? ` (${remaining} attempt${remaining === 1 ? '' : 's'} left)` : '';
      return throwError(() => new Error(`Invalid Client ID or PIN${suffix}`));
    }

    // Success — clear the failed attempt counter
    this.loginAttempts.delete(normalizedId);

    // Capture the ID before the async delay to guard against external mutation
    const foundId = client.clientId;
    return of(foundId).pipe(
      delay(150),
      map(id => {
        const found = this.clients.find(cl => cl.clientId === id)!.toSession();
        this.activeClientSubject.next(found);
        return found;
      })
    );
  }

  /** Clears the active session. The terminal will revert to anonymous (cash-only) mode. */
  logout(): void {
    this.activeClientSubject.next(null);
  }

  /**
   * Deducts the given amount from the specified client's balance and returns the new total.
   * Pushes an updated ClientSession to activeClient$ if this client is currently logged in,
   * so the UI balance reflects the deduction immediately.
   * Throws if the client is not found, the amount is invalid, or the balance is insufficient.
   */
  deductBalance(clientId: string, amount: number): number {
    const normalizedId = clientId.trim().toUpperCase();
    const client = this.clients.find(c => c.clientId.toUpperCase() === normalizedId);
    if (!client) throw new Error(`Client ${clientId} not found`);

    const roundedAmount = roundCurrency(amount);
    if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) {
      throw new Error('Deduction amount must be greater than 0');
    }
    if (client.balance < roundedAmount) throw new Error('Insufficient client balance');

    client.balance = roundCurrency(client.balance - roundedAmount);

    // Keep the active session in sync so the balance shown in the header updates immediately
    if (this.activeClientSubject.getValue()?.clientId === client.clientId) {
      this.activeClientSubject.next(client.toSession());
    }
    return client.balance;
  }
}
