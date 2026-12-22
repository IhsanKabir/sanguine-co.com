import type { PointerEvent as ReactPointerEvent, Ref } from "react";
import type { BuilderCatalog, Shape } from "@/lib/builder/catalog";
import type { Design } from "@/lib/builder/design";
import { layoutDesign, rng, type BouquetLayout, type PlacedHead } from "@/lib/builder/layout";

/**
 * The customer's bouquet drawn as one SVG: wrap sheets behind, a bed of leaves, filler, the
 * real flower cut-outs, then the front of the wrap and the bow. Labelled a sketch on the page:
 * the real bouquet is photographed before it leaves.
 */

interface Props {
  catalog: BuilderCatalog;
  design: Design;
  /** Unique per sketch on a page (gradient and clip ids). */
  idPrefix: string;
  className?: string;
  title?: string;
}

/** Only for the builder page, where flowers can be dragged (see MovableSketch). */
export interface DragProps {
  svgRef?: Ref<SVGSVGElement>;
  /** The flower being dragged and where it is now; drawn there, in front of the others. */
  dragging?: { key: string; x: number; y: number; out?: boolean } | null;
  onHeadPointerDown?: (key: string, e: ReactPointerEvent<SVGGElement>) => void;
}

/** The drawing's flowers sit 40 units above the box's centre (the wrap's cone is below). */
export const HEADS_OFFSET_Y = -40;

/** Where the flowers' centre sits for a bouquet drawn at this size: big ones rise a little so the bow stays in the picture. */
export function headsCentreY(scale: number): number {
  return HEADS_OFFSET_Y - Math.max(0, scale - 1) * 160;
}

/** Lighter (k > 0) or darker (k < 0) version of a #rrggbb colour. */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

const petal = (l: number, w: number, round = 0.5) => {
  const t = l * (0.75 + 0.25 * round);
  return `M0 0 C ${w} ${-l * 0.25} ${w * (0.6 + 0.4 * round)} ${-t} 0 ${-l} C ${-w * (0.6 + 0.4 * round)} ${-t} ${-w} ${-l * 0.25} 0 0 Z`;
};

const FRONT = "M-150 70 Q 0 140 150 70 L 46 360 L -46 360 Z";

const BED: Record<Shape, string> = {
  dome: "M0 -150 A 150 150 0 1 1 -0.1 -150 Z",
  classic: "M0 -175 C 150 -175 155 95 0 95 C -155 95 -150 -175 0 -175 Z",
  heart: "M0 120 C -230 -30 -140 -210 0 -112 C 140 -210 230 -30 0 120 Z",
};

function Leaf({ len, gradient }: { len: number; gradient: string }) {
  return (
    <g>
      <path d={petal(len, len * 0.22, 0.1)} fill={`url(#${gradient})`} />
      <path d={`M0 0 L0 ${-len * 0.95}`} stroke="#a9c78a" strokeWidth={1} strokeOpacity={0.6} />
    </g>
  );
}

function BabysBreath({ seed, scale }: { seed: number; scale: number }) {
  const r = rng(seed);
  const parts = [];
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 38;
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    parts.push(<path key={`s${i}`} d={`M0 0 Q ${(x * 0.4).toFixed(1)} ${(y * 0.6).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`} stroke="#8aa06a" strokeWidth={0.6} fill="none" strokeOpacity={0.7} />);
    for (let k = 0; k < 3; k++) {
      parts.push(<circle key={`d${i}-${k}`} cx={(x + (r() - 0.5) * 6).toFixed(1)} cy={(y + (r() - 0.5) * 6).toFixed(1)} r={(1.6 + r() * 1.4).toFixed(2)} fill="#fffdf6" stroke="#d9d3c4" strokeWidth={0.4} />);
    }
  }
  return <g transform={`scale(${scale.toFixed(2)})`}>{parts}</g>;
}

function Backing({ shape, paper, edge, opacity }: { shape: Shape; paper: string; edge: string; opacity: number }) {
  if (shape === "heart") {
    const h = "M0 120 C -260 -40 -150 -230 0 -120 C 150 -230 260 -40 0 120 Z";
    return <>{[-4, 4].map((a) => <path key={a} d={h} transform={`translate(0,-14) rotate(${a}) scale(1.16)`} fill={paper} fillOpacity={opacity} stroke={edge} strokeWidth={2} />)}</>;
  }
  const point = shape === "dome" ? "M-150 60 L-40 -215 L40 -215 L150 60 Z" : "M-120 80 L-30 -260 L30 -260 L120 80 Z";
  const angles = shape === "dome" ? [-70, -40, -12, 12, 40, 70, 180] : [-38, -18, 0, 18, 38];
  return <>{angles.map((a) => <path key={a} d={point} transform={`rotate(${a})`} fill={paper} fillOpacity={opacity} stroke={edge} strokeWidth={2} />)}</>;
}

