import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Pick4Bet, WinBet } from '../models/bet.model';
import { Meeting } from '../models/meeting.model';
import { Race } from '../models/race.model';
import { Runner } from '../models/runner.model';
import { ClientService } from './client.service';
import { LedgerService } from './ledger.service';
import { MeetingService } from './meeting.service';
import { TerminalService } from './terminal.service';
import { TicketService } from './ticket.service';

function createSampleMeeting(): Meeting {
  return new Meeting('Sample Cup', 'Sample Park', '2026-12-16', [
    new Race(1, 'Race 1', ['WIN', 'TRIFECTA', 'PICK_4'], [
      new Runner(1, 'Thunderbolt', 2.4),
      new Runner(2, 'Silver Arrow', 3.8),
      new Runner(3, 'Dark Knight', 5.5),
    ]),
    new Race(2, 'Race 2', ['WIN', 'TRIFECTA', 'PICK_4'], [new Runner(1, 'Blue Comet', 2.1)]),
    new Race(3, 'Race 3', ['WIN', 'TRIFECTA'], [new Runner(1, 'Velvet Dream', 3.2)]),
    new Race(4, 'Race 4', ['WIN'], [new Runner(1, 'Solar Wind', 1.9)]),
  ]);
}

/*
 * Unit tests for the service layer.
 * Services that depend on Angular DI (e.g. TerminalService injecting APP_CONFIG) are
 * resolved via TestBed; pure services with no DI dependencies are still constructed directly.
 * Each test constructs a minimal Meeting fixture with only the races it needs so test failures
 * clearly point to the specific behaviour under test rather than to fixture setup issues.
 */
