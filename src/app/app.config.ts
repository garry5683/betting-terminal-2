import { ApplicationConfig, ErrorHandler, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { AppErrorHandler } from './core/error-handler';

/**
 * Root application configuration.
 * Zoneless change detection is enabled so components drive updates
 * exclusively through Signals and Observables rather than NgZone patches.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    // Catches unhandled browser events (e.g. uncaught promise rejections) before Angular sees them
    provideBrowserGlobalErrorListeners(),
    // Zoneless mode: change detection is driven by Signals and Observables only — no NgZone patching
    provideZonelessChangeDetection(),
    // Replace Angular's default ErrorHandler with our structured logger (ready for Sentry/Datadog wiring)
    { provide: ErrorHandler, useClass: AppErrorHandler },
  ]
};
