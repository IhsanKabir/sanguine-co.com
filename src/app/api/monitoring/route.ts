import { tunnelTarget } from "@/lib/monitoring-mask";

/**
 * Error reports from browsers come here and go on to Sentry, so ad blockers do not drop
 * them. Only reports for the shop's own Sentry project are forwarded (tunnelTarget), so
 * the site cannot be used to relay anyone else's; nothing at all is forwarded while
 * Sentry is off. Under /api, so the language middleware leaves it alone.
 */

/** Largest report accepted; error reports are a few KB. */
const MAX_BYTES = 256 * 1024;

export async function POST(request: Request): Promise<Response> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return new Response(null, { status: 413 });
  const envelope = await request.text();
  if (envelope.length > MAX_BYTES) return new Response(null, { status: 413 });
  const target = tunnelTarget(envelope, process.env.NEXT_PUBLIC_SENTRY_DSN);
  if (!target) return new Response(null, { status: 400 });
  try {
    const upstream = await fetch(target, { method: "POST", body: envelope, headers: { "content-type": "application/x-sentry-envelope" } });
    return new Response(null, { status: upstream.status });
  } catch {
    // Sentry unreachable: the visitor's page must not care.
    return new Response(null, { status: 502 });
  }
}
