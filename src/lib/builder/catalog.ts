import { z } from "zod";

/**
 * The bouquet builder's price list (sanguine-co.com/build). Flowers, pictures and colours live
 * here in code; the owner's prices, switched-off items and stem limits are saved in Admin as
 * small overrides (site_settings.bouquet_builder), so a flower added in code later still shows
 * even after prices were saved. Prices are the owner's, 20 Dec 2026, ending off-round.
 */
export const BUILDER_CATALOG_KEY = "bouquet_builder";

export const SHAPES = ["classic", "dome", "heart"] as const;
export type Shape = (typeof SHAPES)[number];

export const FILLER_LEVELS = ["light", "medium", "full"] as const;
export type FillerLevel = (typeof FILLER_LEVELS)[number];

/** How big a head is drawn, which also decides placement order (large first). */
export type HeadSize = "small" | "medium" | "large" | "spike";

/** One flower with one price per stem, like "Rose". Its colours are listed separately. */
export interface FlowerKind {
  id: string;
  name: string;
  pricePerStem: number;
  /** Fewest stems of this flower in one bouquet, all colours together (standard roses: 10). */
  minStems: number;
  size: HeadSize;
  /** Shown under the name, e.g. why premium roses exist. */
  note?: string;
  /** Open blooms drawn for one stem (a lily stem carries 3 or more, plus buds). Default 1. */
  blooms?: number;
  /**
   * Bouquet prices by stem count, wrap and making included, the same as the ready bouquets
   * (owner, 21 Dec: 12 roses ৳990 in the builder too). When set, this flower is priced from the
   * ladder instead of per stem, and the separate making charge is not added.
   */
  ladder?: LadderStep[];
  available: boolean;
}

/** One colour of a flower, with its cut-out picture. */
export interface FlowerColour {
  id: string;
  kind: string;
  label: string;
  /** Cut-out under /public (the list and drag picture). */
  image: string;
  /** Other heads of the same flower, real and each different: stems are drawn from these so a bouquet is not one picture repeated. */
  variants?: string[];
  /** Where the picture comes from: the owner's own photo, or a free photo site. */
  source: "own" | "pexels" | "unsplash";
  available: boolean;
}

export interface LadderStep { stems: number; price: number }

export interface Filler {
  id: string;
  name: string;
  levels: { id: FillerLevel; price: number }[];
  available: boolean;
}

export interface Wrap {
  id: string;
  name: string;
  /** Paper colour and an optional second colour (gold edge, print). */
  colour: string;
  accent?: string;
  /** Added to the making charge; 0 for the usual papers. */
  price: number;
  available: boolean;
}

export interface Ribbon {
  id: string;
  name: string;
  colour: string;
  available: boolean;
}

/** Extras priced together: the first one costs prices[0], the second prices[1], and so on. */
export interface ExtraGroup {
  id: string;
  name: string;
  prices: number[];
  max: number;
}

export interface Extra {
  id: string;
  group: string;
  name: string;
  /** Cut-out from the owner's own photo, drawn in the bouquet picture; drawn by hand when missing. */
  image?: string;
  available: boolean;
}

export interface StemLimits { min: number; max: number }

export interface BuilderCatalog {
  /** Wrap, ribbon, packing and making, once per bouquet. */
  baseFee: number;
  kinds: FlowerKind[];
  colours: FlowerColour[];
  fillers: Filler[];
  wraps: Wrap[];
  ribbons: Ribbon[];
  extraGroups: ExtraGroup[];
  extras: Extra[];
  limits: Record<Shape, StemLimits>;
}

const IMG = "/builder/flowers";
const colour = (kind: string, id: string, label: string, source: FlowerColour["source"], image = id): FlowerColour => ({
  id, kind, label, image: `${IMG}/${image}.webp`, source, available: true,
});

