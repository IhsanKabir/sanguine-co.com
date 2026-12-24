"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SHAPES, type BuilderCatalog, type FillerLevel, type Shape } from "@/lib/builder/catalog";
import { designFromParams, designToParams, emptyDesign, type Design } from "@/lib/builder/design";
import { priceDesign } from "@/lib/builder/price";
import { addFlowerAt, arrangeForMe, designSummary, moveFlower, removeFlower, setFiller, setRibbon, setShape, setWrap, stepExtra, stepStems } from "@/lib/builder/edit";
import { layoutDesign } from "@/lib/builder/layout";
import { bouquetTint, quickPicks } from "@/lib/builder/view";
import { colourName, kindName } from "@/lib/builder/search";
import Image from "next/image";
import { depositForQuote } from "@/lib/pricing";
import { trackPixel } from "@/lib/meta-pixel";
import { formatBdt } from "@/lib/utils";
import MovableSketch from "./MovableSketch";
import { usePaletteDrag } from "./usePaletteDrag";
import BuilderReview from "./BuilderReview";
import { FinishPanel, FlowersPanel, WrapPanel } from "./BuilderPanels";

interface Props {
  catalog: BuilderCatalog;
  /** Advance % when the bouquet is wanted within 48 hours, and the cap for a later date. */
  advancePct: number;
  laterAdvancePct: number;
  whatsappNumber: string;
}

const TABS = ["flowers", "wrapping", "finishing"] as const;
type Tab = (typeof TABS)[number];

const MAX_UNDO = 50;

/**
 * Tells the shop a design was sent (Admin, Bouquet builder). A beacon, because the phone switches to
 * WhatsApp at once and an ordinary request can be cancelled; never blocks or breaks the send.
 */
