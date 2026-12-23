import { colourIsOn, type BuilderCatalog, type FlowerColour } from "./catalog";
import type { Design } from "./design";

/**
 * The bouquet drawing's frame (its SVG viewBox), fitted to the bouquet so it fills the box on
 * screen instead of sitting small in the middle. Drag and drop read the frame from the page
 * (getScreenCTM), so changing it never moves a flower.
 */

export interface ViewBox { x: number; y: number; w: number; h: number }

/**
 * How far a photo bouquet reaches from its flowers' centre, in flower units before scaling:
 * sideways (wrap edge), up (flowers above the paper; gladiolus spikes reach higher), and down
 * (the bow's tails and the keychains).
 */
export const BOUQUET_EXTENT = { halfWidth: 205, top: -250, spikeTop: -310, bottom: 368 } as const;

/** A small bouquet is framed as if this big, so it still reads as small next to a full one. */
const MIN_FRAMED_SCALE = 0.78;
const MARGIN = 8;

/**
 * The frame for a bouquet drawn at `scale` whose flowers' centre sits at `centreY`; `widen`
 * is the wrap's extra width (a dome is wider) and `hasSpike` whether a gladiolus reaches up.
 */
export function fitView(scale: number, centreY: number, widen = 1, hasSpike = false): ViewBox {
  const top = hasSpike ? BOUQUET_EXTENT.spikeTop : BOUQUET_EXTENT.top;
  const framed = Math.max(scale, MIN_FRAMED_SCALE);
  const w = 2 * BOUQUET_EXTENT.halfWidth * widen * framed + 2 * MARGIN;
  const h = (BOUQUET_EXTENT.bottom - top) * framed + 2 * MARGIN;
  const middle = centreY + (scale * (top + BOUQUET_EXTENT.bottom)) / 2;
  return { x: -w / 2, y: middle - h / 2, w, h };
}

export const viewBoxAttr = (v: ViewBox): string => [v.x, v.y, v.w, v.h].map((n) => n.toFixed(1)).join(" ");

// Full screen: the flower row and the background tint.


/** The row of flowers under the big bouquet: those in it first (most stems first), then the rest on sale in catalogue order. */
export function quickPicks(catalog: BuilderCatalog, d: Design): FlowerColour[] {
  const onSale = catalog.colours.filter((c) => colourIsOn(catalog, c.id));
  const inIt = onSale.filter((c) => (d.stems[c.id] ?? 0) > 0).sort((a, b) => (d.stems[b.id] ?? 0) - (d.stems[a.id] ?? 0));
  return [...inIt, ...onSale.filter((c) => !inIt.includes(c))];
}

export const CREAM_TINT = "#fdf8ec";

/** Soft backgrounds, by the colour word at the end of a flower colour's id (rose-red, gerbera-salmon, sunflower). */
const TINTS: Record<string, string> = {
  red: "#f7dede", pink: "#fbe3ec", blush: "#f8e8e4", white: "#eef1ea", peach: "#fde6d6", salmon: "#fde4d8",
  orange: "#fde5cf", yellow: "#fbf1cb", sunflower: "#fbf1cb", purple: "#ece4f6", stargazer: "#fbe3ec", coral: "#fde1da",
};

/** A soft tint of the bouquet's main colour (the colour with most stems), cream when empty or unknown. */
export function bouquetTint(catalog: BuilderCatalog, d: Design): string {
  const top = catalog.colours.reduce<FlowerColour | null>((best, c) => ((d.stems[c.id] ?? 0) > (best ? d.stems[best.id] ?? 0 : 0) ? c : best), null);
  if (!top) return CREAM_TINT;
  return TINTS[top.id.split("-").pop() ?? ""] ?? CREAM_TINT;
}
