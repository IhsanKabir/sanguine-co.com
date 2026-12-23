import type { Design } from "@/lib/builder/design";
import { useLayoutEffect, useRef } from "react";
import { rng, type BouquetLayout, type PlacedHead } from "@/lib/builder/layout";
import { fitView, viewBoxAttr } from "@/lib/builder/view";
import { CrochetFlowers, headsCentreY, headsToDraw, Keychains, type DragProps, type SketchProps } from "./BouquetSketch";

/**
 * The customer's bouquet on a photographed wrap: a real paper bouquet (free Pexels photo,
 * tinted per wrap), the real flower cut-outs set into its opening, baby's breath and a satin
 * bow lifted from the shop's own photos. It takes the same props and uses the same flower
 * coordinates as BouquetSketchFromLayout, so dragging works the same on either.
 */

const IMG = "/builder/wraps";
/**
 * The wrap photo in its own pixels: size, where the flowers' (0, 0) sits, pixels per flower unit.
 * (0, 0) sits low enough that the lowest flowers of every shape stay above the front rim.
 */
const PHOTO = { w: 1453, h: 2109, ox: 739, oy: 783, s: 3.7 };
/** The front rim of the paper, left to right, traced on the photo by hand: flowers are hidden below it. */
const RIM = [[0, 740], [105, 775], [240, 900], [380, 1034], [550, 1130], [775, 1195], [1050, 1163], [1220, 1060], [1292, 986], [1389, 759], [1453, 640]];
/** Flowers may lean this far (photo pixels) over the rim before the paper hides them, so a flower put low is still seen and grabbed. */
const RIM_OVERLAP = 37;
const ABOVE_RIM = `M-600 -2000 L${PHOTO.w + 600} -2000 L${PHOTO.w + 600} ${640 + RIM_OVERLAP} `
  + [...RIM].reverse().map(([x, y]) => `L${x} ${y + RIM_OVERLAP}`).join(" ") + ` L-600 ${740 + RIM_OVERLAP} Z`;
/** The bow in photo pixels, its knot on the wrap's neck. */
const BOW = { x: 650, y: 1455, w: 329, h: 663 };
/** The bow's knot: on the wrap's neck in the photo, and in flower units (keychains hang from it). */
const NECK_Y = 1545;
const KNOT_Y = Math.round((NECK_Y - PHOTO.oy) / PHOTO.s);
/** Keychains hang on short chains beside the bow, clear of the paper's widest part. */
const KEYCHAIN_SPOTS = [{ x: 96, y: KNOT_Y + 92, rot: -8 }, { x: -96, y: KNOT_Y + 92, rot: 8 }, { x: 118, y: KNOT_Y + 8, rot: -4 }];
/** A dome is a rounder, wider bouquet: its wrap is drawn this much wider. */
const DOME_WIDTH = 1.12;

const GYP = ["gyp-1", "gyp-3", "gyp-4"];
const RING_LEAVES = { light: 5, medium: 9, full: 14 } as const;
/** Every nth flower gets a cloud of baby's breath beside it, on top of the sprigs around the edge. */
const GYP_EVERY = { light: 2, medium: 1, full: 1 } as const;
/** Back, middle and front flowers: the ones further back a little darker. */
const DEPTH_LIGHT = [0.82, 0.92, 1];
/** Flowers above these heights count as back and middle rows. */
const BACK_ROW_Y = -90, MIDDLE_ROW_Y = 0;
/** Flowers drawn larger than the plain drawing's and packed close, so the bouquet looks full, as real ones do. */
const HEAD_GROW = 1.12;

/** Photo pixels to flower units (`kx` widens the wrap for a dome). */
const photoToUnits = (kx: number) => `scale(${kx},1) scale(${(1 / PHOTO.s).toFixed(5)}) translate(${-PHOTO.ox},${-PHOTO.oy})`;

