import type { BuilderCatalog, FillerLevel, Shape } from "./catalog";
import { MAX_STEMS_PER_COLOUR, readPinKey, type Design, type Pin } from "./design";
import { MAKING_LABEL, type PricedDesign } from "./price";
import { nearestInside, type PlacedHead } from "./layout";

/**
 * Small, pure changes to a design, one per button on the builder page. Each returns a new
 * design and leaves the old one alone, so the page can keep earlier designs for Undo.
 */

const SHAPE_WORDS: Record<Shape, string> = { classic: "Classic", dome: "Round dome", heart: "Flat heart" };

const without = <T,>(m: Record<string, T>, id: string): Record<string, T> =>
  Object.fromEntries(Object.entries(m).filter(([k]) => k !== id));

/** Stems of one flower, all colours together. */
export function kindStems(catalog: BuilderCatalog, d: Design, kindId: string): number {
  return catalog.colours.filter((c) => c.kind === kindId).reduce((s, c) => s + (d.stems[c.id] ?? 0), 0);
}

/**
 * One tap of plus (dir 1) or minus (dir -1) on a flower colour. The first plus on a flower
 * with a minimum (standard roses: 10) adds the whole minimum at once, so nobody taps ten times.
 */
export function stepStems(catalog: BuilderCatalog, d: Design, colourId: string, dir: 1 | -1): Design {
  const colour = catalog.colours.find((c) => c.id === colourId);
  const kind = colour && catalog.kinds.find((k) => k.id === colour.kind);
  if (!colour || !kind) return d;
  const now = d.stems[colourId] ?? 0;
  const jump = dir === 1 && kindStems(catalog, d, kind.id) === 0 ? Math.max(1, kind.minStems) : 1;
  const next = Math.min(MAX_STEMS_PER_COLOUR, Math.max(0, now + dir * jump));
  if (next === now) return d;
  return { ...d, stems: next === 0 ? without(d.stems, colourId) : { ...d.stems, [colourId]: next } };
}

/** A new shape starts its placement afresh: flowers moved inside a dome may not fit a heart. */
export function setShape(d: Design, shape: Shape): Design {
  return d.shape === shape ? d : { ...d, shape, pins: {} };
}

/**
 * Every flower now drawn held where it is (so nothing jumps when one is moved, added or taken
 * away), with the order of earlier drops kept but renumbered 1, 2, 3 so the link stays short.
 * Returns the pins and the next number up, for the flower that goes on top.
 */
function holdAll(heads: readonly PlacedHead[], except?: string): { pins: Record<string, Pin>; top: number } {
  const raised = heads.filter((h) => h.z > 0 && h.key !== except).sort((a, b) => a.z - b.z);
  const rank = new Map(raised.map((h, i) => [h.key, i + 1]));
  const pins = Object.fromEntries(heads.filter((h) => h.key !== except).map((h): [string, Pin] => {
    const z = rank.get(h.key);
    return [h.key, z ? [Math.round(h.x), Math.round(h.y), z] : [Math.round(h.x), Math.round(h.y)]];
  }));
  return { pins, top: raised.length + 1 };
}

/** A point a hand-placed flower may take: inside the bouquet, with a little extra room. */
function handSpot(d: Design, x: number, y: number, top: number): Pin {
  const [px, py] = nearestInside(d.shape, x, y, HAND_ROOM);
  return [Math.round(px), Math.round(py), top];
}

/**
 * The customer dragged one flower. Every flower now drawn is held where it is, so nothing
 * else jumps, and the dragged one goes where it was dropped (kept inside the bouquet), in
 * front of the others so it never hides behind them.
 */
export function moveFlower(d: Design, heads: readonly PlacedHead[], key: string, x: number, y: number): Design {
  if (!heads.some((h) => h.key === key)) return d;
  const { pins, top } = holdAll(heads, key);
  return { ...d, pins: { ...pins, [key]: handSpot(d, x, y, top) } };
}

/**
 * A flower dragged from the list into the bouquet: one more stem of that colour, standing
 * where it was dropped. (The first rose brings the 10-stem minimum; the rest are placed around.)
 */
