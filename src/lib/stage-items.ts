import { cutoutFor, type Cutout } from "@/lib/cutouts";
import { isDhakaOnlySegment } from "@/lib/delivery-scope";
import { priceDisplay, priceDisplayText, type PriceFields } from "@/lib/pricing";
import { displayName } from "@/lib/product-name";

/** One product as the shop's stage shows it (components/storefront/Stage.tsx). Plain data. */
export interface StageItem {
  id: string;
  slug: string;
  name: string;
  /** The price line; pre-order-only pieces add "Made to order" (stageMeta). */
  meta: string;
  /** The cut-out, when there is one; otherwise the first photo stands in, shown round. */
  cutout: Cutout | null;
  photo: string | null;
  colors: string[];
  sizes: string[];
  /** Pre-order is open, so the panel offers the form in place. */
  canPreorder: boolean;
  /** Flowers: delivered in Dhaka only (same-day line and fixed city). */
  dhakaOnly: boolean;
  /** Pieces picked in Admin as "Complete the look" for this one. */
  lookIds: string[];
  /** Its category's name, for pages that mix categories (search, wishlist). */
  segmentName?: string;
}

type Product = Parameters<typeof priceDisplay>[0] & {
  id: string;
  slug: string;
  name: string;
  nameBn: string | null;
  segmentId: string | null;
  colors: unknown;
  sizes: unknown;
  preorderEnabled: boolean | null;
  preorderOnly: boolean | null;
  lookProductIds: unknown;
};

interface Labels {
  madeToOrder: string;
  priceOnQuote: string;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/**
 * The line under a panel's name. A made-to-order piece with a price shows it before "Made to
 * order" (owner, 25 Nov and 3 Dec 2026: prices visible, they sell; the shop showed none).
 */
export function stageMeta(p: PriceFields, labels: Labels, locale: string): string {
  const display = priceDisplay(p);
  const price = display.kind === "quote" ? null : priceDisplayText(display, locale === "bn" ? "bn" : "en");
  if (!p.preorderOnly) return price ?? labels.priceOnQuote;
  return price ? `${price} · ${labels.madeToOrder}` : labels.madeToOrder;
}

export function toStageItems(
  products: readonly Product[],
  opts: {
    locale: string;
    uploaded: Readonly<Record<string, Cutout>>;
    photos: ReadonlyMap<string, { url: string }>;
    labels: Labels;
    /** Category names by id: set on pages that mix categories, so each panel names its own. */
    segmentNames?: ReadonlyMap<string, string>;
  },
): StageItem[] {
  const bn = opts.locale === "bn";
  return products.map((p) => {
    return {
      id: p.id,
      slug: p.slug,
      name: (bn && p.nameBn) || displayName(p.name),
      meta: stageMeta(p, opts.labels, opts.locale),
      cutout: cutoutFor(p, opts.uploaded),
      photo: opts.photos.get(p.id)?.url ?? null,
      colors: strings(p.colors),
      sizes: strings(p.sizes),
      canPreorder: !!p.preorderEnabled,
      dhakaOnly: isDhakaOnlySegment(p.segmentId),
      lookIds: strings(p.lookProductIds),
      segmentName: (p.segmentId && opts.segmentNames?.get(p.segmentId)) || undefined,
    };
  });
}
