import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MarketType } from '../../models/market-type.model';
import { Meeting } from '../../models/meeting.model';

/**
 * Left-panel race board showing all races and their runners for the current meeting.
 *
 * Visual state rules (applied via CSS classes on each race card):
 *   • No market selected     → all cards in default state; no races are selectable.
 *   • PICK_4 selected, no batch chosen → all cards dimmed; user must select a starting
 *                              race from the top-bar buttons before interacting with the board.
 *   • PICK_4 selected, batch chosen    → only the four consecutive batch races are active;
 *                              every other race is dimmed.
 *   • WIN / TRIFECTA selected → races that do not support the market are dimmed;
 *                              highlighted races (selected or in a multi-race batch) stand out.
 *
 * Runner clicks are blocked on dimmed cards via pointer-events:none in the SCSS.
 *
 * Performance: isHighlighted/isRaceDimmed/isRaceEnabled are computed() signals so their
 * results are memoized and only recalculate when their signal dependencies change.
 */
@Component({
  selector: 'app-race-board',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './race-board.component.html',
  styleUrl: './race-board.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaceBoardComponent {
  readonly meeting = input.required<Meeting>();
  readonly selectedMarket = input<MarketType | null>(null);
  readonly selectedRaceNo = input<number | null>(null);

  /** Race numbers that should be visually highlighted (the active legs of the current bet). */
  readonly highlightedRaceNos = input<number[]>([]);

  /** Emitted when the user clicks a race card header to change the active race. */
  readonly raceSelected = output<number>();

  /** Emitted when the user clicks a runner row; parent decides how to apply the selection. */
  readonly runnerSelected = output<{ raceNo: number; runnerNo: number }>();

  /** Memoized set of highlighted race numbers including the currently selected race. */
  readonly highlightedSet = computed(() => {
    const raceNo = this.selectedRaceNo();
    const set = new Set(this.highlightedRaceNos());
    if (raceNo !== null) set.add(raceNo);
    return set;
  });

  /** Memoized set of dimmed (non-interactive) race numbers for the current market state. */
  readonly dimmedSet = computed(() => {
    const market = this.selectedMarket();
    if (market === null) return new Set<number>();
    const highlighted = this.highlightedSet();
    if (market === 'PICK_4') {
      // Before a starting race is chosen all cards dim; after, only non-leg races dim.
      if (this.selectedRaceNo() === null) return new Set(this.meeting().races.map(r => r.raceNo));
      return new Set(this.meeting().races.filter(r => !highlighted.has(r.raceNo)).map(r => r.raceNo));
    }
    return new Set(
      this.meeting().races.filter(r => !r.supportsMarket(market) && !highlighted.has(r.raceNo)).map(r => r.raceNo)
    );
  });

  /** Memoized set of races that support the active market (drives cursor and hover styles). */
  readonly selectableSet = computed(() => {
    const market = this.selectedMarket();
    if (market === null) return new Set<number>();
    return new Set(this.meeting().races.filter(r => r.supportsMarket(market)).map(r => r.raceNo));
  });

  onRaceClick(raceNo: number): void {
    if (this.selectableSet().has(raceNo)) {
      this.raceSelected.emit(raceNo);
    }
  }

  onRunnerClick(event: Event, raceNo: number, runnerNo: number): void {
    event.stopPropagation();
    this.runnerSelected.emit({ raceNo, runnerNo });
  }
}