export function addFlowerAt(catalog: BuilderCatalog, d: Design, heads: readonly PlacedHead[], colourId: string, x: number, y: number): Design {
  const next = stepStems(catalog, d, colourId, 1);
  if (next === d) return d;
  const { pins, top } = holdAll(heads);
  return { ...next, pins: { ...pins, [`${colourId}.${d.stems[colourId] ?? 0}`]: handSpot(d, x, y, top) } };
}

/**
 * A flower dragged out of the bouquet: that very stem goes, the stems after it in its colour
 * move down one number, and every other flower stays where it is.
 */
export function removeFlower(d: Design, heads: readonly PlacedHead[], key: string): Design {
  const k = readPinKey(key);
  const count = k ? d.stems[k.colourId] ?? 0 : 0;
  if (!k || k.n >= count) return d;
  const { pins } = holdAll(heads, key);
  const renumbered = Object.fromEntries(Object.entries(pins).map(([pk, pin]): [string, Pin] => {
    const p = readPinKey(pk);
    return p && p.colourId === k.colourId && p.n > k.n ? [`${k.colourId}.${p.n - 1}`, pin] : [pk, pin];
  }));
  const stems = count - 1 === 0 ? without(d.stems, k.colourId) : { ...d.stems, [k.colourId]: count - 1 };
  return { ...d, stems, pins: renumbered };
}

/** How much further out than the automatic layout a flower may be put by hand (a quarter). */
const HAND_ROOM = 1.25;

/** Back to the drawing placing every flower itself. */
export function arrangeForMe(d: Design): Design {
  return Object.keys(d.pins).length === 0 ? d : { ...d, pins: {} };
}

export function setWrap(d: Design, wrap: string): Design {
  return d.wrap === wrap ? d : { ...d, wrap };
}

export function setRibbon(d: Design, ribbon: string): Design {
  return d.ribbon === ribbon ? d : { ...d, ribbon };
}

/** A filler level, or null for none. */
export function setFiller(d: Design, fillerId: string, level: FillerLevel | null): Design {
  if ((d.fillers[fillerId] ?? null) === level) return d;
  return { ...d, fillers: level === null ? without(d.fillers, fillerId) : { ...d.fillers, [fillerId]: level } };
}

/** How many extras of one group are in the design. */
export function groupCount(catalog: BuilderCatalog, d: Design, groupId: string): number {
  return catalog.extras.filter((e) => e.group === groupId).reduce((s, e) => s + (d.extras[e.id] ?? 0), 0);
}

/** Plus or minus on an extra; a group never goes over its most (3 keychains, 3 crochet flowers). */
export function stepExtra(catalog: BuilderCatalog, d: Design, extraId: string, dir: 1 | -1): Design {
  const extra = catalog.extras.find((e) => e.id === extraId);
  const group = extra && catalog.extraGroups.find((g) => g.id === extra.group);
  if (!extra || !group) return d;
  if (dir === 1 && groupCount(catalog, d, group.id) >= group.max) return d;
  const now = d.extras[extraId] ?? 0;
  const next = Math.max(0, now + dir);
  if (next === now) return d;
  return { ...d, extras: next === 0 ? without(d.extras, extraId) : { ...d.extras, [extraId]: next } };
}

/** The design in plain English for WhatsApp, with the link that reopens it. */
export function designSummary(catalog: BuilderCatalog, d: Design, priced: PricedDesign, link: string, money: (n: number) => string): string {
  const wrap = catalog.wraps.find((w) => w.id === d.wrap);
  const ribbon = catalog.ribbons.find((r) => r.id === d.ribbon);
  const making = priced.lines.find((l) => l.label === MAKING_LABEL);
  const lines = priced.lines.filter((l) => l !== making)
    .map((l) => `- ${l.label}${l.qty > 1 && !l.counted && !l.label.includes(" x") ? ` x${l.qty}` : ""}: ${l.amount === 0 ? "free" : money(l.amount)}`);
  return [
    "Hello Sanguine, I designed a bouquet on your website:",
    "",
    `Shape: ${SHAPE_WORDS[d.shape]}`,
    ...lines,
    `- Wrap: ${wrap?.name ?? d.wrap}, ribbon: ${ribbon?.name ?? d.ribbon}`,
    ...(making ? [`- ${making.label}: ${money(making.amount)}`] : []),
    "",
    `Total: ${money(priced.total)} (${priced.stems} stems)`,
    "",
    `My design: ${link}`,
  ].join("\n");
}