export const DEFAULT_BUILDER_CATALOG: BuilderCatalog = {
  baseFee: 895,
  kinds: [
    { id: "rose", name: "Rose", pricePerStem: 45, minStems: 10, size: "small", note: "From 10 stems, wrap and making included", available: true,
      ladder: [{ stems: 12, price: 990 }, { stems: 25, price: 1500 }, { stems: 50, price: 2950 }, { stems: 100, price: 5000 }] },
    { id: "premium-rose", name: "Premium rose", pricePerStem: 315, minStems: 1, size: "small", note: "Imported, larger heads, any number", available: true },
    { id: "lily", name: "Lily", pricePerStem: 995, minStems: 1, size: "large", blooms: 3, available: true,
      note: "Each stem has 3 or more blooms, plus buds; wrap and making included",
      // Owner, 21 Dec: one stem ৳1,250 like the ready Single Lily; each more stem at the stem price (৳995).
      ladder: [{ stems: 1, price: 1250 }, { stems: 2, price: 2245 }] },
    { id: "gerbera", name: "Gerbera", pricePerStem: 75, minStems: 1, size: "medium", available: true },
    { id: "sunflower", name: "Sunflower", pricePerStem: 315, minStems: 1, size: "medium", available: true },
    { id: "gladiolus", name: "Gladiolus", pricePerStem: 265, minStems: 1, size: "spike", available: true },
    { id: "carnation", name: "Carnation", pricePerStem: 595, minStems: 1, size: "small", available: true },
    { id: "lisianthus", name: "Lisianthus", pricePerStem: 595, minStems: 1, size: "small", available: true },
    { id: "orchid", name: "Orchid", pricePerStem: 595, minStems: 1, size: "medium", available: true },
  ],
  colours: [
    { ...colour("rose", "rose-red", "Red", "own"), variants: Array.from({ length: 8 }, (_, i) => `${IMG}/rose-red/v${i + 1}.webp`) },
    colour("rose", "rose-pink", "Pink", "pexels"),
    colour("rose", "rose-blush", "Blush", "pexels"),
    colour("rose", "rose-white", "White", "pexels"),
    colour("rose", "rose-peach", "Peach", "pexels"),
    colour("rose", "rose-yellow", "Yellow", "pexels"),
    colour("premium-rose", "premium-rose-red", "Red", "own", "rose-red"),
    colour("premium-rose", "premium-rose-pink", "Pink", "pexels", "rose-pink"),
    colour("premium-rose", "premium-rose-blush", "Blush", "pexels", "rose-blush"),
    colour("premium-rose", "premium-rose-white", "White", "pexels", "rose-white"),
    colour("premium-rose", "premium-rose-peach", "Peach", "pexels", "rose-peach"),
    colour("premium-rose", "premium-rose-yellow", "Yellow", "pexels", "rose-yellow"),
    colour("lily", "lily-white", "White", "own"),
    colour("lily", "lily-pink", "Pink", "own"),
    colour("lily", "lily-stargazer", "Stargazer", "unsplash"),
    colour("lily", "lily-blush", "Light pink", "pexels"),
    colour("lily", "lily-orange", "Orange", "unsplash"),
    colour("gerbera", "gerbera-orange", "Orange", "own"),
    colour("gerbera", "gerbera-red", "Red", "pexels"),
    colour("gerbera", "gerbera-salmon", "Salmon pink", "pexels"),
    colour("gerbera", "gerbera-white", "White", "pexels"),
    colour("gerbera", "gerbera-yellow", "Yellow", "unsplash"),
    colour("sunflower", "sunflower", "Yellow", "own"),
    colour("gladiolus", "gladiolus-pink", "Pink", "own"),
    colour("carnation", "carnation-red", "Red", "unsplash"),
    colour("carnation", "carnation-pink", "Pink", "unsplash"),
    colour("lisianthus", "lisianthus-pink", "Pink", "unsplash"),
    colour("orchid", "orchid-purple", "Purple", "pexels"),
  ],
  fillers: [
    { id: "babys-breath", name: "Baby's breath", available: true, levels: [
      { id: "light", price: 345 }, { id: "medium", price: 545 }, { id: "full", price: 695 },
    ] },
    { id: "leaves", name: "Green leaves", available: true, levels: [
      { id: "light", price: 0 }, { id: "medium", price: 0 }, { id: "full", price: 0 },
    ] },
  ],
  wraps: [
    { id: "black-matte", name: "Black matte", colour: "#1f1b22", price: 0, available: true },
    { id: "white-frosted", name: "White frosted", colour: "#f3f1ee", price: 0, available: true },
    { id: "clear-print", name: "Clear with print", colour: "#e6eff0", accent: "#9fb7bb", price: 0, available: true },
    { id: "kraft", name: "Kraft brown", colour: "#b88d5e", price: 0, available: true },
    { id: "soft-pink", name: "Soft pink", colour: "#f1c8cf", price: 0, available: true },
    { id: "lavender", name: "Lavender", colour: "#cdbbe4", price: 0, available: true },
    { id: "ivory", name: "Ivory", colour: "#f2e9d6", price: 0, available: true },
    { id: "yellow", name: "Yellow gathered", colour: "#f1d36a", price: 0, available: true },
    { id: "black-gold", name: "Black and gold", colour: "#1f1b22", accent: "#c9a24a", price: 0, available: true },
  ],
  ribbons: [
    { id: "ivory", name: "Ivory", colour: "#efe6d2", available: true },
    { id: "white", name: "White", colour: "#fbfaf8", available: true },
    { id: "red", name: "Red", colour: "#b3122e", available: true },
    { id: "pink", name: "Pink", colour: "#e89aab", available: true },
    { id: "lavender", name: "Lavender", colour: "#b9a2dc", available: true },
    { id: "violet", name: "Violet", colour: "#5b2a86", available: true },
    { id: "black", name: "Black", colour: "#141215", available: true },
    { id: "gold", name: "Gold", colour: "#c9a24a", available: true },
  ],
  extraGroups: [
    { id: "keychain", name: "Crochet keychain", prices: [315], max: 3 },
    { id: "crochet-flower", name: "Crochet flower", prices: [995, 500], max: 3 },
  ],
  extras: [
    { id: "keychain", group: "keychain", name: "Crochet keychain", image: "/builder/addons/keychain.webp", available: true },
    { id: "crochet-rose", group: "crochet-flower", name: "Crochet rose", available: true },
    { id: "crochet-sunflower", group: "crochet-flower", name: "Crochet sunflower", image: "/builder/addons/crochet-sunflower.webp", available: true },
    { id: "crochet-lily", group: "crochet-flower", name: "Crochet lily", image: "/builder/addons/crochet-lily.webp", available: true },
  ],
  limits: {
    classic: { min: 1, max: 60 },
    dome: { min: 10, max: 120 },
    heart: { min: 20, max: 120 },
  },
};

