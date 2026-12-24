/**
 * Sentry SDK init for the edge runtime (next-intl middleware).
 * No-op if SENTRY_DSN is unset.
 */
import * as Sentry from "@sentry/nextjs";
import { serverReportEnvironment } from "./src/lib/monitoring-env";
import { scrubEvent } from "./src/lib/monitoring-mask";

// Only on Vercel (production or preview): a copy running on a PC reports nothing (monitoring-env.ts).
const environment = serverReportEnvironment({ VERCEL_ENV: process.env.VERCEL_ENV, SENTRY_REPORT_LOCAL: process.env.SENTRY_REPORT_LOCAL });

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  enabled: !!process.env.SENTRY_DSN && environment !== null,
  tracesSampleRate: 1.0,
  sendDefaultPii: false,
  beforeSend: (event) => scrubEvent(event),
  beforeSendTransaction: (event) => scrubEvent(event),
  environment: environment ?? "local",
  release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12),
});
