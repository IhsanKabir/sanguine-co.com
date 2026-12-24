"use client";

import { useMemo, useState, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { FILLER_LEVELS, colourIsOn, type BuilderCatalog, type FillerLevel, type FlowerColour } from "@/lib/builder/catalog";
import { colourName, kindName, kindNote, searchBuilder } from "@/lib/builder/search";
import type { Design } from "@/lib/builder/design";
import { extraGroupTotal } from "@/lib/builder/price";
import { groupCount, kindStems } from "@/lib/builder/edit";

type Money = (n: number) => string;

interface StepperProps {
  label: string;
  value: number;
  onStep: (dir: 1 | -1) => void;
  canAdd?: boolean;
}

/** Minus, the count, plus: one row's controls. */
function Stepper({ label, value, onStep, canAdd = true }: StepperProps) {
  const t = useTranslations("builder");
  return (
    <div className="bld-stepper">
      <button type="button" aria-label={t("less", { name: label })} disabled={value === 0} onClick={() => onStep(-1)}>−</button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={t("more", { name: label })} disabled={!canAdd} onClick={() => onStep(1)}>+</button>
    </div>
  );
}

interface FlowersProps {
  catalog: BuilderCatalog;
  design: Design;
  money: Money;
  locale: "en" | "bn";
  onStep: (colourId: string, dir: 1 | -1) => void;
  /** Search found a finishing touch (baby's breath, a keychain): open that tab. */
  onShowFinishing: () => void;
  /** A finger or mouse went down on a flower picture: it may be dragged into the bouquet. */
  onPick: (colourId: string, image: string, e: ReactPointerEvent) => void;
}

interface ColourRowProps {
  catalog: BuilderCatalog;
  colour: FlowerColour;
  design: Design;
  locale: "en" | "bn";
  /** In search results the flower's name is shown with the colour ("Red rose"). */
  withKind?: boolean;
  onStep: (colourId: string, dir: 1 | -1) => void;
  onPick: FlowersProps["onPick"];
}

/** One colour of one flower: its picture, its name and plus and minus. */
function ColourRow({ catalog, colour, design, locale, withKind, onStep, onPick }: ColourRowProps) {
  const t = useTranslations("builder");
  const kind = catalog.kinds.find((k) => k.id === colour.kind);
  const n = design.stems[colour.id] ?? 0;
  const name = colourName(colour, locale);
  const label = kind ? `${kindName(kind, locale)}, ${name}` : name;
  return (
    <li className={n > 0 ? "is-on" : undefined}>
      <button type="button" className="bld-thumb" aria-label={t("dragOrAdd", { name: label })}
        onPointerDown={(e) => onPick(colour.id, colour.image, e)}
        onClick={(e) => { if (e.detail === 0) onStep(colour.id, 1); }}>
        <Image src={colour.image} alt="" width={52} height={52} loading="lazy" draggable={false} />
      </button>
      <span className="bld-name">{withKind && kind ? <>{name} <small>{kindName(kind, locale)}</small></> : name}</span>
      <Stepper label={label} value={n} onStep={(dir) => onStep(colour.id, dir)} />
    </li>
  );
}

/** The search box and, while something is typed, what it found. */
function FlowerSearch({ catalog, design, locale, onStep, onShowFinishing, onPick, query, setQuery }: FlowersProps & { query: string; setQuery: (q: string) => void }) {
  const t = useTranslations("builder");
  const found = useMemo(() => searchBuilder(catalog, query), [catalog, query]);
  const typed = query.trim().length > 0;
  return (
    <div className="bld-search">
      <label className="bld-search-box">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M16.5 16.5 21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <input type="search" aria-label={t("searchLabel")} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchPlaceholder")}
          autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" />
        {typed && <button type="button" className="bld-search-clear" onClick={() => setQuery("")} aria-label={t("searchClear")}>×</button>}
      </label>
      {typed && (
        <div className="bld-results" aria-live="polite">
          {found.colours.length > 0 && (
            <ul className="bld-kind bld-found">
              {found.colours.map((c) => <ColourRow key={c.id} catalog={catalog} colour={c} design={design} locale={locale} withKind onStep={onStep} onPick={onPick} />)}
            </ul>
          )}
          {found.others.length > 0 && (
            <button type="button" className="bld-found-other" onClick={onShowFinishing}>
              {t("foundFinishing", { names: found.others.map((id) => (catalog.extras.find((e) => e.id === id) ?? catalog.fillers.find((f) => f.id === id))?.name ?? id).join(", ") })}
            </button>
          )}
          {found.colours.length === 0 && found.others.length === 0 && <p className="bld-sub">{t("searchNone")}</p>}
        </div>
      )}
    </div>
  );
}

/** The search, then every flower that is on, with its colours and a plus and minus for each. */
export function FlowersPanel(props: FlowersProps) {
  const { catalog, design, money, locale, onStep, onPick } = props;
  const t = useTranslations("builder");
  const [query, setQuery] = useState("");
  return (
    <div className="bld-kinds">
      <FlowerSearch {...props} query={query} setQuery={setQuery} />
      <p className="bld-drag-tip">{t("dragTip")}</p>
      {query.trim() === "" && catalog.kinds.filter((k) => k.available).map((kind) => {
        const colours = catalog.colours.filter((c) => c.kind === kind.id && colourIsOn(catalog, c.id));
        if (colours.length === 0) return null;
        const total = kindStems(catalog, design, kind.id);
        const note = kindNote(kind, locale);
        return (
          <section key={kind.id} className={"bld-kind" + (total > 0 ? " is-on" : "")} aria-labelledby={`k-${kind.id}`}>
            <header>
              <h2 id={`k-${kind.id}`}>{kindName(kind, locale)}</h2>
              <span className="bld-each">{kind.ladder
                ? kind.ladder.map((step) => t("ladderStep", { n: step.stems, price: money(step.price) })).join(" · ")
                : t("perStem", { price: money(kind.pricePerStem) })}</span>
              {note && <p>{note}</p>}
            </header>
            <ul>
              {colours.map((c) => <ColourRow key={c.id} catalog={catalog} colour={c} design={design} locale={locale} onStep={onStep} onPick={onPick} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

interface WrapProps {
  catalog: BuilderCatalog;
  design: Design;
  money: Money;
  onWrap: (id: string) => void;
  onRibbon: (id: string) => void;
}

/** Wrap paper and ribbon, as colour swatches. */
export function WrapPanel({ catalog, design, money, onWrap, onRibbon }: WrapProps) {
  const t = useTranslations("builder");
  return (
    <div className="bld-wraps">
      <fieldset>
        <legend>{t("wrap")}</legend>
        <div className="bld-swatches">
          {catalog.wraps.filter((w) => w.available).map((w) => (
            <button key={w.id} type="button" aria-pressed={design.wrap === w.id} onClick={() => onWrap(w.id)}>
              <span className="bld-swatch" style={{ background: w.accent ? `linear-gradient(135deg, ${w.colour} 62%, ${w.accent} 62%)` : w.colour }} />
              <span>{w.name}{w.price > 0 ? ` +${money(w.price)}` : ""}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t("ribbon")}</legend>
        <div className="bld-swatches is-small">
          {catalog.ribbons.filter((r) => r.available).map((r) => (
            <button key={r.id} type="button" aria-pressed={design.ribbon === r.id} onClick={() => onRibbon(r.id)}>
              <span className="bld-swatch" style={{ background: r.colour }} />
              <span>{r.name}</span>
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

interface FinishProps {
  catalog: BuilderCatalog;
  design: Design;
  money: Money;
  onFiller: (id: string, level: FillerLevel | null) => void;
  onExtra: (id: string, dir: 1 | -1) => void;
}

/** Baby's breath, leaves and the crochet extras. */
export function FinishPanel({ catalog, design, money, onFiller, onExtra }: FinishProps) {
  const t = useTranslations("builder");
  return (
    <div className="bld-finish">
      {catalog.fillers.filter((f) => f.available).map((f) => (
        <fieldset key={f.id}>
          <legend>{f.name}</legend>
          <div className="bld-levels">
            <button type="button" aria-pressed={!design.fillers[f.id]} onClick={() => onFiller(f.id, null)}>{t("none")}</button>
            {FILLER_LEVELS.map((level) => {
              const price = f.levels.find((l) => l.id === level)?.price ?? 0;
              return (
                <button key={level} type="button" aria-pressed={design.fillers[f.id] === level} onClick={() => onFiller(f.id, level)}>
                  {t(`level.${level}`)}<small>{price > 0 ? money(price) : t("free")}</small>
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      {catalog.extraGroups.map((g) => {
        const extras = catalog.extras.filter((e) => e.group === g.id && e.available);
        if (extras.length === 0) return null;
        const n = groupCount(catalog, design, g.id);
        const priceNote = g.prices.length > 1
          ? t("ladder", { first: money(g.prices[0]), next: money(g.prices[1]) })
          : t("each", { price: money(g.prices[0] ?? 0) });
        return (
          <fieldset key={g.id}>
            <legend>{g.name}<small>{priceNote}</small></legend>
            <ul className="bld-extras">
              {extras.map((e) => (
                <li key={e.id}>
                  <span className="bld-name">{e.name}</span>
                  <Stepper label={e.name} value={design.extras[e.id] ?? 0} canAdd={n < g.max} onStep={(dir) => onExtra(e.id, dir)} />
                </li>
              ))}
            </ul>
            {n > 0 && <p className="bld-sub">{t("groupTotal", { n, total: money(extraGroupTotal(g.prices, n)) })}</p>}
          </fieldset>
        );
      })}
    </div>
  );
}
