/**
 * A PIN-free view of a logged-in client, safe to pass outside ClientService.
 * The interface is readonly so consumers cannot accidentally mutate the session.
 */
export interface ClientSession {
  readonly clientId: string;
  readonly clientName: string;
  readonly balance: number;
}

/**
 * Full internal client record held only within ClientService.
 * Never exported as a whole — callers receive a ClientSession snapshot instead,
 * which guarantees the PIN never leaks into the wider application.
 */
export class Client {
  constructor(
    public clientId: string,
    public pin: string,
    public clientName: string,
    public balance: number
  ) {}

  /** Creates a fresh, PIN-free snapshot of the current state for external consumption. */
  toSession(): ClientSession {
    return { clientId: this.clientId, clientName: this.clientName, balance: this.balance };
  }
}
