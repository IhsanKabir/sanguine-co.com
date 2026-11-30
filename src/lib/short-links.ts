import { z } from "zod";
import { routing } from "@/i18n/routing";
import { safeRedirect } from "./safe-redirect";

/**
 * Order links for posts and ads: sanguine-co.com/go/<code> sends people to the page chosen in
 * Admin, Settings, so a Reel or a printed card keeps working when the product it points to
 * changes. Kept in site_settings.short_links (a small map of code to site path), so no new table.
 * This file has no database code, so the rules can be checked on their own (scripts/check-short-links.ts).
 */
export const SHORT_LINKS_KEY = "short_links";
export const MAX_SHORT_LINKS = 50;
/** Where an unknown or removed code lands: the flowers shop, never an error page. */
export const SHORT_LINK_FALLBACK = `/${routing.defaultLocale}/shop/flowers`;

/** Lower-case letters, digits and single hyphens, 2 to 40 characters: easy to read out and type. */
const CODE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A path on this site only: letters, digits and the usual path characters, no query or fragment. */
const PATH_RE = /^\/[A-Za-z0-9\-._~/]*$/;

export const shortLinkCodeSchema = z.string().trim().toLowerCase().min(2).max(40).regex(CODE_RE);
export const shortLinkTargetSchema = z.string().trim().max(200)
  .refine((p) => PATH_RE.test(p) && safeRedirect(p, "") === p, "must be a path on this site");
const linksSchema = z.record(shortLinkCodeSchema, shortLinkTargetSchema);
export type ShortLinks = Record<string, string>;

/** Reads the stored map, dropping anything malformed rather than failing every link. */
export function parseShortLinks(raw: unknown): ShortLinks {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ShortLinks = {};
  for (const [code, target] of Object.entries(raw as Record<string, unknown>)) {
    const one = linksSchema.safeParse({ [code]: target });
    if (one.success) Object.assign(out, one.data);
  }
  return out;
}

/** Adds the default language when the path has none, so the visit skips one more redirect. */
export function withLocale(path: string): string {
  const first = path.split("/")[1] ?? "";
  return (routing.locales as readonly string[]).includes(first) ? path : `/${routing.defaultLocale}${path === "/" ? "" : path}`;
}

/**
 * Where /go/<code> should send this visit: the stored path with the visit's own query kept
 * (utm_source and friends, so ads and posts stay measurable), or the flowers shop when the
 * code is unknown. Always a path on this site.
 */
export function resolveShortLink(links: ShortLinks, code: string, search: URLSearchParams): string {
  const parsedCode = shortLinkCodeSchema.safeParse(code);
  const target = parsedCode.success ? links[parsedCode.data] : undefined;
  const path = target ? withLocale(target) : SHORT_LINK_FALLBACK;
  const query = new URLSearchParams();
  for (const [k, v] of search) if (/^[a-z_]{1,40}$/i.test(k) && v.length <= 200) query.append(k, v);
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Accepts what staff paste: a site path, or a full sanguine-co.com address, and returns the path. */
export function targetFromInput(input: string, siteHost: string): string | null {
  const raw = input.trim();
  let path = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      if (u.hostname.replace(/^www\./, "") !== siteHost.replace(/^www\./, "")) return null;
      path = u.pathname;
    } catch {
      return null;
    }
  }
  const parsed = shortLinkTargetSchema.safeParse(path);
  return parsed.success ? parsed.data : null;
}
