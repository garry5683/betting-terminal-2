import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meeting } from '../models/meeting.model';
import { Race } from '../models/race.model';
import { Runner } from '../models/runner.model';
import { Ticket } from '../models/ticket.model';
import { TrifectaBet, WinBet } from '../models/bet.model';
import { LedgerService } from '../services/ledger.service';
import { TicketService } from '../services/ticket.service';
import { ModalFocusTrapDirective } from '../directives/modal-focus-trap.directive';
import { HelpModalComponent } from './help-modal/help-modal.component';
import { LedgerModalComponent } from './ledger-modal/ledger-modal.component';
import { RaceBoardComponent } from './race-board/race-board.component';
import { TicketDetailModalComponent } from './ticket-detail-modal/ticket-detail-modal.component';
import { TicketSearchModalComponent } from './ticket-search-modal/ticket-search-modal.component';
import { TicketsPanelComponent } from './tickets-panel/tickets-panel.component';

/** Minimal host component used to test ModalFocusTrapDirective in isolation. */
@Component({
  standalone: true,
  imports: [ModalFocusTrapDirective],
  template: `
    <div appModalFocusTrap>
      <button id="btn-first">First</button>
      <button id="btn-second">Second</button>
      <button id="btn-last">Last</button>
    </div>
  `
})
class FocusTrapHostComponent {}

function createBoardMeeting(): Meeting {
  return new Meeting('Cup Day', 'Metro Track', '2026-12-16', [
    new Race(1, 'Race 1', ['WIN', 'TRIFECTA', 'PICK_4'], [
      new Runner(1, 'Lightning', 2.5),
      new Runner(2, 'Comet', 4.0),
    ]),
    new Race(4, 'Race 4', ['WIN'], [
      new Runner(1, 'Solo', 1.8),
    ]),
  ]);
}

/*
 * Component-level tests for the child and modal components.
 * Each test focuses on a single component in isolation using TestBed.
 * Where a service dependency is required (TicketService, LedgerService) the real service
 * is used so there is no risk of mock/production divergence.
 */
