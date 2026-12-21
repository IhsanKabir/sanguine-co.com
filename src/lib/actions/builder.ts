"use server";

import { revalidateTag } from "next/cache";
import { requirePermission } from "@/lib/auth-utils";
import { catalogOverridesSchema, type CatalogOverrides } from "@/lib/builder/catalog";
import { BUILDER_CATALOG_TAG, writeCatalogOverrides } from "@/lib/builder/catalog-store";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Saves the bouquet builder's prices, switched-off items and stem limits (Admin, Bouquet
 * builder). The whole set is replaced: the page always sends everything it shows.
 */
export async function saveBuilderPrices(input: CatalogOverrides): Promise<Result> {
  await requirePermission("products");
  const parsed = catalogOverridesSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: first?.message?.startsWith("The fewest")
      ? first.message
      : "Every price must be a whole number of taka, and every flower at least ৳1 a stem." };
  }
  try {
    await writeCatalogOverrides(parsed.data);
    revalidateTag(BUILDER_CATALOG_TAG);
    return { ok: true };
  } catch (err) {
    console.error("[builder] could not save the price list", err);
    return { ok: false, error: "Could not save just now. Please try again in a moment." };
  }
}
