/**
 * Text for search results (titles and meta descriptions). Pure module, checked by
 * scripts/check-seo-text.ts.
 *
 * Owner, 6 Dec 2026: organic reach for the site. Titles said only the product name ("Red Roses
 * Bouquet · Sanguine", "Flowers · Sanguine"), never what people search for ("flower delivery in
 * Dhaka"), and descriptions were the whole product text with no price.
 */
import { priceDisplay, type PriceFields } from "@/lib/pricing";

/** Search engines show about 155 characters of a description. */
export const DESCRIPTION_MAX = 155;

/** Joins sentences into one description and cuts it at a word boundary within `max`. */
export function fitDescription(parts: readonly string[], max: number = DESCRIPTION_MAX): string {
  const text = parts.map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const atSpace = cut.lastIndexOf(" ");
  return `${(atSpace > max * 0.6 ? cut.slice(0, atSpace) : cut).replace(/[\s,;:.]+$/, "")}…`;
}

/** The lowest price a shop can honestly say "from": one prices and range floors; quotes skipped. */
export function lowestPrice(items: readonly PriceFields[]): number | null {
  let low: number | null = null;
  for (const p of items) {
    const d = priceDisplay(p);
    const v = d.kind === "fixed" ? d.amountBdt : d.kind === "estimate" ? d.minBdt : null;
    if (v !== null && v > 0 && (low === null || v < low)) low = v;
  }
  return low;
}
