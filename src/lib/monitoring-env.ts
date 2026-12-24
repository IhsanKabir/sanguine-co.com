/**
 * Which copies of the site report errors to Sentry, and under which name. Only the live site and
 * its Vercel previews do: a copy running on a PC and automated browsers (test and filming scripts,
 * even on the live site) stay quiet, so every alert the owner gets comes from a real visitor.
 * (24 Dec 2026: both alerts so far were local tests at localhost:3001 labelled "production".)
 */
export type ReportEnvironment = "production" | "preview";

const LIVE_HOSTS = new Set(["sanguine-co.com", "www.sanguine-co.com"]);
const PREVIEW_HOST_SUFFIX = ".vercel.app";
const HEADLESS_BROWSER = /HeadlessChrome|PhantomJS|Puppeteer|Playwright/i;

/** In the browser: the environment to report under, or null to send nothing. */
export function browserReportEnvironment(host: string, userAgent: string, webdriver: boolean): ReportEnvironment | null {
  if (webdriver || HEADLESS_BROWSER.test(userAgent)) return null;
  if (LIVE_HOSTS.has(host.toLowerCase())) return "production";
  if (host.toLowerCase().endsWith(PREVIEW_HOST_SUFFIX)) return "preview";
  return null;
}

interface ServerEnv {
  VERCEL_ENV?: string;
  /** Set to 1 to report from a copy running on a PC (to test Sentry itself); off by default. */
  SENTRY_REPORT_LOCAL?: string;
}

/** On the server: Vercel's own environment name, "local" only when asked for, otherwise null. */
export function serverReportEnvironment(env: ServerEnv): string | null {
  if (env.VERCEL_ENV) return env.VERCEL_ENV;
  return env.SENTRY_REPORT_LOCAL === "1" ? "local" : null;
}
