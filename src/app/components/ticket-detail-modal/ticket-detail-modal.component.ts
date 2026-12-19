import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ModalFocusTrapDirective } from '../../directives/modal-focus-trap.directive';
import { formatMarketLabel, roundCurrency } from '../../models/market-type.model';
import { Ticket } from '../../models/ticket.model';

/**
 * Modal overlay displaying the full details of a single issued ticket.
 * Computes the potential return by multiplying all selection odds together
 * and multiplying by the stake — the same formula used in the bet slip.
 */
@Component({
  selector: 'app-ticket-detail-modal',
  standalone: true,
  imports: [DatePipe, DecimalPipe, ModalFocusTrapDirective],
  templateUrl: './ticket-detail-modal.component.html',
  styleUrl: './ticket-detail-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TicketDetailModalComponent {
  readonly ticket = input.required<Ticket>();

  /** Emitted when the user closes the modal (backdrop click, button, or Escape key). */
  readonly close = output<void>();

  /** Exposed to the template for consistent market label formatting. */
  readonly formatMarket = formatMarketLabel;

  /**
   * Potential return for all market types: stake × sum of every selection's odds.
   * WIN = 1 selection, TRIFECTA = 3, PICK_4 = 4 — the same formula applies to all.
   * Returns null only when at least one selection is missing its odds value.
   */
  readonly potentialReturn = computed(() => {
    const t = this.ticket();
    // Guard: every selection must carry odds before we can calculate a return
    if (t.selections.some(s => s.odds === undefined)) return null;
    const oddsTotal = t.selections.reduce((acc, s) => acc + (s.odds!), 0);
    return roundCurrency(t.stake * oddsTotal);
  });

  /** Triggers the browser print dialog with the receipt layout defined in styles.scss @media print. */
  printTicket(): void {
    window.print();
  }
}
