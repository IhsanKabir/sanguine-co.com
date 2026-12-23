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
