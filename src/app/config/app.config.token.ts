import { InjectionToken } from '@angular/core';

/** All runtime configuration that varies per physical terminal or deployment environment. */
export interface AppConfig {
  /** Short ID printed on receipts and shown in the terminal header (e.g. 'TRM-001'). */
  readonly terminalId: string;
  /** Human-readable name displayed in the terminal header. */
  readonly terminalName: string;
  /** Cash float loaded at session start.  Drives the TerminalService initial balance. */
  readonly openingBalance: number;
  /** How long (ms) a status toast stays visible before auto-dismissing. */
  readonly statusDurationMs: number;
  /** Maximum single-bet stake accepted by the terminal; rejects values above this ceiling. */
  readonly maxStakeAmount: number;
}

/**
 * Injection token for terminal configuration.
 * A built-in factory supplies the default config so no explicit provide() call
 * is required in tests or other contexts that do not need to override it.
 * Override by adding { provide: APP_CONFIG, useValue: customConfig } to providers.
 */
export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG', {
  factory: () => DEFAULT_APP_CONFIG,
});

export const DEFAULT_APP_CONFIG: AppConfig = {
  terminalId: 'TRM-001',
  terminalName: 'Cashier Terminal 1',
  openingBalance: 1000,
  statusDurationMs: 4000,
  maxStakeAmount: 10000,
};