/** How far a flower sits from the bouquet's middle, 0 at the centre to about 1 at its rim. */
const RIM_DISTANCE = 150;
const fromMiddle = (h: PlacedHead) => Math.min(1.2, Math.hypot(h.x, h.y + 20) / RIM_DISTANCE);
/** Back rows and the rim of the dome sit a little darker, so the bouquet looks rounded, not flat. */
const depthOf = (h: PlacedHead) => (fromMiddle(h) > 0.82 || h.y < BACK_ROW_Y ? 0 : h.y < MIDDLE_ROW_Y ? 1 : 2);
/** Flowers toward the rim are drawn a little smaller, as they turn away on a real dome. */
const domeSize = (h: PlacedHead) => 1 - 0.14 * Math.min(1, fromMiddle(h)) ** 2;

function leafPath(len: number) {
  const w = len * 0.28;
  return `M0 0 C ${w} ${-len * 0.25} ${w * 0.9} ${-len * 0.75} 0 ${-len} C ${-w * 0.9} ${-len * 0.75} ${-w} ${-len * 0.25} 0 0 Z`;
}

function Leaf({ len, fill }: { len: number; fill: string }) {
  return (
    <g>
      <path d={leafPath(len)} fill={fill} />
      <path d={`M0 0 Q ${len * 0.04} ${-len * 0.5} 0 ${-len * 0.95}`} stroke="#bcd49a" strokeWidth={0.6} strokeOpacity={0.45} fill="none" />
    </g>
  );
}

/** One bloom of a many-bloom stem, turned and sized so the three never look like copies. */
const LILY_BLOOMS = [
  { x: -0.47, y: -0.32, size: 0.76, rot: -30, turn: 1 },
  { x: 0.45, y: -0.28, size: 0.86, rot: 24, turn: -0.8 },
  { x: 0, y: 0.1, size: 1.04, rot: 6, turn: 1 },
];

