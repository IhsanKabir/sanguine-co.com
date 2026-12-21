"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { BuilderCatalog } from "@/lib/builder/catalog";
import type { Design } from "@/lib/builder/design";
import type { BouquetLayout } from "@/lib/builder/layout";
import { BouquetSketchFromLayout, HEADS_OFFSET_Y } from "./BouquetSketch";

interface Props {
  catalog: BuilderCatalog;
  design: Design;
  layout: BouquetLayout;
  /** When true, flowers follow a finger or the mouse; otherwise the drawing is still. */
  moving: boolean;
  /** A flower was dropped at (x, y) in the drawing's flower coordinates. */
  onMove: (key: string, x: number, y: number) => void;
  className?: string;
  title?: string;
}

interface Drag { key: string; pointerId: number; dx: number; dy: number; startX: number; startY: number; x: number; y: number; moved: boolean }

/** Smallest move (in drawing units) that counts as a drag rather than a tap. */
const MIN_MOVE = 3;

/**
 * The bouquet drawing with drag and drop. The drag lives here, so the page and its price are
 * not redrawn on every pointer move; the new place is handed up once, when the flower is dropped.
 */
export default function MovableSketch({ catalog, design, layout, moving, onMove, className, title }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  /** Screen point to the drawing's flower coordinates. */
  const toLocal = (clientX: number, clientY: number): [number, number] | null => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return [p.x, p.y - HEADS_OFFSET_Y];
  };

  const onHeadPointerDown = (key: string, e: ReactPointerEvent<SVGGElement>) => {
    if (!moving || (e.pointerType === "mouse" && e.button !== 0)) return;
    const head = layout.heads.find((h) => h.key === key);
    const at = toLocal(e.clientX, e.clientY);
    if (!head || !at) return;
    e.preventDefault();
    setDrag({ key, pointerId: e.pointerId, dx: head.x - at[0], dy: head.y - at[1], startX: head.x, startY: head.y, x: head.x, y: head.y, moved: false });
  };

  // Follow the pointer anywhere on the page until it is let go.
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== drag.pointerId) return;
      const at = toLocal(e.clientX, e.clientY);
      if (!at) return;
      const x = at[0] + drag.dx, y = at[1] + drag.dy;
      setDrag((d) => d && { ...d, x, y, moved: d.moved || Math.hypot(x - d.startX, y - d.startY) > MIN_MOVE });
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== drag.pointerId) return;
      if (drag.moved && e.type === "pointerup") onMove(drag.key, drag.x, drag.y);
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [drag, onMove]);

  // Leaving move mode drops whatever was held.
  useEffect(() => { if (!moving) setDrag(null); }, [moving]);

  return (
    <BouquetSketchFromLayout catalog={catalog} design={design} layout={layout} idPrefix="bld"
      className={className} title={title} svgRef={svg}
      dragging={drag ? { key: drag.key, x: drag.x, y: drag.y } : null}
      onHeadPointerDown={moving ? onHeadPointerDown : undefined} />
  );
}