describe('Terminal Child & Modal Components', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RaceBoardComponent,
        TicketDetailModalComponent,
        TicketSearchModalComponent,
        LedgerModalComponent,
        HelpModalComponent,
        TicketsPanelComponent,
      ],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('RaceBoardComponent dims unsupported races and emits raceSelected / runnerSelected', () => {
    const fixture = TestBed.createComponent(RaceBoardComponent);
    fixture.componentRef.setInput('meeting', createBoardMeeting());
    fixture.componentRef.setInput('selectedMarket', 'TRIFECTA');
    fixture.detectChanges();

    const raceSpy = vi.fn();
    const runnerSpy = vi.fn();
    fixture.componentInstance.raceSelected.subscribe(raceSpy);
    fixture.componentInstance.runnerSelected.subscribe(runnerSpy);

    const cards = fixture.nativeElement.querySelectorAll('.race-card') as NodeListOf<HTMLElement>;
    expect(cards[0].classList.contains('dimmed')).toBe(false);
    expect(cards[1].classList.contains('dimmed')).toBe(true);

    cards[1].click(); // disabled for TRIFECTA
    expect(raceSpy).not.toHaveBeenCalled();

    cards[0].click(); // enabled
    expect(raceSpy).toHaveBeenCalledWith(1);

    const firstRow = cards[0].querySelector('.runner-row') as HTMLElement;
    firstRow.click();
    expect(runnerSpy).toHaveBeenCalledWith({ raceNo: 1, runnerNo: 1 });
  });

  it('TicketDetailModalComponent renders formatted market, odds, and WIN estimated return', () => {
    const fixture = TestBed.createComponent(TicketDetailModalComponent);
    const winTicket = new Ticket(
      1001,
      'WIN',
      1,
      [{ raceNo: 1, runnerNo: 2, runnerName: 'Comet', odds: 4.0 }],
      12.5,
      new Date('2026-12-16T10:00:00Z')
    );
    fixture.componentRef.setInput('ticket', winTicket);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Ticket #1001');
    expect(text).toContain('#2 Comet');
    expect(text).toContain('@ 4.00');
    expect(text).toContain('$50.00');
  });

  it('TicketSearchModalComponent filters via TicketService and selects with ArrowDown + Enter', async () => {
    vi.useFakeTimers();
    try {
      const ticketService = TestBed.inject(TicketService);
      const meeting = createBoardMeeting();
      ticketService.placeBet(new WinBet(1, [1], 10), meeting).subscribe();
      ticketService.placeBet(new WinBet(1, [2], 20), meeting).subscribe();

      const fixture = TestBed.createComponent(TicketSearchModalComponent);
      const selectSpy = vi.fn();
      fixture.componentInstance.selectTicket.subscribe(selectSpy);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(150);
      fixture.detectChanges();

      const input = fixture.nativeElement.querySelector('.search-input') as HTMLInputElement;
      expect(fixture.nativeElement.querySelectorAll('.result-item').length).toBe(2);

      // Navigate to second result (#1001) and press Enter
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      fixture.detectChanges();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(selectSpy).toHaveBeenCalledWith(expect.objectContaining({ ticketNo: 1001 }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('LedgerModalComponent switches between Terminal and Client ledgers reactively', () => {
    const ledgerService = TestBed.inject(LedgerService);
    ledgerService.recordTerminalTransaction('Win bet, Ticket 1001', 25, 1025);
    ledgerService.recordClientTransaction('C101', 'Trifecta bet, Ticket 1002', 40, 460);

    const fixture = TestBed.createComponent(LedgerModalComponent);
    fixture.componentRef.setInput('clientId', null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#ledger-modal-title')?.textContent).toContain('Terminal Ledger');
    expect(fixture.nativeElement.textContent).toContain('Win bet, Ticket 1001');

    fixture.componentRef.setInput('clientId', 'C101');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#ledger-modal-title')?.textContent).toContain('Client Ledger — C101');
    expect(fixture.nativeElement.textContent).toContain('Trifecta bet, Ticket 1002');
  });

  it('HelpModalComponent renders all keyboard shortcuts and emits close', () => {
    const fixture = TestBed.createComponent(HelpModalComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Keyboard Shortcuts');
    expect(text).toContain('WIN market');
    expect(text).toContain('TRIFECTA market');
    expect(text).toContain('PICK 4 market');
    expect(text).toContain('C101');
    expect(text).toContain('C102');
    expect(text).toContain('C103');

    const closeSpy = vi.fn();
    fixture.componentInstance.close.subscribe(closeSpy);

    (fixture.nativeElement.querySelector('.btn-close') as HTMLButtonElement).click();
    expect(closeSpy).toHaveBeenCalledOnce();
  });

  it('TicketsPanelComponent renders ticket list and emits ticketSelected and searchRequested', () => {
    const fixture = TestBed.createComponent(TicketsPanelComponent);
    const tickets: Ticket[] = [
      new Ticket(1002, 'WIN', 1, [{ raceNo: 1, runnerNo: 1, runnerName: 'Lightning', odds: 2.5 }], 10, new Date()),
      new Ticket(1001, 'TRIFECTA', 2, [], 20, new Date(), 'C101'),
    ];
    fixture.componentRef.setInput('tickets', tickets);
    fixture.detectChanges();

    const selectSpy = vi.fn();
    const searchSpy = vi.fn();
    fixture.componentInstance.ticketSelected.subscribe(selectSpy);
    fixture.componentInstance.searchRequested.subscribe(searchSpy);

    const items = fixture.nativeElement.querySelectorAll('.ticket-item') as NodeListOf<HTMLButtonElement>;
    expect(items.length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('#1002');
    expect(fixture.nativeElement.textContent).toContain('#1001');

    items[0].click();
    expect(selectSpy).toHaveBeenCalledWith(tickets[0]);

    (fixture.nativeElement.querySelector('.search-btn') as HTMLButtonElement).click();
    expect(searchSpy).toHaveBeenCalledOnce();
  });

  it('TicketDetailModalComponent computes TRIFECTA estimated return as sum-of-odds × stake', () => {
    const fixture = TestBed.createComponent(TicketDetailModalComponent);
    const trifectaTicket = new Ticket(
      1003,
      'TRIFECTA',
      1,
      [
        { raceNo: 1, runnerNo: 1, runnerName: 'Lightning', odds: 2.5 },
        { raceNo: 1, runnerNo: 2, runnerName: 'Comet',     odds: 4.0 },
        { raceNo: 1, runnerNo: 3, runnerName: 'Nova',      odds: 6.0 },
      ],
      10,
      new Date()
    );
    fixture.componentRef.setInput('ticket', trifectaTicket);
    fixture.detectChanges();

    // Est. return = (2.5 + 4.0 + 6.0) × 10 = $125.00
    expect(fixture.componentInstance.potentialReturn()).toBe(125);
    expect(fixture.nativeElement.textContent).toContain('$125.00');
  });

  it('TicketDetailModalComponent computes PICK_4 estimated return as sum-of-odds × stake', () => {
    const fixture = TestBed.createComponent(TicketDetailModalComponent);
    const pick4Ticket = new Ticket(
      1004,
      'PICK_4',
      1,
      [
        { raceNo: 1, runnerNo: 1, runnerName: 'Alpha',   odds: 2.0 },
        { raceNo: 2, runnerNo: 1, runnerName: 'Beta',    odds: 3.0 },
        { raceNo: 3, runnerNo: 1, runnerName: 'Gamma',   odds: 4.0 },
        { raceNo: 4, runnerNo: 1, runnerName: 'Delta',   odds: 5.0 },
      ],
      5,
      new Date()
    );
    fixture.componentRef.setInput('ticket', pick4Ticket);
    fixture.detectChanges();

    // Est. return = (2.0 + 3.0 + 4.0 + 5.0) × 5 = $70.00
    expect(fixture.componentInstance.potentialReturn()).toBe(70);
    expect(fixture.nativeElement.textContent).toContain('$70.00');
  });
});

/*
 * Unit tests for ModalFocusTrapDirective.
 * Uses a minimal host component with three buttons to verify Tab-wrap and
 * Shift+Tab-wrap behaviour, and auto-focus on mount.
 */
describe('ModalFocusTrapDirective', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FocusTrapHostComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('auto-focuses the first focusable element on mount', async () => {
    vi.useFakeTimers();
    try {
      const fixture = TestBed.createComponent(FocusTrapHostComponent);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(10);
      const firstBtn = fixture.nativeElement.querySelector('#btn-first') as HTMLElement;
      expect(document.activeElement).toBe(firstBtn);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Tab on the last element wraps focus to the first', () => {
    const fixture = TestBed.createComponent(FocusTrapHostComponent);
    fixture.detectChanges();
    const container = fixture.nativeElement.querySelector('[appModalFocusTrap]') as HTMLElement;
    const firstBtn = fixture.nativeElement.querySelector('#btn-first') as HTMLElement;
    const lastBtn  = fixture.nativeElement.querySelector('#btn-last')  as HTMLElement;

    lastBtn.focus();
    const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    container.dispatchEvent(tabEvent);

    expect(tabEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(firstBtn);
  });

  it('Shift+Tab on the first element wraps focus to the last', () => {
    const fixture = TestBed.createComponent(FocusTrapHostComponent);
    fixture.detectChanges();
    const container = fixture.nativeElement.querySelector('[appModalFocusTrap]') as HTMLElement;
    const firstBtn = fixture.nativeElement.querySelector('#btn-first') as HTMLElement;
    const lastBtn  = fixture.nativeElement.querySelector('#btn-last')  as HTMLElement;

    firstBtn.focus();
    const shiftTabEvent = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    container.dispatchEvent(shiftTabEvent);

    expect(shiftTabEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(lastBtn);
  });
});
