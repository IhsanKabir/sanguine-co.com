import { MAX_QUERY_LENGTH, recordBuilderSend } from "@/lib/builder/record-send";

/**
 * The builder posts here when a customer taps "Send on WhatsApp" (navigator.sendBeacon, so the
 * request still goes out while the phone switches to WhatsApp). Always answers 204: the customer
 * never waits on it and learns nothing from it. Under /api, so the language middleware leaves it alone.
 */

/** Largest body accepted: the design link plus a few bytes of JSON. */
const MAX_BYTES = MAX_QUERY_LENGTH + 256;

const done = () => new Response(null, { status: 204 });

export async function POST(request: Request): Promise<Response> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return done();
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BYTES) return done();
    body = JSON.parse(text);
  } catch {
    return done();
  }
  if (typeof body !== "object" || body === null) return done();
  const { query, locale } = body as { query?: unknown; locale?: unknown };
  if (typeof query !== "string") return done();
  await recordBuilderSend(query, typeof locale === "string" ? locale : "en");
  return done();
}
