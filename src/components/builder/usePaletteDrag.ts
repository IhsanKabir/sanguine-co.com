"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { clientToFlower, overDrawing } from "./MovableSketch";

export interface Ghost { image: string; x: number; y: number; over: boolean }

/** How far (screen pixels) a finger must travel before a press on a picture becomes a drag. */
const DRAG_START = 6;

/**
 * Dragging a flower picture from the list into the bouquet. A short press without moving is
 * a tap (adds one, like the plus button); a drag shows the picture under the finger and,
 * let go over the drawing, puts the flower right there. Listeners live only for one drag.
 */
export function usePaletteDrag(
  svgRef: RefObject<SVGSVGElement>,
  /** The bouquet's drawn size now (it grows with its flowers). */
  scale: number,
  onDrop: (colourId: string, x: number, y: number) => void,
  onTap: (colourId: string) => void,
): { ghost: Ghost | null; start: (colourId: string, image: string, e: ReactPointerEvent) => void } {
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const handlers = useRef({ onDrop, onTap, scale });

  useEffect(() => { handlers.current = { onDrop, onTap, scale }; }, [onDrop, onTap, scale]);
  useEffect(() => () => stop.current?.(), []);

  const start = useCallback((colourId: string, image: string, e: ReactPointerEvent) => {
    if ((e.pointerType === "mouse" && e.button !== 0) || stop.current) return;
    e.preventDefault();
    const id = e.pointerId, sx = e.clientX, sy = e.clientY;
    let moved = false, over = false, last: [number, number] = [sx, sy];

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      last = [ev.clientX, ev.clientY];
      moved = moved || Math.hypot(ev.clientX - sx, ev.clientY - sy) > DRAG_START;
      over = overDrawing(svgRef.current, ev.clientX, ev.clientY);
      if (moved) setGhost({ image, x: ev.clientX, y: ev.clientY, over });
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      stop.current?.();
      if (ev.type !== "pointerup") return;
      if (!moved) { handlers.current.onTap(colourId); return; }
      if (!over) return;
      const p = clientToFlower(svgRef.current, last[0], last[1], handlers.current.scale);
      if (p) handlers.current.onDrop(colourId, p[0], p[1]);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stop.current = null;
      setGhost(null);
    };
  }, [svgRef]);

  return { ghost, start };
}
