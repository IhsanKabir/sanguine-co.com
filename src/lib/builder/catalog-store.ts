import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db, schema } from "../db";
import {
  BUILDER_CATALOG_KEY,
  DEFAULT_BUILDER_CATALOG,
  applyCatalogOverrides,
  parseCatalogOverrides,
  type BuilderCatalog,
  type CatalogOverrides,
} from "./catalog";

/** Cleared by every save in Admin, so a new price shows on the builder at once. */
export const BUILDER_CATALOG_TAG = "bouquet-builder";

/** The owner's saved prices and switches (site_settings.bouquet_builder); {} when none yet. */
export async function readCatalogOverrides(): Promise<CatalogOverrides> {
  const [row] = await db.select().from(schema.siteSettings)
    .where(eq(schema.siteSettings.key, BUILDER_CATALOG_KEY)).limit(1);
  return parseCatalogOverrides(row?.value);
}

export async function writeCatalogOverrides(next: CatalogOverrides): Promise<void> {
  await db.insert(schema.siteSettings).values({ key: BUILDER_CATALOG_KEY, value: next })
    .onConflictDoUpdate({ target: schema.siteSettings.key, set: { value: next, updatedAt: new Date() } });
}

/**
 * The live price list for the builder page, cached for up to a minute. If the database cannot
 * be read the defaults are used, so the page still opens; the request is re-priced on send.
 */
export const readBuilderCatalog = unstable_cache(async (): Promise<BuilderCatalog> => {
  try {
    return applyCatalogOverrides(DEFAULT_BUILDER_CATALOG, await readCatalogOverrides());
  } catch (err) {
    console.error("[builder] could not read the price list, using the defaults", err);
    return DEFAULT_BUILDER_CATALOG;
  }
}, ["bouquet-builder"], { revalidate: 60, tags: [BUILDER_CATALOG_TAG] });
