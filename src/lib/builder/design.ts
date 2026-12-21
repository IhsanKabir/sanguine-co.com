import { FILLER_LEVELS, SHAPES, colourIsOn, type BuilderCatalog, type FillerLevel, type Shape } from "./catalog";

/** One customer's bouquet: the shape, stems per colour, filler levels, wrap, ribbon and extras. */
export interface Design {
  shape: Shape;
  stems: Record<string, number>;
  fillers: Record<string, FillerLevel>;
  wrap: string;
  ribbon: string;
  extras: Record<string, number>;
}

export const MAX_STEMS_PER_COLOUR = 200;

const firstOn = <T extends { id: string; available: boolean }>(items: T[]): string =>
  items.find((i) => i.available)?.id ?? items[0]?.id ?? "";

/** The starting point: classic shape, no flowers, the first wrap and ribbon that are on. */
export function emptyDesign(catalog: BuilderCatalog): Design {
  return { shape: "classic", stems: {}, fillers: {}, wrap: firstOn(catalog.wraps), ribbon: firstOn(catalog.ribbons), extras: {} };
}

const pairs = (m: Record<string, string | number>) =>
  Object.entries(m).filter(([, v]) => v !== 0).map(([k, v]) => `${k}.${v}`).join(",");

/**
 * The design as short address parameters, so any bouquet can be shared or reopened:
 * ?s=dome&f=rose-red.17,lily-white.2&b=babys-breath.light&w=black-gold&r=gold&x=keychain.1
 */
export function designToParams(d: Design): Record<string, string> {
  const out: Record<string, string> = { s: d.shape };
  const f = pairs(d.stems); if (f) out.f = f;
  const b = pairs(d.fillers); if (b) out.b = b;
  out.w = d.wrap;
  out.r = d.ribbon;
  const x = pairs(d.extras); if (x) out.x = x;
  return out;
}

/** Splits "a.1,b.2" into [id, value] pairs, skipping anything malformed. */
function readPairs(raw: string | null): [string, string][] {
  if (!raw) return [];
  return raw.split(",").slice(0, 100).flatMap((part) => {
    const dot = part.lastIndexOf(".");
    if (dot <= 0) return [];
    const id = part.slice(0, dot);
    return /^[a-z0-9-]{1,60}$/.test(id) ? [[id, part.slice(dot + 1)] as [string, string]] : [];
  });
}

const count = (raw: string, max: number): number | null => {
  if (!/^\d{1,4}$/.test(raw)) return null;
  const n = Math.min(Number(raw), max);
  return n > 0 ? n : null;
};

/**
 * Reads a design from the page address. Anything unknown, switched off or out of range is
 * dropped, so an old or edited link always opens something the shop can make.
 */
export function designFromParams(params: URLSearchParams, catalog: BuilderCatalog): Design {
  const start = emptyDesign(catalog);
  const shape = params.get("s");
  const stems: Record<string, number> = {};
  for (const [id, raw] of readPairs(params.get("f"))) {
    const n = count(raw, MAX_STEMS_PER_COLOUR);
    if (n !== null && colourIsOn(catalog, id)) stems[id] = n;
  }
  const fillers: Record<string, FillerLevel> = {};
  for (const [id, raw] of readPairs(params.get("b"))) {
    if (catalog.fillers.some((f) => f.id === id && f.available) && (FILLER_LEVELS as readonly string[]).includes(raw)) {
      fillers[id] = raw as FillerLevel;
    }
  }
  const extras: Record<string, number> = {};
  for (const [id, raw] of readPairs(params.get("x"))) {
    const extra = catalog.extras.find((e) => e.id === id && e.available);
    const group = extra && catalog.extraGroups.find((g) => g.id === extra.group);
    const n = group ? count(raw, group.max) : null;
    if (n !== null) extras[id] = n;
  }
  const pick = (raw: string | null, items: { id: string; available: boolean }[], fallback: string) =>
    raw && items.some((i) => i.id === raw && i.available) ? raw : fallback;
  return {
    shape: (SHAPES as readonly string[]).includes(shape ?? "") ? (shape as Shape) : start.shape,
    stems,
    fillers,
    wrap: pick(params.get("w"), catalog.wraps, start.wrap),
    ribbon: pick(params.get("r"), catalog.ribbons, start.ribbon),
    extras,
  };
}
