"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { useTranslations } from "next-intl";
import type { BuilderCatalog } from "@/lib/builder/catalog";
import type { Design } from "@/lib/builder/design";
import type { BouquetLayout } from "@/lib/builder/layout";
import { headsCentreY } from "./BouquetSketch";
import { PhotoSketchFromLayout } from "./PhotoSketch";

interface Props {
  catalog: BuilderCatalog;
  design: Design;
  layout: BouquetLayout;
  /** A flower was dropped at (x, y) in the drawing's flower coordinates. */
  onMove: (key: string, x: number, y: number) => void;
  /** A flower was dragged out of the drawing and let go there. */
  onRemove: (key: string) => void;
  /** The drawing's element, shared with the page so flowers can be dropped in from the list. */
  svgRef: RefObject<SVGSVGElement>;
  className?: string;
  title?: string;
}

interface Drag { key: string; pointerId: number; dx: number; dy: number; startX: number; startY: number; x: number; y: number; moved: boolean; out: boolean }

/** Screen point to the drawing's flower coordinates (the bouquet is drawn at `scale`). */
export function clientToFlower(svg: SVGSVGElement | null, clientX: number, clientY: number, scale: number): [number, number] | null {
  const m = svg?.getScreenCTM();
  if (!m) return null;
  const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
  return [p.x / scale, (p.y - headsCentreY(scale)) / scale];
}

/** Is the screen point over the drawing? */
export function overDrawing(svg: SVGSVGElement | null, clientX: number, clientY: number): boolean {
  const r = svg?.getBoundingClientRect();
  return !!r && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
}

/** Smallest move (in drawing units) that counts as a drag rather than a tap. */
const MIN_MOVE = 3;
/** How long a dropped flower skips the glide (longer than the glide itself, builder.css). */
const SETTLE_MS = 700;

/**
 * The bouquet drawing with drag and drop: any flower can be picked up and put somewhere else,
 * no button first. The drag is followed by listeners added the moment a flower is touched and
 * removed when it is let go, so no movement is lost however fast the finger is; the page and its
 * price are told only once, when the flower is dropped.
 */
export default function MovableSketch({ catalog, design, layout, onMove, onRemove, svgRef: svg, className, title }: Props) {
  const t = useTranslations("builder");
  const drag = useRef<Drag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const onMoveRef = useRef(onMove);
  const onRemoveRef = useRef(onRemove);
  const [shown, setShown] = useState<{ key: string; x: number; y: number; out: boolean } | null>(null);
  // The flower just dropped lands where the finger let go, without gliding from its old place.
  const [settleKey, setSettleKey] = useState<string | null>(null);
  useEffect(() => {
    if (!settleKey) return;
    const done = window.setTimeout(() => setSettleKey(null), SETTLE_MS);
    return () => window.clearTimeout(done);
  }, [settleKey]);

  useEffect(() => { onMoveRef.current = onMove; onRemoveRef.current = onRemove; }, [onMove, onRemove]);
  useEffect(() => () => stop.current?.(), []);

  const toLocal = (clientX: number, clientY: number) => clientToFlower(svg.current, clientX, clientY, layout.scale);

  const onHeadPointerDown = (key: string, e: ReactPointerEvent<SVGGElement>) => {
    if ((e.pointerType === "mouse" && e.button !== 0) || drag.current) return;
    const head = layout.heads.find((h) => h.key === key);
    const at = toLocal(e.clientX, e.clientY);
    if (!head || !at) return;
    e.preventDefault();
    drag.current = { key, pointerId: e.pointerId, dx: head.x - at[0], dy: head.y - at[1], startX: head.x, startY: head.y, x: head.x, y: head.y, moved: false, out: false };
    setShown({ key, x: head.x, y: head.y, out: false });

    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== d.pointerId) return;
      const p = toLocal(ev.clientX, ev.clientY);
      if (!p) return;
      const x = p[0] + d.dx, y = p[1] + d.dy;
      const out = !overDrawing(svg.current, ev.clientX, ev.clientY);
      drag.current = { ...d, x, y, out, moved: d.moved || Math.hypot(x - d.startX, y - d.startY) > MIN_MOVE };
      setShown({ key: d.key, x, y, out });
    };
    const end = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== d.pointerId) return;
      stop.current?.();
      if (!d.moved || ev.type !== "pointerup") return;
      setSettleKey(d.key);
      if (d.out) onRemoveRef.current(d.key);
      else onMoveRef.current(d.key, d.x, d.y);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      drag.current = null;
      stop.current = null;
      setShown(null);
    };
  };

  // A finger that lands on a flower holds that flower: stop the page scrolling under it.
  // Phones (Safari above all) do not honour touch-action on parts of a drawing, so this is
  // done on the touch itself. A finger landing between flowers still scrolls the page.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const hold = (e: TouchEvent) => {
      if (drag.current || (e.target instanceof Element && e.target.closest("[data-key]"))) e.preventDefault();
    };
    el.addEventListener("touchstart", hold, { passive: false });
    el.addEventListener("touchmove", hold, { passive: false });
    return () => {
      el.removeEventListener("touchstart", hold);
      el.removeEventListener("touchmove", hold);
    };
  }, [svg]);

  return (
    <>
      <PhotoSketchFromLayout catalog={catalog} design={design} layout={layout} idPrefix="bld"
        className={className} title={title} svgRef={svg} dragging={shown} onHeadPointerDown={onHeadPointerDown} settleKey={settleKey} />
      {shown?.out && <p className="bld-drop-hint is-remove" role="status">{t("dropToRemove")}</p>}
    </>
  );
}
