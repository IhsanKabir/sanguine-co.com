import type { BuilderCatalog, FillerLevel, HeadSize, Shape } from "./catalog";
import { designToParams, livePins, type Design } from "./design";

/**
 * Where every flower head of a design goes in the drawing. Pure and seeded by the design
 * itself, so the same design always draws the same bouquet (on the page, in the shared
 * picture and in Admin). Coordinates are in a 520 x 820 box centred on the flowers at (0, 0).
 */

export interface PlacedHead {
  /** "rose-red.3": the colour and which stem of it, the key a moved flower is saved under. */
  key: string;
  colourId: string;
  image: string;
  x: number;
  y: number;
  /** Drawn width; spikes (gladiolus) are drawn twice as tall as wide. */
  w: number;
  size: HeadSize;
  rotate: number;
  /** Open blooms on this stem (lilies: 3), drawn as one cluster that moves together. */
  blooms: number;
  /** Drawing order: 0 for placed flowers; flowers dropped by hand count up and sit in front. */
  z: number;
}

export interface FillerSprig { x: number; y: number; scale: number; seed: number }

export interface BouquetLayout {
  shape: Shape;
  heads: PlacedHead[];
  /** True when the customer has moved flowers by hand. */
  pinned: boolean;
  /**
   * How big the whole bouquet is drawn: small for a few stems, full size from about 22
   * blooms, a little larger past that. Flowers keep about the same size on screen.
   */
  scale: number;
  babysBreath: FillerSprig[];
  leaves: FillerLevel | null;
  seed: number;
}

/** Most heads drawn: past this the picture is already full and phones slow down. */
export const MAX_DRAWN_HEADS = 120;

const BASE_WIDTH: Record<HeadSize, number> = { small: 84, medium: 100, large: 118, spike: 64 };
const PLACE_ORDER: Record<HeadSize, number> = { large: 0, spike: 1, medium: 2, small: 3 };
const SPRIGS: Record<FillerLevel, number> = { light: 4, medium: 8, full: 13 };

/** Small fast seeded random numbers (same as the studio samples). */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** A stable number from text (FNV-1a), used as the drawing's seed. */
export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Is (x, y) inside the area the heads may fill for this shape? */
export function insideShape(shape: Shape, x: number, y: number): boolean {
  if (shape === "dome") return x * x + y * y < 128 * 128;
  if (shape === "classic") return (x * x) / (120 * 120) + ((y + 30) * (y + 30)) / (125 * 125) < 1;
  const X = x / 128, Y = -(y + 10) / 128;
  return Math.pow(X * X + Y * Y - 1, 3) - X * X * Y * Y * Y < 0;
}

/** Where the flowers' area is centred, a point inside every shape. */
const CENTRE: [number, number] = [0, -20];

/**
 * The point itself when it is inside the shape, else the nearest point inside on the line
 * back to the centre: a flower dragged off the edge stops at the edge. `room` above 1 widens
 * the shape (a hand-placed flower may sit further out than the automatic ones).
 */
export function nearestInside(shape: Shape, x: number, y: number, room = 1): [number, number] {
  const inside = (px: number, py: number) => insideShape(shape, px / room, py / room);
  if (inside(x, y)) return [x, y];
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (inside(CENTRE[0] + (x - CENTRE[0]) * mid, CENTRE[1] + (y - CENTRE[1]) * mid)) lo = mid; else hi = mid;
  }
  return [CENTRE[0] + (x - CENTRE[0]) * lo * 0.97, CENTRE[1] + (y - CENTRE[1]) * lo * 0.97];
}

/**
 * n points spread inside the shape: each goes where it is farthest from those already placed,
 * counting `fixed` (flowers moved by hand) as already placed.
 */
export function spreadPoints(shape: Shape, n: number, seed: number, fixed: readonly (readonly [number, number])[] = []): [number, number][] {
  const r = rng(seed);
  const pts: [number, number][] = [];
  const taken: (readonly [number, number])[] = [...fixed];
  const tries = n > 60 ? 160 : 320;
  for (let k = 0; k < n; k++) {
    // A bouquet of one stem goes in the middle, not in a corner of the wrap. Only then: with
    // more stems the first point decides all the others, and saved links must not reshuffle.
    if (n === 1 && taken.length === 0) {
      pts.push([0, CENTRE[1]]);
      break;
    }
    let best: [number, number] = [0, 0];
    let bestD = -1;
    for (let t = 0; t < tries; t++) {
      const x = (r() - 0.5) * 360, y = (r() - 0.5) * 340;
      if (!insideShape(shape, x, y)) continue;
      let d = 1e9;
      for (const p of taken) d = Math.min(d, (p[0] - x) ** 2 + (p[1] - y) ** 2);
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
    pts.push(best);
    taken.push(best);
  }
  return pts;
}

/**
 * Baby's breath sprigs around the bouquet's edge, spread evenly, drawn in front of the
 * flowers' rims: the white halo a florist gives a bouquet, never spilling past the wrap.
 */
function sprigsAround(shape: Shape, n: number, seed: number): FillerSprig[] {
  const r = rng(seed ^ 0x5bd1e995);
  const taken: [number, number][] = [];
  const nearEdge = (x: number, y: number) => insideShape(shape, x * 0.95, y * 0.95) && !insideShape(shape, x * 1.32, (y + 20) * 1.32 - 20);
  return Array.from({ length: n }, (_, i) => {
    let best: [number, number] = [0, -150], bestD = -1;
    for (let t = 0; t < 80; t++) {
      const x = (r() - 0.5) * 300, y = (r() - 0.5) * 320 - 20;
      if (!nearEdge(x, y)) continue;
      let dd = 1e9;
      for (const p of taken) dd = Math.min(dd, (p[0] - x) ** 2 + (p[1] - y) ** 2);
      if (dd > bestD) { bestD = dd; best = [x, y]; }
    }
    taken.push(best);
    return { x: Math.round(best[0]), y: Math.round(best[1]), scale: 0.75 + r() * 0.3, seed: seed + i };
  });
}

/** Blooms at which the bouquet is drawn full size. */
const FULL_AT = 22;
/** The bouquet grows with its blooms between these sizes. */
const SCALE_MIN = 0.62, SCALE_MAX = 1.08;

/** The bouquet's drawn size for this many blooms. */
export const bouquetScale = (blooms: number): number =>
  Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.sqrt(Math.max(blooms, 1) / FULL_AT)));

