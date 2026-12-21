"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { FILLER_LEVELS, colourIsOn, type BuilderCatalog, type FillerLevel } from "@/lib/builder/catalog";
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
  onStep: (colourId: string, dir: 1 | -1) => void;
}

/** Every flower that is on, with its colours and a plus and minus for each. */
export function FlowersPanel({ catalog, design, money, onStep }: FlowersProps) {
  const t = useTranslations("builder");
  return (
    <div className="bld-kinds">
      {catalog.kinds.filter((k) => k.available).map((kind) => {
        const colours = catalog.colours.filter((c) => c.kind === kind.id && colourIsOn(catalog, c.id));
        if (colours.length === 0) return null;
        const total = kindStems(catalog, design, kind.id);
        return (
          <section key={kind.id} className={"bld-kind" + (total > 0 ? " is-on" : "")} aria-labelledby={`k-${kind.id}`}>
            <header>
              <h3 id={`k-${kind.id}`}>{kind.name}</h3>
              <span className="bld-each">{t("perStem", { price: money(kind.pricePerStem) })}</span>
              {kind.note && <p>{kind.note}</p>}
            </header>
            <ul>
              {colours.map((c) => {
                const n = design.stems[c.id] ?? 0;
                return (
                  <li key={c.id} className={n > 0 ? "is-on" : undefined}>
                    <Image src={c.image} alt="" width={52} height={52} loading="lazy" />
                    <span className="bld-name">{c.label}</span>
                    <Stepper label={`${kind.name}, ${c.label}`} value={n} onStep={(dir) => onStep(c.id, dir)} />
                  </li>
                );
              })}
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
