import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db, schema } from "./db";
import { SHORT_LINKS_KEY, parseShortLinks, type ShortLinks } from "./short-links";

/** Cache tag cleared by every save in Admin, so a changed link works at once. */
export const SHORT_LINKS_TAG = "short-links";

/**
 * The links for /go/<code> visits: kept for up to a minute so bots and busy posts do not hit
 * the database on every click. Admin saves clear it straight away (revalidateTag).
 */
export const readShortLinksCached = unstable_cache(() => readShortLinks(), ["short-links"], {
  revalidate: 60, tags: [SHORT_LINKS_TAG],
});

/** The /go/<code> links set in Admin, Settings (site_settings.short_links). */
export async function readShortLinks(): Promise<ShortLinks> {
  const [row] = await db.select().from(schema.siteSettings)
    .where(eq(schema.siteSettings.key, SHORT_LINKS_KEY)).limit(1);
  return parseShortLinks(row?.value);
}

export async function writeShortLinks(next: ShortLinks): Promise<void> {
  await db.insert(schema.siteSettings).values({ key: SHORT_LINKS_KEY, value: next })
    .onConflictDoUpdate({ target: schema.siteSettings.key, set: { value: next, updatedAt: new Date() } });
}
