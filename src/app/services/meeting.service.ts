import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { Meeting } from '../models/meeting.model';
import { Race } from '../models/race.model';
import { Runner } from '../models/runner.model';

/**
 * Provides the current race meeting data.
 * In production this would call a live odds API; here it returns a fixed
 * in-memory meeting with a 100 ms simulated network delay.
 *
 * PICK_4 is only declared on Race 1 and Race 2 because a valid Pick 4
 * requires four consecutive races — only races 1–4 and 2–5 form complete chains.
 */
@Injectable({ providedIn: 'root' })
export class MeetingService {
  getMeeting(): Observable<Meeting> {
    const meeting = new Meeting(
      'Flemington Classic',
      'Flemington Racecourse',
      new Date().toISOString().split('T')[0], // today's date in YYYY-MM-DD format
      [
        new Race(1, 'Race 1', ['WIN', 'TRIFECTA', 'PICK_4'], [
          new Runner(1, 'Thunderbolt', 2.40),
          new Runner(2, 'Silver Arrow', 3.80),
          new Runner(3, 'Dark Knight', 5.50),
          new Runner(4, 'Golden Blaze', 7.00),
          new Runner(5, 'Iron Fist', 9.00),
          new Runner(6, 'Storm Rider', 12.00),
          new Runner(7, 'Midnight Sun', 15.00),
        ]),
        new Race(2, 'Race 2', ['WIN', 'TRIFECTA', 'PICK_4'], [
          new Runner(1, 'Blue Comet', 2.10),
          new Runner(2, 'Red Baron', 4.50),
          new Runner(3, 'Wild Spirit', 6.00),
          new Runner(4, 'Ocean Breeze', 8.00),
          new Runner(5, 'Fire Dancer', 10.00),
          new Runner(6, 'Eagle Eye', 11.00),
          new Runner(7, 'Lucky Star', 14.00),
          new Runner(8, 'Royal Flush', 20.00),
        ]),
        new Race(3, 'Race 3', ['WIN', 'TRIFECTA'], [
          new Runner(1, 'Velvet Dream', 3.20),
          new Runner(2, 'Steel Tornado', 4.00),
          new Runner(3, 'Crystal Run', 5.00),
          new Runner(4, 'Phantom Rider', 6.50),
          new Runner(5, 'Blazing Trail', 8.50),
          new Runner(6, 'Night Hawk', 13.00),
        ]),
        new Race(4, 'Race 4', ['WIN'], [
          new Runner(1, 'Solar Wind', 1.90),
          new Runner(2, 'Mountain King', 3.50),
          new Runner(3, 'Desert Rose', 5.00),
          new Runner(4, 'Arctic Fox', 7.50),
          new Runner(5, 'Crimson Tide', 9.50),
          new Runner(6, 'Lava Flow', 16.00),
          new Runner(7, 'Comet Strike', 22.00),
        ]),
        new Race(5, 'Race 5', ['WIN', 'TRIFECTA'], [
          new Runner(1, 'Titan Force', 2.80),
          new Runner(2, 'Apollo Spirit', 3.60),
          new Runner(3, 'Zeus Bolt', 4.80),
          new Runner(4, 'Hera Grace', 6.00),
          new Runner(5, 'Poseidon Wave', 8.00),
          new Runner(6, 'Ares Charge', 11.00),
          new Runner(7, 'Hermes Sprint', 18.00),
          new Runner(8, 'Athena Shield', 25.00),
        ]),
      ]
    );
    return of(meeting).pipe(delay(100));
  }
}
