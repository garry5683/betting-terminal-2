# Betting Terminal

A production-quality single-screen Angular cashier terminal for horse racing, built with standalone components, strict TypeScript, SCSS, and RxJS.

## Setup & Run

```bash
npm install
ng serve
```

Open `http://localhost:4200` in your browser.

To run tests:
```bash
ng test --watch=false
```

To build for production:
```bash
ng build
```

To run a Lighthouse audit, build and serve the real production files on `http://localhost:4300` (`ng serve` adds dev-only code, even with the production configuration):
```bash
npm run preview
```

> `vercel.json` deploys the build as plain static files, so missing paths return a real 404 instead of the app page, and sends the security headers (including `frame-ancestors`, which browsers ignore in a `<meta>` tag). If client-side routes are ever added, route them to `/index.html` before the 404 rule.

---

## Dummy Client Credentials

| Client ID | PIN  | Name         | Balance  |
|-----------|------|--------------|----------|
| C101      | 1234 | Aarav Nair   | $500.00  |
| C102      | 5678 | Maya Menon   | $120.00  |
| C103      | 9999 | Rohan Sharma | $1000.00 |

**Anonymous mode**: No login required. Terminal balance starts at $1,000 and increases with each bet placed.

---

## Keyboard Shortcuts

| Key      | Action                                               |
|----------|------------------------------------------------------|
| `F1`     | Open Help / keyboard reference overlay               |
| `F2`     | Focus Client ID input (opens login if not logged in) |
| `W`      | Select WIN market                                    |
| `T`      | Select TRIFECTA market                               |
| `F4`     | Select PICK 4 market                                 |
| `1`–`5`  | Select Race 1–5 (only enabled races respond)         |
| `Enter`  | Advance focus: runner inputs → Stake → Place Bet     |
| `F6`     | Open Ticket Search modal                             |
| `F8`     | Open Ledger modal (Terminal or Client per login state)|
| `Escape` | Close any open modal                                 |

> Letter/number shortcuts (`W`, `T`, `1–5`) are **suppressed** when focus is inside any `<input>` or when a modal is open.
> Function keys (`F2`, `F4`, `F6`, `F8`) always call `event.preventDefault()` to block browser defaults and work whenever no modal is open.

---

## Meeting Configuration

| Race   | Supported Markets           | Notes                                 |
|--------|-----------------------------|---------------------------------------|
| Race 1 | WIN, TRIFECTA, PICK 4       | Pick 4 start (covers Races 1–4)       |
| Race 2 | WIN, TRIFECTA, PICK 4       | Pick 4 start (covers Races 2–5)       |
| Race 3 | WIN, TRIFECTA               | Cannot start Pick 4 (< 4 races left)  |
| Race 4 | WIN only                    | Demonstrates disabled Trifecta & P4   |
| Race 5 | WIN, TRIFECTA               | Cannot start Pick 4                   |

---

## Estimated Return Formula

The bet slip and ticket detail modal both display a live estimated return calculated as:

| Market    | Formula                                    | Example                              |
|-----------|--------------------------------------------|--------------------------------------|
| WIN       | `odds × stake`                             | 2.40 × $10 = **$24.00**              |
| TRIFECTA  | `(odds1 + odds2 + odds3) × stake`          | (2.40+3.80+5.50) × $5 = **$58.50**  |
| PICK 4    | `(odds1 + odds2 + odds3 + odds4) × stake`  | (2.40+2.10+3.20+1.90) × $2 = **$19.20** |

Maximum stake per bet: **$10,000**.

---

## Architecture

### OOP Bet Hierarchy

```
Bet (abstract)
├── WinBet       — 1 runner, validates against selected race
├── TrifectaBet  — 3 unique runners in exact order in selected race
└── Pick4Bet     — 4 runners across 4 consecutive races from selected race
```

Each concrete bet implements:
- `validate(meeting)` — domain validation with descriptive errors
- `getRequiredInputCount()` — drives dynamic input rendering
- `getSelectionLabels()` — labeled inputs in the booking panel
- `getTargetRaceNumbers()` — which races to highlight on the board
- `toTicketSelections(meeting)` — converts raw inputs to rich TicketSelection[]

### RxJS State Flow

| Service           | State                       | Update trigger                     |
|-------------------|-----------------------------|------------------------------------|
| `TerminalService` | `terminalBalance$`          | Anonymous bet placed               |
| `ClientService`   | `activeClient$`             | Login / Logout / deductBalance     |
| `TicketService`   | `tickets$`                  | Bet placed (newest first)          |
| `LedgerService`   | `terminalLedger$`, per-client | Any bet placed                   |

All service state streams (`BehaviorSubject` / `Observable`) are bridged into zoneless `OnPush` components via Angular `toSignal()`, and imperative subscriptions (`login`, `placeBet`) clean up automatically with `takeUntilDestroyed()`.

### Balance & Ledger Rules

- **Anonymous bet**: Stake added to Terminal Balance → Terminal Ledger (`CREDIT`).
- **Client bet**: Stake deducted from Client Balance → Client Ledger (`DEBIT`).
- **F8**: Opens Terminal Ledger when anonymous, Client Ledger when logged in.
- Insufficient balance checked before placement with descriptive error message.

### Component Structure

```
app (terminal shell — keyboard handler, state coordinator)
├── race-board          — left half: meeting header + 5 race tables
├── status-bar          — bottom system message bar
├── tickets-panel       — right-side scrollable ticket list
├── ticket-detail-modal — full ticket details popup
├── ticket-search-modal — F6 search by ticket no / market / runner name
├── ledger-modal        — F8 transaction history table
└── help-modal          — F1 keyboard reference and credentials overlay
```