/** Where the blooms of a many-bloom stem sit, as shares of the bloom width: one in front, the rest above it. */
function bloomSpots(n: number): { x: number; y: number; scale: number; rot: number }[] {
  const back = Array.from({ length: n - 1 }, (_, i) => {
    const a = ((n === 2 ? -90 : -150 + (120 * i) / (n - 2)) * Math.PI) / 180;
    return { x: Math.cos(a) * 0.5, y: Math.sin(a) * 0.5 - 0.05, scale: 0.86, rot: Math.round(Math.cos(a) * 34) };
  });
  return [...back, { x: 0, y: 0.14, scale: 1, rot: 0 }];
}

/** A closed green bud on its short stalk, as lily stems carry. */
function Bud({ x, y, len, rot }: { x: number; y: number; len: number; rot: number }) {
  return (
    <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${rot})`}>
      <path d={`M0 ${len * 0.6} L0 ${len * 1.1}`} stroke="#5f8a3a" strokeWidth={len * 0.08} />
      <ellipse rx={len * 0.16} ry={len * 0.55} fill="#a9c76f" stroke="#6f9443" strokeWidth={1.2} />
      <path d={`M0 ${-len * 0.5} L0 ${len * 0.5}`} stroke="#86a855" strokeWidth={1} strokeOpacity={0.8} />
    </g>
  );
}

function Head({ h, lifted, leaving, onPointerDown }: { h: PlacedHead; lifted?: boolean; leaving?: boolean; onPointerDown?: DragProps["onHeadPointerDown"] }) {
  const tall = h.size === "spike";
  const w = h.w, ht = tall ? w * 2.2 : w;
  const flower = h.blooms > 1
    ? (
      <>
        <Bud x={-w * 0.22} y={-w * 0.86} len={w * 0.42} rot={-18} />
        <Bud x={w * 0.3} y={-w * 0.8} len={w * 0.36} rot={22} />
        {bloomSpots(h.blooms).map((b, i) => (
          <image key={i} href={h.image} x={b.x * w - (w * b.scale) / 2} y={b.y * w - (w * b.scale) / 2} width={w * b.scale} height={w * b.scale}
            transform={b.rot ? `rotate(${b.rot} ${(b.x * w).toFixed(1)} ${(b.y * w).toFixed(1)})` : undefined} preserveAspectRatio="xMidYMid meet" />
        ))}
      </>
    )
    : <image href={h.image} x={-w / 2} y={tall ? -ht * 0.8 : -ht / 2} width={w} height={ht} preserveAspectRatio="xMidYMid meet" />;
  return (
    <g transform={`translate(${h.x},${h.y}) rotate(${h.rotate})${lifted ? " scale(1.1)" : ""}`} data-key={h.key}
      className={lifted ? (leaving ? "is-lifted is-leaving" : "is-lifted") : undefined}
      onPointerDown={onPointerDown ? (e) => onPointerDown(h.key, e) : undefined}>
      {flower}
    </g>
  );
}

/** Each extra in the design, once per piece, in the order of the catalogue. */
function piecesOf(catalog: BuilderCatalog, design: Design, group: string) {
  return catalog.extras.filter((e) => e.group === group && e.available)
    .flatMap((e) => Array.from({ length: Math.min(3, design.extras[e.id] ?? 0) }, () => e)).slice(0, 3);
}

/** A crochet rose drawn by hand (no photo of the owner's yet): rings of rounded petals in red yarn. */
function DrawnCrochetRose({ w }: { w: number }) {
  const r = w / 2;
  const ring = (n: number, dist: number, size: number, turn: number, fill: string) =>
    Array.from({ length: n }, (_, i) => {
      const a = (360 / n) * i + turn;
      return <ellipse key={`${dist}-${i}`} cx={0} cy={-dist} rx={size * 0.62} ry={size * 0.5} transform={`rotate(${a})`} fill={fill} stroke="#7d0c20" strokeWidth={1.6} />;
    });
  return (
    <g>
      <path d={`M ${-r * 0.7} ${r * 0.55} q ${-r * 0.55} ${r * 0.3} ${-r * 0.35} ${r * 0.85} q ${r * 0.45} ${-r * 0.1} ${r * 0.65} ${-r * 0.6} z`} fill="#7fa257" stroke="#5f8a3a" />
      {ring(7, r * 0.55, r * 0.75, 0, "#c0182f")}
      {ring(5, r * 0.3, r * 0.6, 30, "#a8142b")}
      <circle r={r * 0.28} fill="#8e1024" stroke="#6a0b1a" strokeWidth={1.6} />
      <path d={`M ${-r * 0.14} 0 a ${r * 0.14} ${r * 0.14} 0 1 1 ${r * 0.1} ${r * 0.1}`} fill="none" stroke="#5a0816" strokeWidth={1.8} />
    </g>
  );
}

/** Crochet flowers tucked in at the front of the bouquet, standing above the wrap's edge (stems hidden when the wrap is a photo). */
const CROCHET_SPOTS = [{ x: 92, y: 46, rot: 14 }, { x: -92, y: 46, rot: -14 }, { x: 0, y: 66, rot: 0 }];
export function CrochetFlowers({ catalog, design, stems = true }: { catalog: BuilderCatalog; design: Design; stems?: boolean }) {
  const w = 124;
  return (
    <g>
      {piecesOf(catalog, design, "crochet-flower").map((e, i) => {
        const at = CROCHET_SPOTS[i];
        return (
          <g key={`${e.id}-${i}`} transform={`translate(${at.x},${at.y}) rotate(${at.rot})`}>
            {stems && <path d={`M0 ${w * 0.3} L0 ${w * 0.9}`} stroke="#6f9443" strokeWidth={5} />}
            {e.image
              ? <image href={e.image} x={-w / 2} y={-w / 2} width={w} height={w} preserveAspectRatio="xMidYMid meet" />
              : <DrawnCrochetRose w={w * 0.8} />}
          </g>
        );
      })}
    </g>
  );
}

/** Keychains hung from the bow (its knot at knotY) on a chain, at `spots`, beside the wrap where they show at full size. */
const KEYCHAIN_SPOTS = [{ x: 122, y: 262, rot: -8 }, { x: -122, y: 262, rot: 8 }, { x: 128, y: 150, rot: -4 }];
export interface KeychainSpot { x: number; y: number; rot: number }
export function Keychains({ catalog, design, knotY = 300, spots = KEYCHAIN_SPOTS }: { catalog: BuilderCatalog; design: Design; knotY?: number; spots?: KeychainSpot[] }) {
  const w = 124;
  return (
    <g>
      {piecesOf(catalog, design, "keychain").map((e, i) => {
        const at = spots[i];
        const ringY = at.y - w * 0.5;
        return (
          <g key={`${e.id}-${i}`}>
            <path d={`M0 ${knotY} Q ${at.x * 0.5} ${ringY + 40} ${at.x} ${ringY}`} fill="none" stroke="#a8a8b0" strokeWidth={2.4} strokeDasharray="4 3" />
            <circle cx={at.x} cy={ringY} r={8} fill="none" stroke="#bdbdc6" strokeWidth={3} />
            {e.image && <image href={e.image} x={at.x - w / 2} y={ringY + 4} width={w} height={w} preserveAspectRatio="xMidYMin meet" transform={`rotate(${at.rot} ${at.x} ${ringY})`} />}
          </g>
        );
      })}
    </g>
  );
}

/** The green bed shrinks for a small bouquet, so one lily stem is not set on a big empty patch. */
const BED_CENTRE_Y = -30;
const BED_FULL_AT = 14;
function bedScale(layout: BouquetLayout): number {
  const blooms = layout.heads.reduce((n, h) => n + h.blooms, 0);
  return Math.min(1, Math.max(0.45, Math.sqrt(blooms / BED_FULL_AT)));
}

/** The flowers in drawing order, with the one being dragged moved to its pointer and to the front. */
export function headsToDraw(heads: PlacedHead[], dragging: DragProps["dragging"]): PlacedHead[] {
  if (!dragging) return heads;
  const moved = heads.find((h) => h.key === dragging.key);
  if (!moved) return heads;
  return [...heads.filter((h) => h !== moved), { ...moved, x: dragging.x, y: dragging.y }];
}

export function BouquetSketchFromLayout({ layout, catalog, design, idPrefix, className, title, svgRef, dragging, onHeadPointerDown }: Props & DragProps & { layout: BouquetLayout }) {
  const wrap = catalog.wraps.find((w) => w.id === design.wrap) ?? catalog.wraps[0];
  const ribbon = (catalog.ribbons.find((r) => r.id === design.ribbon) ?? catalog.ribbons[0]).colour;
  const paper = wrap.colour;
  const clear = wrap.id === "clear-print";
  const edge = wrap.accent ?? shade(paper, -0.18);
  const opacity = clear ? 0.55 : wrap.id === "white-frosted" ? 0.92 : 1;
  const r = rng(layout.seed + 7);
  const id = (s: string) => `${idPrefix}-${s}`;

  const backLeaves = Array.from({ length: 9 }, (_, i) => -150 + i * 37 + (r() - 0.5) * 12);
  const bedLeaves = Array.from({ length: layout.leaves === "full" ? 40 : 30 }, () => {
    const a = r() * 360, d = r() * 110;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d - 20, rot: r() * 360 };
  });
  const extraLeaves = layout.leaves ? { light: 5, medium: 9, full: 14 }[layout.leaves] : 0;
  const ringLeaves = Array.from({ length: extraLeaves }, (_, i) => -170 + (i * 340) / Math.max(extraLeaves - 1, 1) + (r() - 0.5) * 10);
  const dots = clear ? Array.from({ length: 26 }, () => ({ x: (r() - 0.5) * 260, y: 90 + r() * 250 })) : [];

  return (
    <svg ref={svgRef} viewBox="-260 -440 520 820" className={className} role="img" aria-label={title ?? "Your bouquet design sketch"} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={id("leaf")} x1="0" y1="0" x2="0" y2="-80" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2f5a2a" /><stop offset="1" stopColor="#6e9a4a" />
        </linearGradient>
        <linearGradient id={id("front")} x1="-150" y1="0" x2="150" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={shade(paper, -0.12)} /><stop offset=".45" stopColor={shade(paper, 0.1)} />
          <stop offset=".55" stopColor={paper} /><stop offset="1" stopColor={shade(paper, -0.18)} />
        </linearGradient>
        <clipPath id={id("bed")}><path d={BED[layout.shape]} /></clipPath>
        <clipPath id={id("frontclip")}><path d={FRONT} /></clipPath>
        <filter id={id("shadow")} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#2a1020" floodOpacity=".35" />
        </filter>
      </defs>
      <g transform={`translate(0,${headsCentreY(layout.scale)}) scale(${layout.scale.toFixed(3)})`}>
        <Backing shape={layout.shape} paper={paper} edge={edge} opacity={opacity} />
        {backLeaves.map((a, i) => <g key={`bl${i}`} transform={`rotate(${a.toFixed(1)}) translate(0,-120)`}><Leaf len={80} gradient={id("leaf")} /></g>)}
        {ringLeaves.map((a, i) => <g key={`rl${i}`} transform={`rotate(${a.toFixed(1)}) translate(0,-140)`}><Leaf len={70} gradient={id("leaf")} /></g>)}
        <g transform={`translate(0,${BED_CENTRE_Y}) scale(${bedScale(layout).toFixed(2)}) translate(0,${-BED_CENTRE_Y})`}>
        <g clipPath={`url(#${id("bed")})`}>
          <path d={BED[layout.shape]} fill="#2e4a26" />
          {bedLeaves.map((l, i) => <g key={`bd${i}`} transform={`translate(${l.x.toFixed(0)},${l.y.toFixed(0)}) rotate(${l.rot.toFixed(0)})`}><Leaf len={46} gradient={id("leaf")} /></g>)}
        </g>
        </g>
        <g filter={`url(#${id("shadow")})`}>{headsToDraw(layout.heads, dragging).map((h) => <Head key={h.key} h={h} lifted={dragging?.key === h.key} leaving={dragging?.key === h.key && !!dragging.out} onPointerDown={onHeadPointerDown} />)}</g>
        {layout.babysBreath.map((sp, i) => <g key={`bb${i}`} transform={`translate(${sp.x},${sp.y})`} pointerEvents="none"><BabysBreath seed={sp.seed} scale={sp.scale} /></g>)}
        <CrochetFlowers catalog={catalog} design={design} />
        <path d={FRONT} fill={`url(#${id("front")})`} fillOpacity={clear ? 0.6 : opacity} stroke={edge} strokeWidth={wrap.accent ? 3 : 2} />
        <g clipPath={`url(#${id("frontclip")})`}>{dots.map((p, i) => <circle key={`dt${i}`} cx={p.x.toFixed(0)} cy={p.y.toFixed(0)} r={3} fill={wrap.accent} fillOpacity={0.7} />)}</g>
        <path d="M150 70 Q 60 150 -10 360" fill="none" stroke={shade(paper, 0.25)} strokeWidth={3} strokeOpacity={0.5} />
        <path d="M-150 70 Q -20 120 40 360" fill="none" stroke={shade(paper, -0.15)} strokeWidth={2} strokeOpacity={0.6} />
        <g transform="translate(0,300)">
          <path d="M0 0 C -70 -50 -90 30 0 4 C 90 30 70 -50 0 0 Z" fill={ribbon} />
          <path d="M-6 4 L -40 90 L -22 84 L -12 96 Z M6 4 L 40 90 L 22 84 L 12 96 Z" fill={shade(ribbon, -0.15)} />
          <circle r={10} fill={shade(ribbon, -0.2)} />
        </g>
        <Keychains catalog={catalog} design={design} />
      </g>
    </svg>
  );
}

/** Lays out and draws a design. */
export default function BouquetSketch(props: Props) {
  return <BouquetSketchFromLayout {...props} layout={layoutDesign(props.catalog, props.design)} />;
}

/** The props every bouquet drawing takes (the photo drawing too). */
export type { Props as SketchProps };