/**
 * Head size in the layout's own units. Up to full size the whole bouquet is drawn smaller
 * instead, so a head looks the same on screen; past it, heads shrink so 100 roses still read
 * as roses, not a blur.
 */
const density = (blooms: number, scale: number) => Math.max(0.5, Math.min(1 / scale, Math.sqrt(FULL_AT / Math.max(blooms, 1))));

/**
 * The drawing's plan. Flowers moved by hand stay where they were put; the others are spread
 * around them. The seed is the shape and flowers only, so fillers, wrap, ribbon,
 * extras and moved flowers never reshuffle the rest.
 */
export function layoutDesign(catalog: BuilderCatalog, d: Design): BouquetLayout {
  // Only the shape and the flowers decide where flowers go: choosing baby's breath, leaves,
  // a wrap, a ribbon or an extra never moves a flower.
  const seed = hashText(new URLSearchParams(designToParams({ ...d, fillers: {}, extras: {}, wrap: "", ribbon: "", pins: {} })).toString());
  const r = rng(seed ^ 0x9e3779b9);
  const sizeOf = new Map(catalog.kinds.map((k) => [k.id, k.size] as const));
  const bloomsOf = new Map(catalog.kinds.map((k) => [k.id, k.blooms ?? 1] as const));

  // One entry per stem, large heads first so they spread evenly before the small ones fill in.
  const stems = catalog.colours
    .filter((c) => (d.stems[c.id] ?? 0) > 0)
    .flatMap((c) => Array.from({ length: d.stems[c.id] }, (_, n) => ({
      c, key: `${c.id}.${n}`, size: sizeOf.get(c.kind) ?? "small", blooms: Math.max(1, bloomsOf.get(c.kind) ?? 1),
    })))
    .sort((a, b) => PLACE_ORDER[a.size] - PLACE_ORDER[b.size])
    .slice(0, MAX_DRAWN_HEADS);

  const pins = livePins(d);
  const pinnedPts = stems.flatMap((s) => (pins[s.key] ? [[pins[s.key][0], pins[s.key][1]] as const] : []));
  const free = spreadPoints(d.shape, stems.length - pinnedPts.length, seed, pinnedPts);
  let nextFree = 0;
  const pts = stems.map((s) => pins[s.key] ?? free[nextFree++]);
  const zOf = (key: string) => pins[key]?.[2] ?? 0;
  const blooms = stems.reduce((n, s) => n + s.blooms, 0);
  const scale = bouquetScale(blooms);
  const k = density(blooms, scale);
  const heads: PlacedHead[] = stems.map(({ c, key, size, blooms }, i) => ({
    key,
    colourId: c.id,
    // Each stem keeps its own head (by its key), so moving or adding flowers never swaps a picture.
    image: c.variants?.length ? c.variants[hashText(key) % c.variants.length] : c.image,
    x: Math.round(pts[i][0] * 10) / 10,
    y: Math.round(pts[i][1] * 10) / 10,
    w: Math.round(BASE_WIDTH[size] * k * (0.9 + r() * 0.16) * (blooms > 1 ? 0.98 : 1)),
    size,
    rotate: size === "spike" ? Math.round((pts[i][0] / 6) + (r() - 0.5) * 10) : Math.round((r() - 0.5) * 50),
    blooms,
    z: zOf(key),
  }));
  // Drawn back (top) to front (bottom), so lower heads overlap the ones behind; flowers the
  // customer dropped come after, the last one dropped in front of everything.
  heads.sort((a, b) => a.z - b.z || a.y - b.y);

  const level = d.fillers["babys-breath"];
  const babysBreath: FillerSprig[] = level ? sprigsAround(d.shape, SPRIGS[level], seed) : [];

  return { shape: d.shape, heads, pinned: pinnedPts.length > 0, scale, babysBreath, leaves: d.fillers.leaves ?? null, seed };
}