const price = z.number().int().min(0).max(100_000);
const limits = z.object({ min: z.number().int().min(1).max(500), max: z.number().int().min(1).max(500) })
  .refine((l) => l.min <= l.max, "The fewest stems cannot be more than the most.");

const ladder = z.array(z.object({ stems: z.number().int().min(1).max(500), price: price.min(1) })).min(1).max(8)
  .refine((l) => l.every((s, i) => i === 0 || (s.stems > l[i - 1].stems && s.price > l[i - 1].price)),
    "Each step needs more stems and a higher price than the one before.");

/** What Admin saves: only what the owner changes. */
export const catalogOverridesSchema = z.object({
  baseFee: price.optional(),
  stemPrices: z.record(z.string(), price.min(1)).optional(),
  fillerPrices: z.record(z.string(), z.object({ light: price, medium: price, full: price }).partial()).optional(),
  wrapPrices: z.record(z.string(), price).optional(),
  extraPrices: z.record(z.string(), z.array(price.min(1)).min(1).max(5)).optional(),
  /** Ready-bouquet price ladders by flower (roses). */
  ladders: z.record(z.string(), ladder).optional(),
  /** Ids of flowers, colours, fillers, wraps, ribbons or extras switched off. */
  off: z.array(z.string().max(60)).max(200).optional(),
  limits: z.object({ classic: limits, dome: limits, heart: limits }).partial().optional(),
});
export type CatalogOverrides = z.infer<typeof catalogOverridesSchema>;

