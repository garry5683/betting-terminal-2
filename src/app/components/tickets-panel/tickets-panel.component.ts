import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { formatMarketLabel } from '../../models/market-type.model';
import { Ticket } from '../../models/ticket.model';

/**
 * Scrollable sidebar showing all tickets issued in the current session,
 * newest first.  Each row is clickable to open the detail modal.
 * Also exposes a search trigger for the F6 ticket-search modal.
 */
@Component({
  selector: 'app-tickets-panel',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './tickets-panel.component.html',
  styleUrl: './tickets-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TicketsPanelComponent {
  /** Ordered list of tickets to display (parent passes newest-first). */
  readonly tickets = input<Ticket[]>([]);

  /** Emitted when the user clicks a ticket row to view its full details. */
  readonly ticketSelected = output<Ticket>();

  /** Emitted when the user clicks the search button to open the search modal. */
  readonly searchRequested = output<void>();

  /** Exposed to the template so it can format market labels without a pipe. */
  readonly formatMarket = formatMarketLabel;
}
