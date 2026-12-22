/**
 * Sentry SDK init for the edge runtime (next-intl middleware).
 * No-op if SENTRY_DSN is unset.
 */
import * as Sentry from "@sentry/nextjs";
import { scrubEvent } from "./src/lib/monitoring-mask";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  enabled: !!process.env.SENTRY_DSN,
  tracesSampleRate: 1.0,
  sendDefaultPii: false,
  beforeSend: (event) => scrubEvent(event),
  beforeSendTransaction: (event) => scrubEvent(event),
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
  release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12),
});