describe('Betting Terminal Services', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('MeetingService returns meeting with 5 races', async () => {
    const service = new MeetingService();
    const meeting = await firstValueFrom(service.getMeeting());
    expect(meeting.meetingName).toBe('Flemington Classic');
    expect(meeting.races.length).toBe(5);
  });

  it('TerminalService adds cash with cent precision', () => {
    const service = TestBed.inject(TerminalService);
    expect(service.balance).toBe(1000);
    expect(service.addCash(0.1)).toBe(1000.1);
    expect(service.addCash(0.2)).toBe(1000.3);
  });

  it('ClientService supports case-insensitive login, immutable clones, and precise deduction', async () => {
    const service = new ClientService();
    const client = await firstValueFrom(service.login('c102', '5678'));
    expect(client.clientId).toBe('C102');
    expect(client.balance).toBe(120);

    // The session must not expose the PIN, and mutating it must not touch the store
    expect('pin' in client).toBe(false);
    expect('pin' in (service.activeClient ?? {})).toBe(false);
    (client as { balance: number }).balance = 99999;
    const afterDeduct = service.deductBalance('C102', 10.1);
    expect(afterDeduct).toBe(109.9);
    expect(service.deductBalance('C102', 10.2)).toBe(99.7);

    expect(() => service.deductBalance('C102', 200)).toThrow('Insufficient client balance');
    await expect(firstValueFrom(service.login('C102', '0000'))).rejects.toThrow('Invalid Client ID or PIN');

    service.logout();
    expect(service.activeClient).toBeNull();
  });

  it('TicketService places anonymous and client bets, updates ledgers, and searches cleanly', async () => {
    const ticketService = TestBed.inject(TicketService);
    const clientService = TestBed.inject(ClientService);
    const ledgerService = TestBed.inject(LedgerService);
    const terminalService = TestBed.inject(TerminalService);
    const meeting = createSampleMeeting();

    // 1. Anonymous WIN bet
    const anonTicket = await firstValueFrom(ticketService.placeBet(new WinBet(1, [1], 50), meeting));
    expect(anonTicket.ticketNo).toBe(1001);
    expect(terminalService.balance).toBe(1050);

    const terminalLedger = await firstValueFrom(ledgerService.getLedger(null));
    expect(terminalLedger.length).toBe(1);
    expect(terminalLedger[0].description).toBe('WIN bet, Ticket 1001');
    expect(terminalLedger[0].resultingBalance).toBe(1050);

    // 2. Logged-in PICK 4 bet
    const loggedIn = await firstValueFrom(clientService.login('C101', '1234'));
    const clientTicket = await firstValueFrom(
      ticketService.placeBet(new Pick4Bet(1, [2, 1, 1, 1], 40, loggedIn.clientId), meeting)
    );
    expect(clientTicket.ticketNo).toBe(1002);
    expect(clientService.activeClient?.balance).toBe(460);
    expect(terminalService.balance).toBe(1090);

    const clientLedger = await firstValueFrom(ledgerService.getLedger('C101'));
    expect(clientLedger.length).toBe(1);
    expect(clientLedger[0].type).toBe('DEBIT');
    expect(clientLedger[0].resultingBalance).toBe(460);

    // 3. Newest ticket first + search by ticket no, "pick 4", and runner name
    const allTickets = await firstValueFrom(ticketService.tickets$);
    expect(allTickets.map(t => t.ticketNo)).toEqual([1002, 1001]);

    const byPick4 = await firstValueFrom(ticketService.searchTickets('pick 4'));
    expect(byPick4.map(t => t.ticketNo)).toEqual([1002]);

    const byRunner = await firstValueFrom(ticketService.searchTickets('thunderbolt'));
    expect(byRunner.map(t => t.ticketNo)).toEqual([1001]);

    const emptySearch = await firstValueFrom(ticketService.searchTickets(''));
    expect(emptySearch.length).toBe(2);

    // 4. Reject bet exceeding balance
    await expect(
      firstValueFrom(ticketService.placeBet(new WinBet(1, [1], 500, 'C101'), meeting))
    ).rejects.toThrow('Insufficient balance');
  });

  it('TicketService issues no ticket and moves no money when payment fails', async () => {
    const ticketService = TestBed.inject(TicketService);
    const clientService = TestBed.inject(ClientService);
    const ledgerService = TestBed.inject(LedgerService);
    const meeting = createSampleMeeting();

    await firstValueFrom(clientService.login('C101', '1234'));
    vi.spyOn(clientService, 'deductBalance').mockImplementationOnce(() => {
      throw new Error('Payment system unavailable');
    });

    await expect(
      firstValueFrom(ticketService.placeBet(new WinBet(1, [1], 20, 'C101'), meeting))
    ).rejects.toThrow('Payment system unavailable');

    expect(await firstValueFrom(ticketService.tickets$)).toEqual([]);
    expect(await firstValueFrom(ledgerService.getLedger('C101'))).toEqual([]);
    expect(clientService.activeClient?.balance).toBe(500);

    // The failed attempt did not burn a ticket number
    const ticket = await firstValueFrom(
      ticketService.placeBet(new WinBet(1, [1], 20, 'C101'), meeting)
    );
    expect(ticket.ticketNo).toBe(1001);
    expect(clientService.activeClient?.balance).toBe(480);
  });

  it('TicketService rejects a client bet unless that client is the one logged in', async () => {
    const ticketService = TestBed.inject(TicketService);
    const clientService = TestBed.inject(ClientService);
    const ledgerService = TestBed.inject(LedgerService);
    const terminalService = TestBed.inject(TerminalService);
    const meeting = createSampleMeeting();

    // Nobody logged in: previously this credited the terminal but stamped the ticket "C101"
    await expect(
      firstValueFrom(ticketService.placeBet(new WinBet(1, [1], 10, 'C101'), meeting))
    ).rejects.toThrow('Client C101 is not logged in');

    // A different client logged in
    await firstValueFrom(clientService.login('C102', '5678'));
    await expect(
      firstValueFrom(ticketService.placeBet(new WinBet(1, [1], 10, 'C101'), meeting))
    ).rejects.toThrow('Client C101 is not logged in');

    expect(terminalService.balance).toBe(1000);
    expect(clientService.activeClient?.balance).toBe(120);
    expect(await firstValueFrom(ticketService.tickets$)).toEqual([]);
    expect(await firstValueFrom(ledgerService.getLedger(null))).toEqual([]);

    // Matching client (any case) is charged and stamped on the ticket
    const ticket = await firstValueFrom(
      ticketService.placeBet(new WinBet(1, [1], 10, 'c102'), meeting)
    );
    expect(ticket.clientId).toBe('C102');
    expect(clientService.activeClient?.balance).toBe(110);
    expect(terminalService.balance).toBe(1010);
  });
});
