import { ErrorHandler, Injectable, isDevMode } from '@angular/core';

/**
 * Production-grade global error handler that catches any error or unhandled
 * promise rejection that escapes component and service try/catch blocks.
 *
 * In a real deployment this class would forward errors to a monitoring platform
 * (e.g. Sentry, Datadog RUM) so the ops team can be alerted without the user
 * needing to report the problem manually.
 */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : undefined;

    // Forward to monitoring platform in production
    // e.g. Sentry.captureException(error);
    if (isDevMode()) {
      console.error('[Terminal] Unhandled error —', message, stack ?? '');
    } else {
      console.error('[Terminal] Unhandled error —', message);
    }
  }
}