function reportSend(query: string, locale: string): void {
  try {
    const body = JSON.stringify({ query, locale });
    if (navigator.sendBeacon?.("/api/builder-send", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/builder-send", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
  } catch { /* counting a send must never stop it */ }
}

/** Starting ideas, written as design links so a switched-off flower simply drops out. */
const IDEAS = [
  { id: "roses", params: "s=classic&f=rose-red.12&b=leaves.light&w=black-matte&r=red" },
  { id: "lilies", params: "s=classic&f=lily-white.1&b=leaves.medium&w=white-frosted&r=ivory" },
  { id: "sunny", params: "s=dome&f=sunflower.3,gerbera-orange.6,gerbera-yellow.4&b=leaves.medium&w=kraft&r=ivory" },
] as const;

interface History { past: Design[]; now: Design }

/**
 * sanguine-co.com/build: the customer designs a bouquet stem by stem and sees it drawn and
 * priced as they go. The design lives in the address, so it can be shared or reopened, and
 * is sent to the shop on WhatsApp with that link.
 */
export default function BuilderClient({ catalog, advancePct, laterAdvancePct, whatsappNumber }: Props) {
  const t = useTranslations("builder");
  const locale = useLocale() as "en" | "bn";
  const money = useCallback((n: number) => formatBdt(n, locale), [locale]);
  const [state, setState] = useState<History>(() => ({ past: [], now: emptyDesign(catalog) }));
  const [tab, setTab] = useState<Tab>("flowers");
  const [reviewing, setReviewing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const pictureRef = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState("");
  const design = state.now;

  // A shared link opens its design (read after the first paint: the server has no address bar).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("f") || params.has("s")) setState({ past: [], now: designFromParams(params, catalog) });
  }, [catalog]);

  // Keep the address in step with the design, without adding a history entry per tap.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams(designToParams(design)).toString().replace(/%2C/g, ",");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
    setLink(url.toString());
  }, [design]);

  const change = useCallback((edit: (d: Design) => Design) => {
    setState((s) => {
      const next = edit(s.now);
      return next === s.now ? s : { past: [...s.past, s.now].slice(-MAX_UNDO), now: next };
    });
  }, []);

  const undo = () => setState((s) => (s.past.length === 0 ? s : { past: s.past.slice(0, -1), now: s.past[s.past.length - 1] }));
  const startAgain = () => change(() => emptyDesign(catalog));
  const pickIdea = (params: string) => change(() => designFromParams(new URLSearchParams(params), catalog));

  // Drop a moved flower using the layout of the design it was dragged in.
  const onMove = useCallback((key: string, x: number, y: number) => {
    change((d) => moveFlower(d, layoutDesign(catalog, d).heads, key, x, y));
  }, [catalog, change]);

  // Dragging flowers out of the bouquet, and in from the list (each uses the layout of the
  // design it was dropped on, so the flowers already there stay put).
  const onRemove = useCallback((key: string) => {
    change((d) => removeFlower(d, layoutDesign(catalog, d).heads, key));
  }, [catalog, change]);
  const onDropNew = useCallback((colourId: string, x: number, y: number) => {
    change((d) => addFlowerAt(catalog, d, layoutDesign(catalog, d).heads, colourId, x, y));
  }, [catalog, change]);
  const onTapNew = useCallback((colourId: string) => change((d) => stepStems(catalog, d, colourId, 1)), [catalog, change]);
  const svgRef = useRef<SVGSVGElement>(null);
  const layout = useMemo(() => layoutDesign(catalog, design), [catalog, design]);
  const palette = usePaletteDrag(svgRef, layout.scale, onDropNew, onTapNew);

  // Full screen: the same drawing (so dragging works unchanged) fills the space between the
  // site's menu and the price bar. The page behind neither scrolls nor takes focus, it is back
  // where it was on closing, and Escape closes the view (not while the review is open: Escape
  // closes that first).
  const reviewingRef = useRef(reviewing);
  useEffect(() => { reviewingRef.current = reviewing; }, [reviewing]);
  useEffect(() => {
    const el = pictureRef.current;
    if (!expanded || !el) return;
    const scrolled = window.scrollY;
    const nav = document.querySelector(".nav"), bar = document.querySelector(".bld-bar");
    const fit = () => {
      const top = nav?.getBoundingClientRect().bottom ?? 0;
      const barTop = bar?.getBoundingClientRect().top ?? window.innerHeight;
      el.style.setProperty("--bld-full-top", `${Math.max(0, Math.round(top))}px`);
      el.style.setProperty("--bld-full-bottom", `${Math.max(0, Math.round(window.innerHeight - barTop))}px`);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !reviewingRef.current) setExpanded(false); };
    // Lock first, then measure: a locked page can hide the menu, and the view then starts at the top.
    document.documentElement.classList.add("bld-locked");
    fit();
    const frame = requestAnimationFrame(fit);
    // The price bar grows when a warning shows; phones resize the screen as their address bar hides.
    const watch = new ResizeObserver(fit);
    if (bar) watch.observe(bar);
    window.visualViewport?.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.visualViewport?.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
      window.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("bld-locked");
      window.scrollTo(0, scrolled);
    };
  }, [expanded]);

  const priced = useMemo(() => priceDesign(catalog, design), [catalog, design]);
  const ready = priced.problems.length === 0;
  const advanceSoon = ready ? depositForQuote(priced.total, advancePct) : 0;
  const advanceLater = ready ? depositForQuote(priced.total, Math.min(advancePct, laterAdvancePct)) : 0;
  const whatsappHref = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(designSummary(catalog, design, priced, link, money))}`;

  return (
    <div className="bld">
      <div ref={pictureRef} className={"bld-picture" + (palette.ghost?.over ? " is-drop-target" : "") + (expanded ? " is-expanded" : "")}
        style={expanded ? ({ "--bld-tint": bouquetTint(catalog, design) } as React.CSSProperties) : undefined}>
        <MovableSketch catalog={catalog} design={design} layout={layout} onMove={onMove} onRemove={onRemove} svgRef={svgRef}
          className="bld-sketch" title={t("sketchTitle")} />
        {palette.ghost
          ? <p className="bld-drop-hint" role="status">{palette.ghost.over ? t("dropToAdd") : t("dragIntoBouquet")}</p>
          : priced.stems > 0 && <p className="bld-move-hint">{layout.pinned ? t("moveHintOut") : t("moveHint")}</p>}
        {/* The ideas card steps aside while a flower is dragged in, so the drop spot shows. */}
        {priced.stems === 0 && !palette.ghost && (
          <div className="bld-empty">
            <p>{t("emptyHint")}</p>
            <div className="bld-ideas">
              {IDEAS.map((idea) => (
                <button key={idea.id} type="button" onClick={() => pickIdea(idea.params)}>{t(`idea.${idea.id}`)}</button>
              ))}
            </div>
          </div>
        )}
        <button type="button" className="bld-expand" aria-expanded={expanded} aria-label={expanded ? t("closeFullScreen") : t("fullScreen")}
          title={expanded ? t("closeFullScreen") : t("fullScreen")} onClick={() => setExpanded((e) => !e)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {expanded ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
          </svg>
        </button>
        {/* Full screen: flowers to tap in (one stem each) or drag into the bigger bouquet, its own first. */}
        {expanded && (
          <div className="bld-quick" role="group" aria-label={t("quickAdd")}>
            {quickPicks(catalog, design).map((c) => {
              const n = design.stems[c.id] ?? 0;
              const kind = catalog.kinds.find((k) => k.id === c.kind);
              const label = kind ? `${kindName(kind, locale)}, ${colourName(c, locale)}` : colourName(c, locale);
              return (
                <div key={c.id} className={"bld-quick-item" + (n > 0 ? " is-on" : "")}>
                  <button type="button" className="bld-quick-pick" aria-label={t("dragOrAdd", { name: label })}
                    onPointerDown={(e) => palette.start(c.id, c.image, e)} onClick={(e) => { if (e.detail === 0) onTapNew(c.id); }}>
                    <Image src={c.image} alt="" width={56} height={56} draggable={false} />
                    {n > 0 && <span className="bld-quick-count" aria-hidden="true">{n}</span>}
                    <span className="bld-quick-name" aria-hidden="true">{colourName(c, locale)} {kind ? kindName(kind, locale) : ""}</span>
                  </button>
                  {n > 0 && (
                    <button type="button" className="bld-quick-less" aria-label={t("oneLess", { name: label })}
                      onClick={() => change((d) => stepStems(catalog, d, c.id, -1))}>−</button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <p className="bld-note">{t("sketchNote")}</p>
        <div className="bld-tools">
          <button type="button" onClick={undo} disabled={state.past.length === 0}>{t("undo")}</button>
          {layout.pinned && <button type="button" onClick={() => change(arrangeForMe)}>{t("arrange")}</button>}
          <button type="button" onClick={startAgain} disabled={priced.stems === 0 && Object.keys(design.extras).length === 0}>{t("startAgain")}</button>
        </div>
      </div>

      <div className="bld-controls" inert={expanded}>
        <fieldset className="bld-shapes">
          <legend>{t("shape")}</legend>
          {SHAPES.map((s: Shape) => (
            <button key={s} type="button" aria-pressed={design.shape === s} onClick={() => change((d) => setShape(d, s))}>
              {t(`shapes.${s}`)}
            </button>
          ))}
        </fieldset>

        <div className="bld-tabs" role="tablist" aria-label={t("choices")}>
          {TABS.map((id) => (
            <button key={id} type="button" role="tab" id={`bld-tab-${id}`} aria-selected={tab === id}
              aria-controls={`bld-panel-${id}`} onClick={() => setTab(id)}>{t(`tabs.${id}`)}</button>
          ))}
        </div>
        <div role="tabpanel" id={`bld-panel-${tab}`} aria-labelledby={`bld-tab-${tab}`} className="bld-panel">
          {tab === "flowers" && (
            <FlowersPanel catalog={catalog} design={design} money={money} locale={locale}
              onStep={(id, dir) => change((d) => stepStems(catalog, d, id, dir))} onShowFinishing={() => setTab("finishing")}
              onPick={palette.start} />
          )}
          {tab === "wrapping" && (
            <WrapPanel catalog={catalog} design={design} money={money}
              onWrap={(id) => change((d) => setWrap(d, id))} onRibbon={(id) => change((d) => setRibbon(d, id))} />
          )}
          {tab === "finishing" && (
            <FinishPanel catalog={catalog} design={design} money={money}
              onFiller={(id, level: FillerLevel | null) => change((d) => setFiller(d, id, level))}
              onExtra={(id, dir) => change((d) => stepExtra(catalog, d, id, dir))} />
          )}
        </div>
      </div>

      <div className="bld-bar" role="region" aria-label={t("priceBar")}>
        {priced.stems > 0 && priced.problems.length > 0 && (
          <p className="bld-problem" role="status">{priced.problems[0]}</p>
        )}
        <div className="bld-bar-row">
          <div className="bld-total">
            <strong>{priced.stems > 0 ? money(priced.total) : money(0)}</strong>
            <span>{ready ? t("advanceFrom", { amount: money(advanceLater) }) : t("stems", { n: priced.stems })}</span>
          </div>
          <button type="button" className="bld-send" disabled={!ready} onClick={() => setReviewing(true)}>{t("review")}</button>
        </div>
      </div>

      {palette.ghost && (
        <div className={"bld-drag-picture" + (palette.ghost.over ? " is-over" : "")} aria-hidden="true"
          style={{ left: palette.ghost.x, top: palette.ghost.y, backgroundImage: `url(${palette.ghost.image})` }} />
      )}

      <BuilderReview open={reviewing} onClose={() => setReviewing(false)} priced={priced} money={money}
        advanceSoon={advanceSoon} advanceLater={advanceLater} whatsappHref={whatsappHref}
        onSend={() => {
          trackPixel("Lead", { contentName: "Custom bouquet", contentCategory: "bespoke" });
          // Counted in Admin, Bouquet builder (the design and its total only, no contact details).
          reportSend(new URLSearchParams(designToParams(design)).toString().replace(/%2C/g, ","), locale);
        }} />
    </div>
  );
}
