/** A single recorded transaction in either the terminal or a client ledger. */
export class LedgerEntry {
  constructor(
    /** Unique entry ID prefixed with 'T' for terminal entries and 'C' for client entries. */
    public id: string,
    public timestamp: Date,
    public description: string,
    public amount: number,
    /** Running balance of the relevant account after this entry was applied. */
    public resultingBalance: number,
    /** CREDIT = cash received by the terminal; DEBIT = amount charged to a client account. */
    public type: 'CREDIT' | 'DEBIT'
  ) {}
}
