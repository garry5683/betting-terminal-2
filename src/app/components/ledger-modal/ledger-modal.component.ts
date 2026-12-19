import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs/operators';
import { ModalFocusTrapDirective } from '../../directives/modal-focus-trap.directive';
import { LedgerEntry } from '../../models/ledger-entry.model';
import { LedgerService } from '../../services/ledger.service';

/**
 * Ledger modal opened with F8.
 *
 * Automatically shows the correct ledger based on the clientId input:
 *   • clientId set  → Client Ledger for that client (shows debits from their account).
 *   • clientId null → Terminal Ledger (shows all cash credits received).
 *
 * Uses switchMap on a signal-derived Observable so the displayed ledger
 * switches instantly if a client logs in or out while the modal is open.
 */
@Component({
  selector: 'app-ledger-modal',
  standalone: true,
  imports: [DatePipe, DecimalPipe, ModalFocusTrapDirective],
  templateUrl: './ledger-modal.component.html',
  styleUrl: './ledger-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LedgerModalComponent {
  private readonly ledgerService = inject(LedgerService);

  /** ID of the currently logged-in client, or null to display the terminal ledger. */
  readonly clientId = input<string | null>(null);

  /** Emitted when the user closes the modal. */
  readonly close = output<void>();

  /** Live-updating ledger entries derived from the appropriate BehaviorSubject. */
  readonly entries = toSignal(
    toObservable(this.clientId).pipe(
      switchMap(id => this.ledgerService.getLedger(id))
    ),
    { initialValue: [] as LedgerEntry[] }
  );

  /** Header title that reflects whether the client or terminal ledger is active. */
  readonly title = computed(() =>
    this.clientId() ? `Client Ledger — ${this.clientId()}` : 'Terminal Ledger'
  );
}
