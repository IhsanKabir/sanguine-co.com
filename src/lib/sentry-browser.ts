/**
 * Sentry in the browser, started on demand: instrumentation-client.ts starts it once the page is
 * idle (loaded up front it cost 0.6 to 1.3 s of a phone's main thread on every page, Lighthouse
 * 24 Dec 2026), and the last-resort error screen starts it at once. Errors thrown before it starts
 * are held (a few at most) and reported when it does, so a crash on first paint is not lost.
 * No browser performance traces (Vercel Speed Insights measures page speed) and no screen replays
 * (tested 22 Dec 2026: the recorder cost the phone speed score about 8 points).
 *
 * The DSN is NEXT_PUBLIC_ on purpose: it names the project, it is not a secret.
 */
import type { ErrorEvent } from "@sentry/nextjs";
import { browserReportEnvironment } from "./monitoring-env";
import { scrubEvent } from "./monitoring-mask";

type SentryModule = typeof import("@sentry/nextjs");

const MAX_HELD_ERRORS = 10;
const NOISE = /ResizeObserver|Non-Error promise rejection captured|Loading chunk \d+ failed/i;

const held: unknown[] = [];
let starting: Promise<SentryModule> | null = null;

const holdError = (e: globalThis.ErrorEvent) => { if (held.length < MAX_HELD_ERRORS) held.push(e.error ?? e.message); };
const holdRejection = (e: PromiseRejectionEvent) => { if (held.length < MAX_HELD_ERRORS) held.push(e.reason); };

/** Keeps errors thrown before Sentry starts, to report them once it does. */
export function holdEarlyErrors(): void {
  window.addEventListener("error", holdError);
  window.addEventListener("unhandledrejection", holdRejection);
}

/** Loads and starts Sentry once; later calls get the same instance. */
export function startSentry(): Promise<SentryModule> {
  starting ??= import("@sentry/nextjs").then((Sentry) => {
    // Only the live site and its previews report; a PC copy or an automated browser sends nothing.
    const environment = browserReportEnvironment(location.hostname, navigator.userAgent, navigator.webdriver === true);
    Sentry.init({
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      enabled: !!process.env.NEXT_PUBLIC_SENTRY_DSN && environment !== null,
      // Reports go through the site's own address (src/app/api/monitoring), so ad blockers do not drop them.
      tunnel: "/api/monitoring",
      sendDefaultPii: false,
      beforeSend(event: ErrorEvent) {
        // Drop common noisy errors that aren't actionable.
        const msg = event.message ?? event.exception?.values?.[0]?.value ?? "";
        return NOISE.test(msg) ? null : scrubEvent(event);
      },
      beforeSendTransaction: (event) => scrubEvent(event),
      environment: environment ?? "local",
    });
    // Sentry now catches errors itself; report what happened before it started.
    window.removeEventListener("error", holdError);
    window.removeEventListener("unhandledrejection", holdRejection);
    for (const error of held.splice(0)) Sentry.captureException(error);
    return Sentry;
  });
  return starting;
}
