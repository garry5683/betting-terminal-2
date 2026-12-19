import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  QueryList,
  signal,
  ViewChild,
  ViewChildren
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';

import { formatMarketLabel, MarketType, roundCurrency } from './models/market-type.model';
import { Ticket } from './models/ticket.model';
import { Bet, createBet } from './models/bet.model';

import { MeetingService } from './services/meeting.service';
import { ClientService } from './services/client.service';
import { TerminalService } from './services/terminal.service';
import { TicketService } from './services/ticket.service';

import { APP_CONFIG } from './config/app.config.token';
import { RaceBoardComponent } from './components/race-board/race-board.component';
import { StatusBarComponent, StatusMessage } from './components/status-bar/status-bar.component';
import { TicketsPanelComponent } from './components/tickets-panel/tickets-panel.component';
import { TicketDetailModalComponent } from './components/ticket-detail-modal/ticket-detail-modal.component';
import { TicketSearchModalComponent } from './components/ticket-search-modal/ticket-search-modal.component';
import { LedgerModalComponent } from './components/ledger-modal/ledger-modal.component';
import { HelpModalComponent } from './components/help-modal/help-modal.component';

/**
 * Root cashier terminal component.
 *
 * Owns all UI state for the single-screen terminal:
 *   • Client authentication (login / logout)
 *   • Market and race selection
 *   • Bet-slip runner and stake entry
 *   • Bet placement and status feedback
 *   • Modal coordination (ticket detail, search, ledger)
 *
 * Uses OnPush change detection; all reactive state is exposed as Angular Signals
 * derived from service Observables via toSignal(), ensuring updates propagate
 * without Zone.js.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    RaceBoardComponent,
    StatusBarComponent,
    TicketsPanelComponent,
    TicketDetailModalComponent,
    TicketSearchModalComponent,
    LedgerModalComponent,
    HelpModalComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class App {
  private readonly meetingService = inject(MeetingService);
  private readonly clientService = inject(ClientService);
  private readonly terminalService = inject(TerminalService);
  private readonly ticketService = inject(TicketService);
  private readonly destroyRef = inject(DestroyRef);
  /** Terminal configuration (ID, name, opening balance, toast duration). Exposed to the template for the header metadata row. */
  readonly config = inject(APP_CONFIG);

  /* ─── Service state bridged to Signals for OnPush-safe template binding ─── */
  readonly meeting = toSignal(this.meetingService.getMeeting(), { initialValue: null });
  readonly terminalBalance = toSignal(this.terminalService.terminalBalance$, { initialValue: this.config.openingBalance });
  readonly activeClient = toSignal(this.clientService.activeClient$, { initialValue: null });
  readonly tickets = toSignal(this.ticketService.tickets$, { initialValue: [] as Ticket[] });

  /* ─── Client login form state ─── */
  readonly clientIdInput = signal('');
  readonly pinInput = signal('');
  readonly loginError = signal('');
  readonly loginLoading = signal(false);

  /* ─── Market and race selection ─── */
  readonly selectedMarket = signal<MarketType | null>(null);
  readonly selectedRaceNo = signal<number | null>(null);

  /* ─── Bet-slip runner and stake state ─── */
  readonly runnerInputs = signal<string[]>([]);
  readonly stakeInput = signal('');
  readonly inputErrors = signal<string[]>([]);
  readonly stakeError = signal('');

  /** Tracks which runner input field the user last focused, used for board-click routing. */
  private focusedRunnerIndex = 0;

  /* ─── Derived bet metadata (computed from selection signals via OOP bet hierarchy) ─── */

  /**
   * A throw-away Bet instance created solely to query metadata from the OOP bet hierarchy
   * (label count, field labels, target race numbers).  Stake and clientId are left at their
   * zero/undefined defaults because this object is never validated or submitted — it exists
   * only to drive the template rendering before the cashier fills in the real values.
   */
  readonly activeBetTemplate = computed<Bet | null>(() => {
    const market = this.selectedMarket();
    const raceNo = this.selectedRaceNo();
    if (!market || raceNo === null) return null;
    return createBet(market, raceNo);
  });

  readonly selectionLabels = computed(() => this.activeBetTemplate()?.getSelectionLabels() ?? []);

  /** Race numbers that the board should highlight for the current bet (e.g. four legs of PICK_4). */
  readonly highlightedRaceNos = computed(() => this.activeBetTemplate()?.getTargetRaceNumbers() ?? []);

  readonly selectedMarketLabel = computed(() => {
    const market = this.selectedMarket();
    return market ? formatMarketLabel(market) : '';
  });

  /** Set of race numbers that support the currently selected market — O(1) template lookups. */
  readonly enabledRaceNos = computed<Set<number>>(() => {
    const market = this.selectedMarket();
    const meeting = this.meeting();
    if (!market || !meeting) return new Set();
    return new Set(meeting.races.filter(r => r.supportsMarket(market)).map(r => r.raceNo));
  });

  /**
   * Live potential return shown while the cashier fills in the bet slip.
   * Computed reactively so the value updates on every keystroke.
   * Requires all runner slots to hold valid numbers AND a valid stake before it shows.
   *
   * Calculation:
   *   WIN      — stake × runner.odds
   *   TRIFECTA — stake × (odds1 + odds2 + odds3)
   *   PICK_4   — stake × (odds1 + odds2 + odds3 + odds4)
   */
  readonly potentialReturn = computed<number | null>(() => {
    const market = this.selectedMarket();
    if (market === null) return null;
    const raceNo = this.selectedRaceNo();
    if (raceNo === null) return null;
    const meeting = this.meeting();
    if (!meeting) return null;
    const stake = this.parseStakeInput(this.stakeInput());
    if (stake === null) return null;

    const inputs = this.runnerInputs();
    const slotCount = market === 'WIN' ? 1 : market === 'TRIFECTA' ? 3 : 4;

    // All slots must be filled with valid runner numbers before showing a return
    let oddsTotal = 0;
    for (let i = 0; i < slotCount; i++) {
      const runnerNo = this.parseRunnerInput(inputs[i] ?? '');
      if (runnerNo === null) return null;
      // PICK_4 spans consecutive races (raceNo, raceNo+1, raceNo+2, raceNo+3);
      // WIN and TRIFECTA always use the single selected race
      const targetRaceNo = market === 'PICK_4' ? raceNo + i : raceNo;
      const runner = meeting.findRace(targetRaceNo)?.findRunner(runnerNo);
      if (!runner) return null;
      oddsTotal += runner.odds;
    }

    return roundCurrency(stake * oddsTotal);
  });

  /* ─── Live clock displayed in the terminal header ─── */
  readonly currentTime = signal(new Date());
  private clockInterval: ReturnType<typeof setInterval> | null = null;

  /* ─── Modal visibility and focus-restoration state ─── */
  readonly showTicketDetail = signal<Ticket | null>(null);
  readonly showSearchModal = signal(false);
  readonly showLedgerModal = signal(false);
  readonly showHelpModal = signal(false);

  /** Element that was focused when a modal was opened; restored on close. */
  private lastFocusedElement: HTMLElement | null = null;

  /* ─── Status bar ─── */
  readonly statusMessage = signal<StatusMessage | null>(null);
  private statusTimer: ReturnType<typeof setTimeout> | null = null;

  /* ─── Template element references for programmatic focus management ─── */
  @ViewChild('clientIdRef') clientIdRef!: ElementRef<HTMLInputElement>;
  @ViewChild('pinRef') pinRef!: ElementRef<HTMLInputElement>;
  @ViewChild('stakeRef') stakeRef!: ElementRef<HTMLInputElement>;
  @ViewChildren('runnerRef') runnerRefs!: QueryList<ElementRef<HTMLInputElement>>;

  constructor() {
    this.clockInterval = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => {
      if (this.statusTimer) clearTimeout(this.statusTimer);
      if (this.clockInterval) clearInterval(this.clockInterval);
    });
  }

  /* ═══════════════════════════════════════════
     GLOBAL KEYBOARD SHORTCUTS
  ═══════════════════════════════════════════ */

  /**
   * Handles terminal-wide keyboard shortcuts.
   * Shortcuts that target an input field are suppressed when focus is already
   * in a text input to avoid interfering with normal typing.
   * All shortcuts are disabled while a modal is open.
   */
  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const tag = (event.target as HTMLElement | null)?.tagName?.toLowerCase() ?? '';
    const inInput = tag === 'input' || tag === 'textarea';
    const modalOpen = this.isAnyModalOpen();

    switch (event.key) {
      case 'F1':
        event.preventDefault();
        if (!modalOpen) { this.captureFocus(); this.showHelpModal.set(true); }
        break;

      case 'F2':
        event.preventDefault();
        if (!modalOpen && !this.activeClient()) {
          this.loginError.set('');
          setTimeout(() => this.clientIdRef?.nativeElement.focus(), 0);
        }
        break;

      case 'F4':
        event.preventDefault();
        if (!modalOpen) this.selectMarket('PICK_4');
        break;

      case 'F6':
        event.preventDefault();
        if (!modalOpen) this.openSearchModal();
        break;

      case 'F8':
        event.preventDefault();
        if (!modalOpen) this.openLedgerModal();
        break;

      case 'Escape':
        if (modalOpen) {
          event.preventDefault();
          this.closeAllModals();
        }
        break;

      case 'w':
      case 'W':
        if (!inInput && !modalOpen) this.selectMarket('WIN');
        break;

      case 't':
      case 'T':
        if (!inInput && !modalOpen) this.selectMarket('TRIFECTA');
        break;

      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
        if (!inInput && !modalOpen) this.selectRaceByKey(Number(event.key));
        break;
    }
  }

  /** Returns true when any overlay modal is currently visible — used to suppress global shortcuts. */
  private isAnyModalOpen(): boolean {
    return this.showTicketDetail() !== null || this.showSearchModal() || this.showLedgerModal() || this.showHelpModal();
  }

  /* ═══════════════════════════════════════════
     CLIENT LOGIN
  ═══════════════════════════════════════════ */

  /** Clears both login fields and any displayed error. */
  clearLogin(): void {
    this.clientIdInput.set('');
    this.pinInput.set('');
    this.loginError.set('');
  }

  /** Enter pressed in the Client ID field: advance to PIN if the field is not empty. */
  onClientIdEnter(): void {
    if (this.clientIdInput().trim()) {
      setTimeout(() => this.pinRef?.nativeElement.focus(), 0);
    } else {
      this.loginError.set('Please enter a Client ID');
      this.showStatus({ text: 'Please enter a Client ID', type: 'error' });
    }
  }

  /** Enter pressed in the PIN field: submit the login form immediately. */
  onPinEnter(): void {
    this.doLogin();
  }

  /** Submits the login form; delegates credential verification to ClientService. */
  doLogin(): void {
    const clientId = this.clientIdInput().trim();
    const pin = this.pinInput().trim();

    if (!clientId || !pin) {
      const msg = !clientId ? 'Please enter a Client ID' : 'Please enter your PIN';
      this.loginError.set(msg);
      this.showStatus({ text: msg, type: 'error' });
      return;
    }

    this.loginLoading.set(true);
    this.loginError.set('');
    this.clientService.login(clientId, pin)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (client) => {
          this.loginLoading.set(false);
          this.stakeError.set('');
          this.showStatus({
            text: `Welcome, ${client.clientName}! Balance: $${client.balance.toFixed(2)}`,
            type: 'success'
          });
        },
        error: (err: Error) => {
          this.loginLoading.set(false);
          this.loginError.set(err.message);
          this.showStatus({ text: err.message, type: 'error' });
          setTimeout(() => this.clientIdRef?.nativeElement.focus(), 0);
        }
      });
  }

  /** Logs out the current client and resets all right-panel selections. */
  logout(): void {
    const name = this.activeClient()?.clientName;
    this.clientService.logout();
    this.clientIdInput.set('');
    this.pinInput.set('');
    this.loginError.set('');
    this.selectedMarket.set(null);
    this.selectedRaceNo.set(null);
    this.clearSelections(null, null);
    this.showStatus({ text: `${name} logged out`, type: 'info' });
  }

  /* ═══════════════════════════════════════════
     MARKET & RACE SELECTION
  ═══════════════════════════════════════════ */

  /** Switches the active market and clears any existing race/runner selections. */
  selectMarket(market: MarketType): void {
    if (this.selectedMarket() === market) return;
    this.selectedMarket.set(market);
    this.selectedRaceNo.set(null);
    this.clearSelections();
  }

  /** Selects a race by keyboard shortcut; silently ignored if the race is not enabled. */
  selectRaceByKey(raceNo: number): void {
    const market = this.selectedMarket();
    const meeting = this.meeting();
    if (!market || !meeting) return;
    const race = meeting.findRace(raceNo);
    if (race && race.supportsMarket(market)) {
      this.selectRace(raceNo);
    }
  }

  /**
   * Activates a race for bet-slip entry.
   * Resets runner inputs to the correct count for the current market,
   * then moves focus to the first runner field.
   */
  selectRace(raceNo: number): void {
    const market = this.selectedMarket();
    const meeting = this.meeting();
    if (!market || !meeting) return;
    const race = meeting.findRace(raceNo);
    if (!race || !race.supportsMarket(market)) return;

    this.selectedRaceNo.set(raceNo);
    this.focusedRunnerIndex = 0;
    this.clearSelections(market, raceNo);

    setTimeout(() => {
      const first = this.runnerRefs?.first;
      if (first) first.nativeElement.focus();
    }, 0);
  }

  /* ═══════════════════════════════════════════
     RACE BOARD INTERACTION
  ═══════════════════════════════════════════ */

  /**
   * Handles a runner click from the race board.
   *
   * Routing logic:
   *   • No race selected yet → auto-select the clicked race, then fill slot 0.
   *   • PICK_4 → slot index is determined by the leg (target race number).
   *   • WIN    → always fills slot 0, then advances focus to Stake.
   *   • TRIFECTA → fills the focused slot (or the next empty one), advances focus.
   */
  onBoardRunnerSelected(selection: { raceNo: number; runnerNo: number }): void {
    const market = this.selectedMarket();
    const meeting = this.meeting();
    if (!market || !meeting) return;

    if (this.selectedRaceNo() === null) {
      const race = meeting.findRace(selection.raceNo);
      if (race && race.supportsMarket(market)) {
        this.selectRace(selection.raceNo);
        setTimeout(() => this.applyRunnerToSlot(0, selection.runnerNo), 0);
      }
      return;
    }

    const targetRaces = this.highlightedRaceNos();
    if (market === 'PICK_4') {
      const idx = targetRaces.indexOf(selection.raceNo);
      if (idx >= 0 && this.applyRunnerToSlot(idx, selection.runnerNo)) {
        const allFilled = this.runnerInputs().every(v => v.trim().length > 0);
        if (allFilled) {
          setTimeout(() => this.stakeRef?.nativeElement.focus(), 0);
        } else {
          const nextIdx = this.runnerInputs().findIndex(v => !v.trim());
          if (nextIdx >= 0) {
            this.focusedRunnerIndex = nextIdx;
            setTimeout(() => this.runnerRefs?.toArray()[nextIdx]?.nativeElement.focus(), 0);
          }
        }
      }
      return;
    }

    if (selection.raceNo !== this.selectedRaceNo()) {
      const clickedRace = meeting.findRace(selection.raceNo);
      if (clickedRace && clickedRace.supportsMarket(market)) {
        this.selectRace(selection.raceNo);
        setTimeout(() => this.applyRunnerToSlot(0, selection.runnerNo), 0);
      }
      return;
    }

    if (market === 'WIN') {
      if (this.applyRunnerToSlot(0, selection.runnerNo)) {
        setTimeout(() => this.stakeRef?.nativeElement.focus(), 0);
      }
      return;
    }

    // TRIFECTA: fill the currently focused slot (or the next empty one), then advance focus
    const current = [...this.runnerInputs()];
    const emptyIdx = current.findIndex(v => !v.trim());
    const targetIdx =
      this.focusedRunnerIndex >= 0 && this.focusedRunnerIndex < current.length
        ? this.focusedRunnerIndex
        : (emptyIdx >= 0 ? emptyIdx : 0);

    if (this.applyRunnerToSlot(targetIdx, selection.runnerNo)) {
      const updated = this.runnerInputs();
      const nextEmpty = updated.findIndex(v => !v.trim());
      if (nextEmpty >= 0) {
        this.focusedRunnerIndex = nextEmpty;
        setTimeout(() => this.runnerRefs?.toArray()[nextEmpty]?.nativeElement.focus(), 0);
      } else {
        this.focusedRunnerIndex = -1;
        setTimeout(() => this.stakeRef?.nativeElement.focus(), 0);
      }
    }
  }

  /**
   * Writes a runner number to the given input slot and immediately validates it.
   * Returns true when the value was written successfully.
   */
  private applyRunnerToSlot(index: number, runnerNo: number): boolean {
    const next = [...this.runnerInputs()];
    if (index < 0 || index >= next.length) return false;
    next[index] = String(runnerNo);
    this.runnerInputs.set(next);
    return this.validateRunnerAt(index);
  }

  /* ═══════════════════════════════════════════
     BET SLIP — RUNNER & STAKE ENTRY
  ═══════════════════════════════════════════ */

  /** Tracks the last-focused runner slot so board clicks know which field to fill. */
  onRunnerFocus(index: number): void {
    this.focusedRunnerIndex = index;
  }

  /** Syncs the runner signal for the given slot and clears any stale field-level error. */
  onRunnerInputChange(index: number, rawValue: unknown): void {
    const strValue = rawValue === null || rawValue === undefined ? '' : String(rawValue);
    const nextInputs = [...this.runnerInputs()];
    nextInputs[index] = strValue;
    this.runnerInputs.set(nextInputs);

    // Clear the field-level error on change so stale messages don't linger
    if (this.inputErrors()[index]) {
      const nextErrors = [...this.inputErrors()];
      nextErrors[index] = '';
      this.inputErrors.set(nextErrors);
    }
  }

  /** Syncs the stake signal and clears any stale stake error so the user gets a clean field on edit. */
  onStakeInputChange(rawValue: unknown): void {
    const strValue = rawValue === null || rawValue === undefined ? '' : String(rawValue);
    this.stakeInput.set(strValue);
    if (this.stakeError()) this.stakeError.set('');
  }

  /** Advances focus to the next runner field or to Stake when Enter is pressed in a runner field. */
  onRunnerEnter(index: number): void {
    if (!this.validateRunnerAt(index)) return;

    const refs = this.runnerRefs.toArray();
    if (index < refs.length - 1) {
      refs[index + 1].nativeElement.focus();
    } else {
      setTimeout(() => this.stakeRef?.nativeElement.focus(), 0);
    }
  }

  /**
   * Validates the runner input at the given index against the live meeting data.
   * Sets a field-level error message on failure and returns false.
   * For PICK_4, validates against the leg's specific race (raceNo + index).
   * For TRIFECTA, also checks that the same runner has not been entered in another slot.
   */
  private validateRunnerAt(index: number): boolean {
    const meeting = this.meeting();
    const raceNo = this.selectedRaceNo();
    const market = this.selectedMarket();
    if (!meeting || raceNo === null || !market) return false;

    const setFieldError = (msg: string): false => {
      const next = [...this.inputErrors()];
      next[index] = msg;
      this.inputErrors.set(next);
      return false;
    };

    const raw = this.runnerInputs()[index];
    const val = this.parseRunnerInput(raw);
    if (val === null) {
      return setFieldError('Please enter a valid runner number');
    }

    const targetRaceNo = market === 'PICK_4' ? raceNo + index : raceNo;
    const race = meeting.findRace(targetRaceNo);
    if (!race) {
      return setFieldError(`Race ${targetRaceNo} not found`);
    }

    if (!race.findRunner(val)) {
      return setFieldError(`Runner ${val} does not exist in Race ${targetRaceNo}`);
    }

    if (market === 'TRIFECTA') {
      const others = this.runnerInputs()
        .map((v, i) => (i !== index ? this.parseRunnerInput(v) : null))
        .filter((v): v is number => v !== null);
      if (others.includes(val)) {
        return setFieldError('Duplicate runner — Trifecta requires 3 unique runners');
      }
    }

    const next = [...this.inputErrors()];
    next[index] = '';
    this.inputErrors.set(next);
    return true;
  }

  /** Enter pressed in the Stake field: attempt to place the bet immediately. */
  onStakeEnter(): void {
    this.placeBet();
  }

  /* ═══════════════════════════════════════════
     BET PLACEMENT
  ═══════════════════════════════════════════ */

  /**
   * Validates all fields, constructs the Bet, and delegates to TicketService.
   * On success, clears all selections and shows a confirmation status.
   * On failure, sets the relevant field error and shows an error status.
   */
  placeBet(): void {
    const meeting = this.meeting();
    const market = this.selectedMarket();
    const raceNo = this.selectedRaceNo();

    if (!meeting || !market || raceNo === null) {
      this.showStatus({ text: 'Please select a market and race first', type: 'error' });
      return;
    }

    // Validate all runner fields before submitting; focus the first invalid one
    const count = this.runnerInputs().length;
    let firstInvalidIdx = -1;
    for (let i = 0; i < count; i++) {
      if (!this.validateRunnerAt(i) && firstInvalidIdx === -1) {
        firstInvalidIdx = i;
      }
    }

    if (firstInvalidIdx !== -1) {
      const errMsg = this.inputErrors()[firstInvalidIdx] || 'Please check your runner selections';
      this.showStatus({ text: errMsg, type: 'error' });
      const targetRef = this.runnerRefs?.toArray()[firstInvalidIdx];
      targetRef?.nativeElement.focus();
      return;
    }

    const stake = this.parseStakeInput(this.stakeInput());
    if (stake === null) {
      const maxMsg = `Stake must be between $0.01 and $${this.config.maxStakeAmount.toLocaleString()} (max 2 decimals)`;
      this.stakeError.set(maxMsg);
      this.showStatus({ text: maxMsg, type: 'error' });
      this.stakeRef?.nativeElement.focus();
      return;
    }

    const selections = this.runnerInputs().map(v => this.parseRunnerInput(v)!);
    const clientId = this.activeClient()?.clientId;
    const bet = createBet(market, raceNo, selections, stake, clientId);

    this.ticketService.placeBet(bet, meeting)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (ticket) => {
          const marketLabel = ticket.market === 'PICK_4'
            ? 'Pick 4'
            : ticket.market.charAt(0) + ticket.market.slice(1).toLowerCase();
          this.showStatus({
            text: `${marketLabel} ticket #${ticket.ticketNo} placed — $${ticket.stake.toFixed(2)}`,
            type: 'success'
          });
          this.selectedMarket.set(null);
          this.selectedRaceNo.set(null);
          this.clearSelections();
        },
        error: (err: Error) => {
          this.stakeError.set(err.message);
          this.showStatus({ text: err.message, type: 'error' });
        }
      });
  }

  /**
   * Resets runner inputs and stake to match the current market + race selection.
   * When called with explicit null arguments (logout / resetAll), all fields are cleared entirely.
   *
   * Default parameters read the current signal values so callers like selectRace() can
   * invoke clearSelections() without arguments and still get the right slot count.
   * Logout and resetAll pass (null, null) explicitly to force a full wipe.
   */
  clearSelections(
    market: MarketType | null = this.selectedMarket(),
    raceNo: number | null = this.selectedRaceNo()
  ): void {
    // createBet is called only for its getRequiredInputCount() — no stake or clientId needed here
    const count = market && raceNo !== null ? createBet(market, raceNo).getRequiredInputCount() : 0;
    this.runnerInputs.set(Array(count).fill(''));
    this.inputErrors.set(Array(count).fill(''));
    this.stakeInput.set('');
    this.stakeError.set('');
  }

  /** Resets market, race, and all bet-slip fields to their initial state. */
  resetAll(): void {
    this.selectedMarket.set(null);
    this.selectedRaceNo.set(null);
    this.clearSelections(null, null);
  }

  /* ═══════════════════════════════════════════
     PARSING HELPERS
  ═══════════════════════════════════════════ */

  /** Parses a runner input string; returns null for non-positive-integer values. */
  private parseRunnerInput(raw: unknown): number | null {
    const str = String(raw ?? '').trim();
    if (!/^\d+$/.test(str)) return null;
    const num = Number(str);
    return Number.isInteger(num) && num > 0 ? num : null;
  }

  /**
   * Parses and validates a stake input string.
   * Accepts positive numbers with up to 2 decimal places that do not exceed
   * the configured maximum stake; returns null otherwise.
   */
  private parseStakeInput(raw: unknown): number | null {
    const str = String(raw ?? '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(str)) return null;
    const num = Number(str);
    if (!Number.isFinite(num) || num <= 0) return null;
    if (num > this.config.maxStakeAmount) return null;
    return roundCurrency(num);
  }

  /* ═══════════════════════════════════════════
     MODALS
  ═══════════════════════════════════════════ */

  /** Opens the ticket detail modal for the given ticket, saving focus for later restoration. */
  openTicketDetail(ticket: Ticket): void {
    this.captureFocus();
    this.showTicketDetail.set(ticket);
  }

  /** Opens the full-text ticket search modal (also triggered by F6). */
  openSearchModal(): void {
    this.captureFocus();
    this.showSearchModal.set(true);
  }

  /** Opens the financial ledger modal (also triggered by F8). */
  openLedgerModal(): void {
    this.captureFocus();
    this.showLedgerModal.set(true);
  }

  /** Closes all modals and restores keyboard focus to where it was before the modal opened. */
  closeAllModals(): void {
    this.showTicketDetail.set(null);
    this.showSearchModal.set(false);
    this.showLedgerModal.set(false);
    this.showHelpModal.set(false);
    const toFocus = this.lastFocusedElement;
    this.lastFocusedElement = null;
    setTimeout(() => toFocus?.focus?.(), 0);
  }

  /** Called when the user picks a ticket from the search results — swaps search modal for detail modal. */
  onTicketSelected(ticket: Ticket): void {
    this.showSearchModal.set(false);
    this.showTicketDetail.set(ticket);
  }

  /** Saves the currently focused element so it can be restored when the modal closes. */
  private captureFocus(): void {
    if (!this.isAnyModalOpen() && typeof document !== 'undefined') {
      this.lastFocusedElement = document.activeElement as HTMLElement | null;
    }
  }

  /* ═══════════════════════════════════════════
     STATUS BAR
  ═══════════════════════════════════════════ */

  /**
   * Displays a status message for the given duration, then clears it.
   * Any previous timer is cancelled so rapid calls do not stack.
   */
  showStatus(msg: StatusMessage, durationMs?: number): void {
    this.statusMessage.set(msg);
    if (this.statusTimer) clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => {
      this.statusMessage.set(null);
    }, durationMs ?? this.config.statusDurationMs);
  }
}
