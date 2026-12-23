import { SHAPES, colourIsOn, ladderAddOn, ladderMaking, ladderPrice, type BuilderCatalog, type FlowerKind } from "./catalog";
import type { Design } from "./design";

export interface PriceLine {
  label: string;
  qty: number;
  amount: number;
  /** The label already says how many ("Roses, 6 red, 6 pink"), so no "x12" after it. */
  counted?: boolean;
}

export interface PricedDesign {
  lines: PriceLine[];
  stems: number;
  total: number;
  /** Plain sentences for the customer; the design cannot be sent while any remain. */
  problems: string[];
  /** True when a ladder-priced flower (roses) already carries the wrap and making. */
  makingIncluded: boolean;
}

/** The label of the making line, so the summary can find it. */
export const MAKING_LABEL = "Wrap, ribbon, packing and making";

/** Total for n extras of one group: prices[0] for the first, prices[1] for the second, the last repeats. */
export function extraGroupTotal(prices: number[], n: number): number {
  let total = 0;
  for (let i = 0; i < n; i++) total += prices[Math.min(i, prices.length - 1)] ?? 0;
  return total;
}

const SHAPE_NAMES = { classic: "classic", dome: "round dome", heart: "flat heart" } as const;
/** As the shape buttons say them. */
const SHAPE_TITLES = { classic: "Classic", dome: "Round dome", heart: "Flat heart" } as const;

const plural = (k: FlowerKind): string => (k.name.endsWith("y") ? `${k.name.slice(0, -1)}ies` : `${k.name}s`);

/** Of the ladder flowers in a design, the one whose price carries the wrap and making. */
function makingCarrier(catalog: BuilderCatalog, d: Design): FlowerKind | undefined {
  const inDesign = catalog.kinds.filter((k) => k.available && k.ladder
    && catalog.colours.some((c) => c.kind === k.id && colourIsOn(catalog, c.id) && (d.stems[c.id] ?? 0) > 0));
  return inDesign.sort((a, b) => ladderMaking(b.ladder!) - ladderMaking(a.ladder!))[0];
}

/** Flower lines, grouped by flower so its minimum counts all colours together. */
function flowerLines(catalog: BuilderCatalog, d: Design, problems: string[]): { lines: PriceLine[]; stems: number; laddered: boolean } {
  const lines: PriceLine[] = [];
  let stems = 0;
  let skipped = false;
  let laddered = false;
  for (const kind of catalog.kinds) {
    const picked = catalog.colours.filter((c) => c.kind === kind.id && (d.stems[c.id] ?? 0) > 0);
    if (picked.length === 0) continue;
    if (!kind.available) { skipped = true; continue; }
    let kindStems = 0;
    const parts: string[] = [];
    for (const c of picked) {
      if (!colourIsOn(catalog, c.id)) { skipped = true; continue; }
      const qty = d.stems[c.id];
      kindStems += qty;
      if (kind.ladder) parts.push(`${qty} ${c.label.toLowerCase()}`);
      else lines.push({ label: `${kind.name}, ${c.label.toLowerCase()}`, qty, amount: qty * kind.pricePerStem });
    }
    // Ladder flowers (roses, lilies) are one line at the ready-bouquet price for all their stems.
    // The one with the largest making share carries the making; any other joins at its add-on price.
    if (kind.ladder && kindStems > 0) {
      const carrier = makingCarrier(catalog, d)?.id === kind.id;
      laddered = true;
      lines.push(carrier
        ? { label: `${plural(kind)}, ${parts.join(", ")} (wrap and making included)`, qty: kindStems, amount: ladderPrice(kind.ladder, kindStems), counted: true }
        : { label: `${plural(kind)}, ${parts.join(", ")}`, qty: kindStems, amount: ladderAddOn(kind.ladder, kindStems), counted: true });
    }
    if (kindStems > 0 && kindStems < kind.minStems) {
      problems.push(`${kind.name}s need at least ${kind.minStems} stems in one bouquet: add ${kind.minStems - kindStems} more, or choose another flower.`);
    }
    stems += kindStems;
  }
  const known = new Set(catalog.colours.map((c) => c.id));
  if (skipped || Object.keys(d.stems).some((id) => !known.has(id) && d.stems[id] > 0)) {
    problems.push("Some flowers in this design are not available just now and were left out.");
  }
  return { lines, stems, laddered };
}

/** Every line of the bouquet's price, the total and anything that stops it being sent. */
export function priceDesign(catalog: BuilderCatalog, d: Design): PricedDesign {
  const problems: string[] = [];
  const { lines, stems, laddered } = flowerLines(catalog, d, problems);

  for (const f of catalog.fillers) {
    const level = d.fillers[f.id];
    if (!level || !f.available) continue;
    const amount = f.levels.find((l) => l.id === level)?.price ?? 0;
    lines.push({ label: `${f.name} (${level})`, qty: 1, amount });
  }

  const wrap = catalog.wraps.find((w) => w.id === d.wrap && w.available);
  if (wrap && wrap.price > 0) lines.push({ label: `${wrap.name} wrap`, qty: 1, amount: wrap.price });

  for (const g of catalog.extraGroups) {
    const picked = catalog.extras.filter((e) => e.group === g.id && e.available && (d.extras[e.id] ?? 0) > 0);
    const n = Math.min(picked.reduce((s, e) => s + d.extras[e.id], 0), g.max);
    if (n === 0) continue;
    lines.push({ label: picked.map((e) => (d.extras[e.id] > 1 ? `${e.name} x${d.extras[e.id]}` : e.name)).join(", "), qty: n, amount: extraGroupTotal(g.prices, n) });
  }

  if (stems === 0) {
    problems.unshift("Add at least one flower.");
    return { lines, stems, total: 0, problems, makingIncluded: laddered };
  }
  const limit = catalog.limits[d.shape];
  if (stems < limit.min) problems.push(`A ${SHAPE_NAMES[d.shape]} bouquet needs at least ${limit.min} stems.`);
  if (stems > limit.max) {
    // Point to a shape that takes this many (100 roses are on the rose ladder; a classic holds fewer).
    const roomier = SHAPES.find((sh) => sh !== d.shape && stems >= catalog.limits[sh].min && stems <= catalog.limits[sh].max);
    const hint = roomier ? `: choose ${SHAPE_TITLES[roomier]} for more` : "";
    problems.push(`A ${SHAPE_NAMES[d.shape]} bouquet holds at most ${limit.max} stems${hint}.`);
  }

  const all = laddered ? lines : [{ label: MAKING_LABEL, qty: 1, amount: catalog.baseFee }, ...lines];
  return { lines: all, stems, total: all.reduce((s, l) => s + l.amount, 0), problems, makingIncluded: laddered };
}
