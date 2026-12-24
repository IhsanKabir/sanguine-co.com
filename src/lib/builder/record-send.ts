import { cookies } from "next/headers";
import { db, schema } from "@/lib/db";
import { readBuilderCatalog } from "@/lib/builder/catalog-store";
import { designFromParams, designToParams } from "@/lib/builder/design";
import { priceDesign } from "@/lib/builder/price";
import { isFormRateLimited } from "@/lib/request-guard";
import { STAFF_COOKIE } from "@/lib/staff";

/** A design link is a few hundred characters (up to about 6,000 with every flower placed by hand). */
export const MAX_QUERY_LENGTH = 8000;

/**
 * Records that a customer sent a bouquet design on WhatsApp (Admin, Bouquet builder, Designs
 * sent), from POST /api/builder-send. The design is read again from its link and priced here with the live price list, so
 * a stored total can never be made up by the browser. The row keeps no contact details, browser
 * or cookie: only the design, its total and when it was sent. Like the pre-order form, one network
 * is counted at most 20 times an hour (lib/request-guard.ts keeps its own counter rows), so a
 * script cannot flood Admin. Never throws: sending on WhatsApp must work even if this fails.
 */
export async function recordBuilderSend(query: string, locale: string): Promise<void> {
  if (typeof query !== "string" || query.length === 0 || query.length > MAX_QUERY_LENGTH) return;
  try {
    const catalog = await readBuilderCatalog();
    const design = designFromParams(new URLSearchParams(query), catalog);
    const priced = priceDesign(catalog, design);
    if (priced.stems === 0) return;
    if (await isFormRateLimited("builder_send")) return;
    const isStaff = (await cookies()).get(STAFF_COOKIE)?.value === "1";
    await db.insert(schema.events).values({
      type: "builder_send",
      path: "/build",
      isStaff,
      payload: {
        design: new URLSearchParams(designToParams(design)).toString().replace(/%2C/g, ","),
        total: priced.total,
        stems: priced.stems,
        shape: design.shape,
        locale: locale === "bn" ? "bn" : "en",
        ready: priced.problems.length === 0,
      },
    });
  } catch (err) {
    console.error("[builder] could not record a sent design", err);
  }
}
