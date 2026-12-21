import type { BuilderCatalog, FillerLevel, Shape } from "./catalog";
import { MAX_STEMS_PER_COLOUR, type Design, type Pin } from "./design";
import type { PricedDesign } from "./price";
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
 * The customer dragged one flower. Every flower now drawn is held where it is, so nothing
 * else jumps, and the dragged one goes where it was dropped (kept inside the bouquet), in
 * front of the others so it never hides behind them.
 */
export function moveFlower(d: Design, heads: readonly PlacedHead[], key: string, x: number, y: number): Design {
  if (!heads.some((h) => h.key === key)) return d;
  const [px, py] = nearestInside(d.shape, x, y, HAND_ROOM);
  // Earlier drops keep their order but are renumbered 1, 2, 3..., so the numbers stay small in the link.
  const raised = heads.filter((h) => h.z > 0 && h.key !== key).sort((a, b) => a.z - b.z);
  const rank = new Map(raised.map((h, i) => [h.key, i + 1]));
  const top = raised.length + 1;
  const pins = Object.fromEntries(heads.map((h): [string, Pin] => {
    const z = rank.get(h.key);
    return [h.key, z ? [Math.round(h.x), Math.round(h.y), z] : [Math.round(h.x), Math.round(h.y)]];
  }));
  return { ...d, pins: { ...pins, [key]: [Math.round(px), Math.round(py), top] } };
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
  const lines = priced.lines.slice(1).map((l) => `- ${l.label}${l.qty > 1 && !l.label.includes(" x") ? ` x${l.qty}` : ""}: ${money(l.amount)}`);
  return [
    "Hello Sanguine, I designed a bouquet on your website:",
    "",
    `Shape: ${SHAPE_WORDS[d.shape]}`,
    ...lines,
    `- Wrap: ${wrap?.name ?? d.wrap}, ribbon: ${ribbon?.name ?? d.ribbon}`,
    `- ${priced.lines[0]?.label ?? "Making"}: ${money(priced.lines[0]?.amount ?? 0)}`,
    "",
    `Total: ${money(priced.total)} (${priced.stems} stems)`,
    "",
    `My design: ${link}`,
  ].join("\n");
}
