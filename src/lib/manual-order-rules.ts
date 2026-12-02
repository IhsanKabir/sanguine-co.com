/**
 * Rules for orders typed into Admin by hand (a WhatsApp chat, a call). Pure module, used by the
 * manual order action and the form, and checked by scripts/check-manual-order.ts.
 *
 * Bouquets are made to order: there is no shelf stock to check or take, and the price is the
 * one agreed in the chat. Before this, the form refused a bouquet unless its stock was raised
 * by hand first (owner's first order, 2 Dec 2026).
 */

export const ORDER_SOURCES = ["whatsapp", "facebook", "instagram", "phone", "walk_in", "website", "other"] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

export const ORDER_SOURCE_LABELS: Record<OrderSource, string> = {
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  instagram: "Instagram",
  phone: "Phone call",
  walk_in: "In person",
  website: "Website",
  other: "Other",
};

export interface StockRuleProduct {
  stock: number;
  preorderOnly: boolean;
  preorderEnabled: boolean;
}

/** Made for the order (a bouquet, or a sold-out piece open for pre-order): no stock to count. */
export function isMadeToOrder(p: StockRuleProduct): boolean {
  return p.preorderOnly || (p.preorderEnabled && p.stock <= 0);
}

export interface PriceRuleProduct {
  priceBdt: number;
  priceMinBdt?: number | null;
  priceMaxBdt?: number | null;
}

/**
 * The unit price of a manual line. A stock piece always sells at its shop price (a typed price
 * is ignored, as on the storefront). A made-to-order piece sells at the price agreed in the
 * chat; without one, at its single shop price; with a range and no agreed price, null, and the
 * form must ask for it.
 */
export function manualUnitPrice(p: PriceRuleProduct, madeToOrder: boolean, agreedBdt: number | null | undefined): number | null {
  if (!madeToOrder) return p.priceBdt;
  if (agreedBdt !== null && agreedBdt !== undefined && agreedBdt > 0) return agreedBdt;
  if (p.priceBdt > 0) return p.priceBdt;
  const lo = p.priceMinBdt ?? null;
  const hi = p.priceMaxBdt ?? null;
  if (lo !== null && lo > 0 && lo === hi) return lo;
  return null;
}

export type ManualTotals =
  | { ok: true; collectBdt: number; depositPaidBdt: number }
  | { ok: false; error: string };

/**
 * What the rider collects: subtotal plus delivery, less the deposit already paid by bKash.
 * Stored as orders.total_bdt (the courier collects it) and orders.deposit_paid_bdt (revenue
 * counts both), the same split as a storefront pre-order.
 */
export function manualTotals(subtotalBdt: number, shippingBdt: number, depositPaidBdt: number): ManualTotals {
  const gross = subtotalBdt + shippingBdt;
  if (!Number.isInteger(depositPaidBdt) || depositPaidBdt < 0) return { ok: false, error: "The deposit must be 0 or more." };
  if (depositPaidBdt > gross) return { ok: false, error: "The deposit is more than the order total." };
  return { ok: true, collectBdt: gross - depositPaidBdt, depositPaidBdt };
}

/** The order's notes, led by where it came from: "[manual · WhatsApp] style 3". */
export function sourceNote(source: OrderSource, notes: string | null | undefined): string {
  const head = `[manual · ${ORDER_SOURCE_LABELS[source]}]`;
  const body = notes?.trim();
  return body ? `${head} ${body}` : head;
}

/**
 * On cancel, does this line's stock go back? Yes when the order took it: a stock-log row
 * (reason "order") for the product in this order, or, for orders older than the log, any piece
 * that is not made to order. A made-to-order line with no log row took nothing (a bouquet in a
 * manual order), so putting it back would invent stock.
 */
export function restockOnCancel(
  productId: string,
  loggedProductIds: ReadonlySet<string>,
  product: StockRuleProduct | null,
): boolean {
  if (loggedProductIds.has(productId)) return true;
  if (!product) return true;
  return !isMadeToOrder(product);
}
