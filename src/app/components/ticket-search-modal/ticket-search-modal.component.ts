import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  ViewChild
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { combineLatest } from 'rxjs';
import { debounceTime, distinctUntilChanged, startWith, switchMap } from 'rxjs/operators';
import { ModalFocusTrapDirective } from '../../directives/modal-focus-trap.directive';
import { formatMarketLabel } from '../../models/market-type.model';
import { Ticket } from '../../models/ticket.model';
import { TicketService } from '../../services/ticket.service';

/**
 * Full-text ticket search modal (opened with F6).
 *
 * Search is debounced at 120 ms to avoid excessive filtering on rapid keystrokes.
 * Results are combined with the live tickets$ stream so that a ticket placed while
 * the modal is open appears in the list immediately.
 *
 * Keyboard navigation: Up/Down arrows move the highlighted row; Enter selects it.
 */
@Component({
  selector: 'app-ticket-search-modal',
  standalone: true,
  imports: [DecimalPipe, FormsModule, ModalFocusTrapDirective],
  templateUrl: './ticket-search-modal.component.html',
  styleUrl: './ticket-search-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TicketSearchModalComponent implements AfterViewInit {
  private readonly ticketService = inject(TicketService);

  /** Emitted when the user dismisses the modal without selecting a ticket. */
  readonly close = output<void>();

  /** Emitted when the user selects a ticket row; the parent opens the detail modal. */
  readonly selectTicket = output<Ticket>();

  @ViewChild('searchInput') searchInput!: ElementRef<HTMLInputElement>;

  readonly searchQuery = signal('');

  /** Zero-based index of the currently keyboard-highlighted result row. */
  readonly activeIndex = signal(0);

  /** Exposed to the template for consistent market label formatting. */
  readonly formatMarket = formatMarketLabel;

  /**
   * Live-filtered result list.
   * Re-runs whenever the ticket list changes OR the debounced query changes.
   * startWith('') ensures an initial emission so results appear before the user types.
   */
  readonly results = toSignal(
    combineLatest([
      this.ticketService.tickets$,
      toObservable(this.searchQuery).pipe(
        debounceTime(120),
        distinctUntilChanged(),
        startWith('')
      )
    ]).pipe(
      switchMap(([, query]) => this.ticketService.searchTickets(query))
    ),
    { initialValue: [] as Ticket[] }
  );

  ngAfterViewInit(): void {
    // Defer focus to avoid an ExpressionChangedAfterItHasBeenChecked error in OnPush mode
    setTimeout(() => this.searchInput?.nativeElement.focus(), 0);
  }

  onSearchInput(value: string): void {
    this.searchQuery.set(value);
    this.activeIndex.set(0);
  }

  /** Handles Up/Down arrow navigation and Enter selection within the results list. */
  onSearchKeyDown(event: KeyboardEvent): void {
    const items = this.results();
    if (items.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex.update(i => (i + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex.update(i => (i - 1 + items.length) % items.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = items[this.activeIndex()] ?? items[0];
      if (selected) this.onSelect(selected);
    }
  }

  onSelect(ticket: Ticket): void {
    this.selectTicket.emit(ticket);
  }
}
