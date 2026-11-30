import { NextResponse, type NextRequest } from "next/server";
import { readShortLinksCached } from "@/lib/short-link-store";
import { resolveShortLink, SHORT_LINK_FALLBACK } from "@/lib/short-links";

// The destination is changed in Admin at any time, so never cache this answer.
export const dynamic = "force-dynamic";

/**
 * sanguine-co.com/go/<code>: the order link printed in posts and ads. Sends the visit to the
 * page chosen in Admin, Settings, keeping its utm tags. A temporary (302) redirect so browsers
 * and Facebook's link preview never remember an old destination.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }): Promise<NextResponse> {
  const { code } = await params;
  let target = SHORT_LINK_FALLBACK;
  try {
    target = resolveShortLink(await readShortLinksCached(), code, req.nextUrl.searchParams);
  } catch (err) {
    // The database is unreachable: still land the visitor in the flowers shop.
    console.error("[go] could not read the short links", err);
  }
  const res = NextResponse.redirect(new URL(target, req.nextUrl.origin), 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