/** A saved value that does not parse is ignored as a whole: the defaults are always safe. */
export function parseCatalogOverrides(value: unknown): CatalogOverrides {
  const parsed = catalogOverridesSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

/** The defaults with the owner's prices and switches applied. Returns a new catalogue. */
export function applyCatalogOverrides(base: BuilderCatalog, o: CatalogOverrides): BuilderCatalog {
  const off = new Set(o.off ?? []);
  const on = <T extends { id: string; available: boolean }>(item: T): T => ({ ...item, available: item.available && !off.has(item.id) });
  return {
    baseFee: o.baseFee ?? base.baseFee,
    kinds: base.kinds.map((k) => on({ ...k, pricePerStem: o.stemPrices?.[k.id] ?? k.pricePerStem, ladder: o.ladders?.[k.id] ?? k.ladder })),
    colours: base.colours.map(on),
    fillers: base.fillers.map((f) => on({
      ...f,
      levels: f.levels.map((l) => ({ ...l, price: o.fillerPrices?.[f.id]?.[l.id] ?? l.price })),
    })),
    wraps: base.wraps.map((w) => on({ ...w, price: o.wrapPrices?.[w.id] ?? w.price })),
    ribbons: base.ribbons.map(on),
    extraGroups: base.extraGroups.map((g) => ({ ...g, prices: o.extraPrices?.[g.id] ?? g.prices })),
    extras: base.extras.map(on),
    limits: { ...base.limits, ...(o.limits ?? {}) },
  };
}

/** A colour can be picked only if both it and its flower are on. */
export function colourIsOn(catalog: BuilderCatalog, colourId: string): boolean {
  const c = catalog.colours.find((x) => x.id === colourId);
  if (!c || !c.available) return false;
  return catalog.kinds.some((k) => k.id === c.kind && k.available);
}

/** Ends a worked-out price in 5, the shop's style (৳915, ৳1,225), never flat round. */
const endInFive = (v: number): number => Math.max(5, Math.round((v - 5) / 10) * 10 + 5);

/**
 * Price of n stems from a ladder: exactly the owner's price at each step, along the straight
 * line between steps, and past either end at the rate of the nearest stretch.
 */
export function ladderPrice(steps: readonly LadderStep[], n: number): number {
  const hit = steps.find((s) => s.stems === n);
  return hit ? hit.price : endInFive(ladderLine(steps, n));
}

/** The ladder's straight-line value at n stems, unrounded. */
function ladderLine(steps: readonly LadderStep[], n: number): number {
  const l = [...steps].sort((a, b) => a.stems - b.stems);
  if (l.length === 1) return (l[0].price / l[0].stems) * n;
  const i = n <= l[0].stems ? 0 : n >= l[l.length - 1].stems ? l.length - 2 : l.findIndex((s, j) => j > 0 && s.stems > n) - 1;
  const a = l[i], b = l[i + 1];
  return a.price + ((b.price - a.price) / (b.stems - a.stems)) * (n - a.stems);
}

/**
 * The share of a ladder price that is wrap and making: its line taken back to 0 stems (roses
 * about ৳519, a lily ৳255). When two ladder flowers share a bouquet, the second does not pay
 * it again.
 */
export function ladderMaking(steps: readonly LadderStep[]): number {
  return Math.max(0, ladderLine(steps, 0));
}

/** Price of n stems of a ladder flower that joins a bouquet whose making is already paid. */
export function ladderAddOn(steps: readonly LadderStep[], n: number): number {
  return endInFive(ladderPrice(steps, n) - ladderMaking(steps));
}