function Bloom({ href, x, y, size, rot, turn }: { href: string; x: number; y: number; size: number; rot: number; turn: number }) {
  return (
    <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${rot}) scale(${turn},1)`}>
      <image href={href} x={-size / 2} y={-size / 2} width={size} height={size} preserveAspectRatio="xMidYMid meet" />
    </g>
  );
}

function PhotoHead({ h, leaf, lifted, leaving, held, onPointerDown }: { h: PlacedHead; leaf: [string, string]; lifted?: boolean; leaving?: boolean; held?: boolean; onPointerDown?: DragProps["onHeadPointerDown"] }) {
  const w = h.w * HEAD_GROW * domeSize(h);
  let body;
  if (h.blooms > 1) {
    const spots = LILY_BLOOMS.slice(-Math.min(h.blooms, LILY_BLOOMS.length));
    body = (
      <>
        <path d={`M0 ${w * 0.4} C ${-w * 0.5} ${w * 0.2} ${-w * 0.75} ${-w * 0.1} ${-w * 0.9} ${-w * 0.35} C ${-w * 0.55} ${-w * 0.05} ${-w * 0.3} ${w * 0.2} 0 ${w * 0.4} Z`} fill={leaf[1]} />
        <path d={`M0 ${w * 0.4} C ${w * 0.5} ${w * 0.25} ${w * 0.7} 0 ${w * 0.85} ${-w * 0.25} C ${w * 0.5} 0 ${w * 0.3} ${w * 0.25} 0 ${w * 0.4} Z`} fill={leaf[0]} />
        {spots.map((b, i) => <Bloom key={i} href={h.image} x={b.x * w} y={b.y * w} size={b.size * w} rot={b.rot} turn={b.turn} />)}
      </>
    );
  } else if (h.size === "spike") {
    body = <image href={h.image} x={-w / 2} y={-w * 2.2 * 0.8} width={w} height={w * 2.2} preserveAspectRatio="xMidYMid meet" />;
  } else {
    body = <image href={h.image} x={-w / 2} y={-w / 2} width={w} height={w} preserveAspectRatio="xMidYMid meet" />;
  }
  return (
    // Placed by CSS transform, so useFlowerMotion can glide it from where it was.
    <g style={{ transform: `translate(${h.x}px, ${h.y}px) rotate(${h.rotate}deg)${lifted ? " scale(1.1)" : ""}` }} data-key={h.key}
      className={["bld-head", lifted ? (leaving ? "is-lifted is-leaving" : "is-lifted") : ""].filter(Boolean).join(" ")}
      opacity={held ? 0 : undefined} onPointerDown={onPointerDown ? (e) => onPointerDown(h.key, e) : undefined}>
      {/* Grows in its own spot when added (the outer group carries the position). */}
      <g className="bld-bloom">{body}</g>
    </g>
  );
}

/**
 * Flowers in three fixed layers (back, middle, front; one shared filter each, cheap on phones) plus the
 * flowers dropped by hand, in front in the order they were dropped. Fixed layers keep each flower's
 * element in place when the bouquet changes, so it can glide instead of jumping.
 */
function headLayers(heads: PlacedHead[]): { key: string; depth: number; heads: PlacedHead[] }[] {
  const placed = heads.filter((h) => h.z === 0);
  return [
    ...[0, 1, 2].map((d) => ({ key: `d${d}`, depth: d, heads: placed.filter((h) => depthOf(h) === d) })),
    { key: "hand", depth: 2, heads: heads.filter((h) => h.z > 0) },
  ];
}

/**
 * A soft shadow and a leaf or two under each flower, and the green leaves around the edge if
 * chosen. The flower being dragged takes its leaves away and every other leaf keeps its place;
 * the shadows stay put (blurred, so redrawing them on pickup would stall a slow phone).
 */
function Greenery({ layout, skip, leaf, softFilter }: { layout: BouquetLayout; skip?: string; leaf: [string, string]; softFilter: string }) {
  const r = rng(layout.seed + 11);
  const ring = layout.leaves ? RING_LEAVES[layout.leaves] : 0;
  const ringAngles = Array.from({ length: ring }, (_, i) => -150 + (i * 300) / Math.max(ring - 1, 1) + (r() - 0.5) * 12);
  const leaves = layout.heads.flatMap((h) => [0, 1].map((k) => ({
    head: h.key, k, len: h.w * 0.5, x: h.x + (r() - 0.5) * h.w * 0.6, y: h.y + (r() - 0.5) * h.w * 0.5, rot: Math.round(r() * 360), tone: (k + (r() > 0.5 ? 1 : 0)) % 2,
  })));
  return (
    <g pointerEvents="none">
      <g filter={softFilter}>{layout.heads.map((h) => <circle key={h.key} cx={h.x} cy={h.y + 8} r={h.w * 0.42} fill="#0e0b0c" fillOpacity={0.55} />)}</g>
      {ringAngles.map((a, i) => <g key={`ring${i}`} transform={`translate(0,-20) rotate(${a.toFixed(1)}) translate(0,-112)`}><Leaf len={62} fill={leaf[i % 2]} /></g>)}
      {leaves.filter((l) => l.head !== skip).map((l) => (
        <g key={`${l.head}-${l.k}`} transform={`translate(${l.x.toFixed(1)},${l.y.toFixed(1)}) rotate(${l.rot})`}><Leaf len={l.len} fill={leaf[l.tone]} /></g>
      ))}
    </g>
  );
}

/**
 * Real baby's breath: the sprigs around the edge plus a cloud beside every nth flower. A cloud
 * beside the flower being dragged goes with it; the others keep their place.
 */
function BabysBreathClouds({ layout, design, skip }: { layout: BouquetLayout; design: Design; skip?: string }) {
  const level = design.fillers["babys-breath"];
  if (!level) return null;
  const r = rng(layout.seed + 23);
  const beside = layout.heads.filter((_, i) => i % GYP_EVERY[level] === 0).map((h) => ({ head: h.key, x: h.x + (r() - 0.5) * h.w, y: h.y + (r() - 0.3) * h.w * 0.7, scale: 1 }));
  const extra = level === "full" ? layout.heads.filter((_, i) => i % 2 === 1).map((h) => ({ head: h.key, x: h.x + (r() - 0.5) * h.w * 1.2, y: h.y - h.w * 0.35, scale: 0.8 })) : [];
  const clouds = [...layout.babysBreath.map((g) => ({ ...g, head: "" })), ...beside, ...extra].map((g, i) => ({
    ...g, i, size: (78 + r() * 34) * g.scale, turn: Math.round((r() - 0.5) * 80),   // larger now they peek from behind the flowers
  }));
  return (
    <g pointerEvents="none">
      {clouds.filter((g) => !skip || g.head !== skip).map(({ i, x, y, size, turn }) => (
        <image key={i} href={`${IMG}/${GYP[i % GYP.length]}.webp`} x={x - size / 2} y={y - size / 2} width={size} height={size}
          preserveAspectRatio="xMidYMid meet" transform={`rotate(${turn} ${x} ${y})`} opacity={0.96} />
      ))}
    </g>
  );
}

/** Glide and bloom timings (a little slower than a tap, so the change reads). */
const GLIDE_MS = 520, BLOOM_MS = 460, EASE = "cubic-bezier(.2, .8, .2, 1)";

/**
 * Movement, after every change to the bouquet: a flower that moved glides from where it was, a new flower blooms in,
 * and the flower a finger just dropped (settleKey) stays where it was let go. Works from remembered positions (FLIP),
 * so it does not matter that a flower's element may be re-created when it changes layer.
 */
function useFlowerMotion(root: React.RefObject<SVGGElement | null>, layout: BouquetLayout, settleKey: string | null): void {
  const last = useRef<Map<string, string> | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const before = last.current;
    const now = new Map<string, string>();
    el.querySelectorAll<SVGGElement>(".bld-head[data-key]").forEach((head) => {
      if (head.closest("[data-follows-finger]")) return;
      const key = head.dataset.key ?? "";
      const to = head.style.transform;
      now.set(key, to);
      if (calm || !before) return;                 // first drawing: no motion
      const from = before.get(key);
      if (from === undefined) {
        head.querySelector(".bld-bloom")?.animate([{ opacity: 0, transform: "scale(.55)" }, { opacity: 1, transform: "scale(1)" }], { duration: BLOOM_MS, easing: EASE });
      } else if (from !== to && key !== settleKey) {
        head.animate([{ transform: from }, { transform: to }], { duration: GLIDE_MS, easing: EASE });
      }
    });
    last.current = now;
  }, [root, layout, settleKey]);
}

export function PhotoSketchFromLayout({ layout, catalog, design, idPrefix, className, title, svgRef, dragging, onHeadPointerDown, settleKey }: SketchProps & DragProps & { layout: BouquetLayout; /** The flower just dropped by a finger: it lands at once, no glide. */ settleKey?: string | null }) {
  const id = (s: string) => `${idPrefix}-${s}`;
  // Every wrap and ribbon in the catalogue has its photo (scripts/check-builder.ts checks the files).
  const wrap = (catalog.wraps.find((w) => w.id === design.wrap) ?? catalog.wraps[0]).id;
  const bow = (catalog.ribbons.find((r) => r.id === design.ribbon) ?? catalog.ribbons[0]).id;
  const kx = layout.shape === "dome" ? DOME_WIDTH : 1;
  const leaf: [string, string] = [`url(#${id("leaf0")})`, `url(#${id("leaf1")})`];
  const lifted = dragging ? headsToDraw(layout.heads, dragging).find((h) => h.key === dragging.key) : undefined;
  const motionRoot = useRef<SVGGElement>(null);
  useFlowerMotion(motionRoot, layout, settleKey ?? null);

  return (
    <svg ref={svgRef} viewBox={viewBoxAttr(fitView(layout.scale, headsCentreY(layout.scale), kx, layout.heads.some((h) => h.size === "spike")))} className={className} role="img" aria-label={title ?? "A preview of your bouquet"} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id={id("above")} clipPathUnits="userSpaceOnUse"><path d={ABOVE_RIM} transform={photoToUnits(kx)} /></clipPath>
        <linearGradient id={id("leaf0")} x1="0" y1="0" x2="1" y2="-1"><stop offset="0" stopColor="#16301a" /><stop offset=".6" stopColor="#2f5a2a" /><stop offset="1" stopColor="#4f7d36" /></linearGradient>
        <linearGradient id={id("leaf1")} x1="0" y1="0" x2="1" y2="-1"><stop offset="0" stopColor="#22451f" /><stop offset=".6" stopColor="#4c7f36" /><stop offset="1" stopColor="#79a557" /></linearGradient>
        {DEPTH_LIGHT.map((b, i) => (
          <filter key={b} id={id(`d${i}`)} x="-30%" y="-30%" width="160%" height="160%">
            <feMorphology in="SourceAlpha" operator="erode" radius=".45" result="er" />
            <feComposite in="SourceGraphic" in2="er" operator="in" result="clean" />
            <feColorMatrix in="clean" type="matrix" values={`${b} 0 0 0 0 0 ${b} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`} result="lit" />
            <feDropShadow in="lit" dx="1.5" dy="4" stdDeviation={3.5 + i} floodColor="#120610" floodOpacity=".5" />
          </filter>
        ))}
        <filter id={id("soft")} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
        <filter id={id("bowshadow")}><feDropShadow dx="3" dy="6" stdDeviation="5" floodColor="#120610" floodOpacity=".4" /></filter>
      </defs>
      <g ref={motionRoot} transform={`translate(0,${headsCentreY(layout.scale)}) scale(${layout.scale.toFixed(3)})`}>
        <g transform={photoToUnits(kx)} pointerEvents="none"><image href={`${IMG}/${wrap}.webp`} width={PHOTO.w} height={PHOTO.h} /></g>
        <g clipPath={`url(#${id("above")})`}>
          <Greenery layout={layout} skip={lifted?.key} leaf={leaf} softFilter={`url(#${id("soft")})`} />
          {/* The flower being dragged stays here, unseen: it is the element the finger touched, and a
              phone keeps sending that touch to the drawing only while the element is still on the page. */}
          {/* Baby's breath sits behind and between the flowers, as in a real bouquet, not on top of them. */}
          <BabysBreathClouds layout={layout} design={design} skip={lifted?.key} />
          {headLayers(layout.heads).map((layer) => (
            <g key={layer.key} filter={`url(#${id(`d${layer.depth}`)})`}>
              {layer.heads.map((h) => <PhotoHead key={h.key} h={h} leaf={leaf} held={h.key === lifted?.key} onPointerDown={onHeadPointerDown} />)}
            </g>
          ))}
        </g>
        <g pointerEvents="none"><CrochetFlowers catalog={catalog} design={design} stems={false} /></g>
        <g transform={photoToUnits(1)} pointerEvents="none">
          <image href={`${IMG}/bow-${bow}.webp`} x={BOW.x} y={BOW.y} width={BOW.w} height={BOW.h} filter={`url(#${id("bowshadow")})`} />
        </g>
        <g pointerEvents="none"><Keychains catalog={catalog} design={design} knotY={KNOT_Y} spots={KEYCHAIN_SPOTS} /></g>
        {lifted && (
          <g filter={`url(#${id("d2")})`} pointerEvents="none" data-follows-finger="">
            <PhotoHead h={lifted} leaf={leaf} lifted leaving={!!dragging?.out} />
          </g>
        )}
      </g>
    </svg>
  );
}
