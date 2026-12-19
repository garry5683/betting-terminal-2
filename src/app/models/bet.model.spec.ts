import { createBet, Pick4Bet, TrifectaBet, WinBet } from './bet.model';
import { formatMarketLabel, roundCurrency } from './market-type.model';
import { Meeting } from './meeting.model';
import { Race } from './race.model';
import { Runner } from './runner.model';

function createTestMeeting(): Meeting {
  return new Meeting('Test Meeting', 'Test Course', '2026-12-16', [
    new Race(1, 'Race 1', ['WIN', 'TRIFECTA', 'PICK_4'], [
      new Runner(1, 'Alpha', 2.0),
      new Runner(2, 'Beta', 3.5),
      new Runner(3, 'Gamma', 5.0),
    ]),
    new Race(2, 'Race 2', ['WIN', 'TRIFECTA', 'PICK_4'], [
      new Runner(1, 'Delta', 2.5),
      new Runner(2, 'Epsilon', 4.0),
    ]),
    new Race(3, 'Race 3', ['WIN', 'TRIFECTA'], [
      new Runner(1, 'Zeta', 3.0),
      new Runner(2, 'Eta', 6.0),
    ]),
    new Race(4, 'Race 4', ['WIN'], [
      new Runner(1, 'Theta', 1.8),
      new Runner(2, 'Iota', 4.2),
    ]),
    new Race(5, 'Race 5', ['WIN', 'TRIFECTA'], [
      new Runner(1, 'Kappa', 2.9),
      new Runner(2, 'Lambda', 5.5),
    ]),
  ]);
}

/*
 * Unit tests for the domain model layer.
 * Tests are pure (no Angular TestBed) because models have no framework dependencies.
 * Each bet class is tested for validation correctness, ticket-selection generation,
 * and the factory function that centralises subclass construction.
 */
describe('Bet Models & Helpers', () => {
  it('formats market labels and rounds currency accurately', () => {
    expect(formatMarketLabel('WIN')).toBe('WIN');
    expect(formatMarketLabel('TRIFECTA')).toBe('TRIFECTA');
    expect(formatMarketLabel('PICK_4')).toBe('PICK 4');

    expect(roundCurrency(10.1 + 10.2)).toBe(20.3);
    expect(roundCurrency(120 - 10.1 - 10.2)).toBe(99.7);
  });

  describe('WinBet', () => {
    it('validates existing runner and rejects missing/non-integer runner', () => {
      const meeting = createTestMeeting();

      expect(new WinBet(1, [2], 10).validate(meeting)).toEqual({ valid: true });
      expect(new WinBet(1, [99], 10).validate(meeting).valid).toBe(false);
      expect(new WinBet(1, [1.5], 10).validate(meeting).valid).toBe(false);
      expect(new WinBet(9, [1], 10).validate(meeting).valid).toBe(false);
    });

    it('produces ticket selection with runner name', () => {
      const meeting = createTestMeeting();
      const bet = new WinBet(1, [2], 25);
      expect(bet.toTicketSelections(meeting)).toEqual([
        { raceNo: 1, runnerNo: 2, runnerName: 'Beta', odds: 3.5 },
      ]);
      expect(bet.getTargetRaceNumbers()).toEqual([1]);
    });
  });

  describe('TrifectaBet', () => {
    it('requires 3 unique valid runners in exact order and supported race', () => {
      const meeting = createTestMeeting();

      expect(new TrifectaBet(1, [3, 1, 2], 10).validate(meeting)).toEqual({ valid: true });
      expect(new TrifectaBet(1, [1, 1, 2], 10).validate(meeting)).toMatchObject({ valid: false, error: expect.stringContaining('3 unique runners') });
      expect(new TrifectaBet(4, [1, 2, 3], 10).validate(meeting)).toMatchObject({ valid: false, error: expect.stringContaining('not supported') });
    });
  });

  describe('Pick4Bet', () => {
    it('validates 4 consecutive races from a Pick 4 enabled race', () => {
      const meeting = createTestMeeting();
      const bet = new Pick4Bet(2, [2, 1, 2, 1], 15);

      expect(bet.validate(meeting)).toEqual({ valid: true });
      expect(bet.getTargetRaceNumbers()).toEqual([2, 3, 4, 5]);
      expect(bet.getSelectionLabels()).toEqual([
        'Race 2 Runner',
        'Race 3 Runner',
        'Race 4 Runner',
        'Race 5 Runner',
      ]);
      expect(bet.toTicketSelections(meeting)).toEqual([
        { raceNo: 2, runnerNo: 2, runnerName: 'Epsilon', odds: 4.0 },
        { raceNo: 3, runnerNo: 1, runnerName: 'Zeta', odds: 3.0 },
        { raceNo: 4, runnerNo: 2, runnerName: 'Iota', odds: 4.2 },
        { raceNo: 5, runnerNo: 1, runnerName: 'Kappa', odds: 2.9 },
      ]);
    });

    it('rejects starting Pick 4 on unsupported race or missing runner', () => {
      const meeting = createTestMeeting();
      expect(new Pick4Bet(3, [1, 1, 1, 1], 10).validate(meeting).valid).toBe(false);
      expect(new Pick4Bet(1, [1, 1, 9, 1], 10).validate(meeting)).toMatchObject({ valid: false, error: expect.stringContaining('Runner 9') });
    });
  });

  it('creates concrete instances via createBet factory', () => {
    expect(createBet('WIN', 1)).toBeInstanceOf(WinBet);
    expect(createBet('TRIFECTA', 1)).toBeInstanceOf(TrifectaBet);
    expect(createBet('PICK_4', 1)).toBeInstanceOf(Pick4Bet);
  });
});
