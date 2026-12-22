/**
 * Error reports go to Sentry, outside the shop. They keep enough to find the
 * problem (which page, which form, which order number) but never a customer's
 * email, phone or order link code: those are masked before anything is sent.
 */

/** Context keys whose whole value is an email address. */
const EMAIL_KEY = /^(email|to|from|replyTo|cc|bcc)$/i;
/** Context keys whose whole value is a phone number (phoneLast4 is already safe). */
const PHONE_KEY = /^(phone|mobile|msisdn)$/i;

/** An email address anywhere in text, lengths capped so long text is scanned once. */
const EMAIL_IN_TEXT = /[A-Za-z0-9._%+'-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8}\.[A-Za-z]{2,24}/g;
/** A Bangladeshi mobile number anywhere in text, with or without +88. */
const PHONE_IN_TEXT = /(?:\+?88)?01[3-9]\d{8}\b/g;
/** The private code in order links (/order/SNG-1042?t=...): whoever has it can open the order. */
const ORDER_CODE = /([?&]t=)[^&#\s"']+/g;
/** Most nested objects scrubbed; deeper ones are dropped rather than sent unchecked. */
const MAX_DEPTH = 8;

/** "ayesha.rahman@gmail.com" becomes "***@gmail.com"; anything else becomes "***". */
export function maskEmail(value: string): string {
  const at = value.lastIndexOf("@");
  if (at < 1 || at === value.length - 1 || /\s/.test(value)) return "***";
  return `***${value.slice(at)}`;
}

/** "01711223344" becomes "***3344". */
function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 4 ? `***${digits.slice(-4)}` : "***";
}

/** Text with every email (also URL-encoded), mobile number and order link code in it masked. */
export function scrubText(text: string): string {
  return text
    .replace(/%40/gi, "@")
    .replace(EMAIL_IN_TEXT, maskEmail)
    .replace(PHONE_IN_TEXT, maskPhone)
    .replace(ORDER_CODE, "$1***");
}

/** A copy of any value with every string in it scrubbed, however deep (very deep parts are dropped). */
function scrubDeep(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (depth >= MAX_DEPTH || value === null || typeof value !== "object") return depth >= MAX_DEPTH && typeof value === "object" ? undefined : value;
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubDeep(v, depth + 1)]));
}

/** A copy of the context with emails and phone numbers masked wherever they are; the caller's object is left as it is. */
export function maskContext(context: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(context).map(([key, value]) => {
    if (typeof value === "string" && EMAIL_KEY.test(key)) return [key, maskEmail(value)];
    if (typeof value === "string" && PHONE_KEY.test(key)) return [key, maskPhone(value)];
    return [key, scrubDeep(value)];
  }));
}

interface ReportRequest { url?: string; query_string?: unknown; cookies?: unknown; headers?: unknown; data?: unknown }
interface Report { request?: ReportRequest; user?: unknown }

/**
 * A copy of an error or performance report that is safe to send: the page address keeps its
 * path but loses its query, request cookies, headers and body are dropped, no user is attached,
 * and every text left in it is scrubbed (used in each Sentry beforeSend and beforeSendTransaction).
 */
export function scrubEvent<E extends Report>(event: E): E {
  const { request, user: _user, ...rest } = event;
  const safeRequest = request ? { url: request.url?.split(/[?#]/)[0] } : undefined;
  // Reports nest deeper than context does (stack frames, spans), so they get twice the depth.
  return scrubDeep({ ...rest, ...(safeRequest ? { request: safeRequest } : {}) }, -MAX_DEPTH) as E;
}

/**
 * Where the site's error relay (/api/monitoring) may forward a report: only to this shop's own
 * Sentry project, read from the report's first line. Anything else returns null and is refused.
 */
export function tunnelTarget(envelope: string, ownDsn: string | undefined): string | null {
  if (!ownDsn) return null;
  try {
    const header = JSON.parse(envelope.slice(0, envelope.indexOf("\n"))) as { dsn?: unknown };
    if (typeof header.dsn !== "string") return null;
    const sent = new URL(header.dsn), own = new URL(ownDsn);
    const project = own.pathname.replace(/\//g, "");
    if (sent.host !== own.host || sent.pathname.replace(/\//g, "") !== project || !/^\d+$/.test(project)) return null;
    return `https://${own.host}/api/${project}/envelope/`;
  } catch {
    return null;
  }
}
