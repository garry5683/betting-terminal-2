import { Race } from './race.model';

/** Top-level container for a racing event: a named meeting at a venue on a specific date. */
export class Meeting {
  constructor(
    public meetingName: string,
    public venueName: string,
    /** ISO date string (YYYY-MM-DD). */
    public meetingDate: string,
    public races: Race[]
  ) {}

  /** Returns the race with the given number, or undefined if it does not exist in this meeting. */
  findRace(raceNo: number): Race | undefined {
    return this.races.find(r => r.raceNo === raceNo);
  }
}
