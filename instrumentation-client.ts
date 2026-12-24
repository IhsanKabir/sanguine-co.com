/**
 * Sentry for the browser (src/lib/sentry-browser.ts): errors are held from the first moment,
 * and the SDK itself starts once the page has loaded and is idle (at most 4 s later), so its
 * code is not parsed while the first screen paints. No-op if NEXT_PUBLIC_SENTRY_DSN is unset.
 */
import { holdEarlyErrors, startSentry } from "./src/lib/sentry-browser";

const IDLE_TIMEOUT_MS = 4000;
const NO_IDLE_CALLBACK_DELAY_MS = 1500;

function whenIdle(): void {
  const run = () => { startSentry().catch(() => { /* monitoring must never break the page */ }); };
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
  else setTimeout(run, NO_IDLE_CALLBACK_DELAY_MS);
}

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  holdEarlyErrors();
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}
