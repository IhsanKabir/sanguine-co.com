"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { saveBuilderPrices } from "@/lib/actions/builder";
import {
  SHAPES,
  applyCatalogOverrides,
  type BuilderCatalog,
  type CatalogOverrides,
  type LadderStep,
} from "@/lib/builder/catalog";

interface Props {
  defaults: BuilderCatalog;
  saved: CatalogOverrides;
  /** Shown under the page title, above the prices (the designs sent, from the server). */
  children?: ReactNode;
}

const SHAPE_LABEL = { classic: "Classic", dome: "Round dome", heart: "Flat heart" } as const;

/** Only what differs from the defaults is saved, so prices added in code later still show. */
function overridesFrom(defaults: BuilderCatalog, c: BuilderCatalog): CatalogOverrides {
  const changed = <T,>(pairs: [string, T, T][]) =>
    Object.fromEntries(pairs.filter(([, a, b]) => JSON.stringify(a) !== JSON.stringify(b)).map(([id, a]) => [id, a]));
  const all = [...c.kinds, ...c.colours, ...c.fillers, ...c.wraps, ...c.ribbons, ...c.extras];
  return {
    baseFee: c.baseFee,
    stemPrices: changed(c.kinds.map((k, i) => [k.id, k.pricePerStem, defaults.kinds[i].pricePerStem])),
    fillerPrices: changed(c.fillers.map((f, i) => [
      f.id,
      Object.fromEntries(f.levels.map((l) => [l.id, l.price])),
      Object.fromEntries(defaults.fillers[i].levels.map((l) => [l.id, l.price])),
    ])),
    wrapPrices: changed(c.wraps.map((w, i) => [w.id, w.price, defaults.wraps[i].price])),
    extraPrices: changed(c.extraGroups.map((g, i) => [g.id, g.prices, defaults.extraGroups[i].prices])),
    ladders: changed(c.kinds.flatMap((k, i) => (k.ladder ? [[k.id, k.ladder, defaults.kinds[i].ladder ?? []] as [string, LadderStep[], LadderStep[]]] : []))),
    off: all.filter((x) => !x.available).map((x) => x.id),
    limits: c.limits,
  };
}

const taka = (v: string) => Math.max(0, Math.round(Number(v) || 0));

/** "12:990, 25:1500" to ladder steps; null if any part does not read or the steps do not climb. */
function readLadder(text: string): LadderStep[] | null {
  const steps = text.split(",").map((part) => part.trim()).filter(Boolean).map((part) => {
    const m = /^(\d{1,3})\s*[:=]\s*(\d{1,6})$/.exec(part);
    return m ? { stems: Number(m[1]), price: Number(m[2]) } : null;
  });
  if (steps.length === 0 || steps.length > 8 || steps.some((s) => s === null)) return null;
  const ok = steps as LadderStep[];
  return ok.every((s, i) => i === 0 || (s.stems > ok[i - 1].stems && s.price > ok[i - 1].price)) ? ok : null;
}

/** A ladder typed as "stems:price" pairs; kept only once it reads cleanly. */
function LadderInput({ name, steps, onChange }: { name: string; steps: LadderStep[]; onChange: (s: LadderStep[]) => void }) {
  const [text, setText] = useState(steps.map((s) => `${s.stems}:${s.price}`).join(", "));
  const parsed = readLadder(text);
  return (
    <div style={{ minWidth: 240 }}>
      <input aria-label={`${name} bouquet prices, stems:price`} value={text} style={{ width: "100%" }}
        onChange={(e) => { setText(e.target.value); const l = readLadder(e.target.value); if (l) onChange(l); }} />
      <div style={{ fontSize: 11, color: parsed ? "var(--ink-soft)" : "var(--err)" }}>
        {parsed ? "Stems:price, wrap and making included (same as the ready bouquets)" : "Write it like 12:990, 25:1500; each step more stems and a higher price"}
      </div>
    </div>
  );
}

export default function BuilderPricesClient({ defaults, saved, children }: Props) {
  const initial = useMemo(() => applyCatalogOverrides(defaults, saved), [defaults, saved]);
  const [c, setC] = useState<BuilderCatalog>(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = (list: "kinds" | "colours" | "fillers" | "wraps" | "ribbons" | "extras", id: string) =>
    setC((prev) => ({ ...prev, [list]: (prev[list] as { id: string; available: boolean }[]).map((x) => (x.id === id ? { ...x, available: !x.available } : x)) }));

  const save = () => start(async () => {
    const res = await saveBuilderPrices(overridesFrom(defaults, c));
    setMsg(res.ok ? "Saved. The builder shows the new prices within a minute." : res.error);
  });

  const Switch = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
    <button type="button" className={`btn btn-sm ${on ? "btn-ghost" : "btn-primary"}`} onClick={onClick} aria-pressed={on} aria-label={`${label}: ${on ? "on" : "off"}`}>
      {on ? "On" : "Off"}
    </button>
  );

  return (
    <div>
      <h1 className="admin-h1">Bouquet builder</h1>
      <p className="admin-sub">
        Prices for sanguine-co.com/build. Switch a flower or colour off when you cannot get it; old design links then open without it.
        Keep prices off-round (৳315, not ৳300).
      </p>

      {children}

      <div className="panel">
        <h3>Making charge</h3>
        <div className="field" style={{ maxWidth: 260 }}>
          <label htmlFor="base-fee">Wrap, ribbon, packing and making, per bouquet (৳)</label>
          <input id="base-fee" type="number" min={0} value={c.baseFee} onChange={(e) => setC({ ...c, baseFee: taka(e.target.value) })} />
        </div>
      </div>

      <div className="panel">
        <h3>Flowers (price per stem)</h3>
        <div className="table" style={{ border: "none" }}>
          <table>
            <thead><tr><th>Flower</th><th>৳ a stem (or bouquet prices)</th><th>Sold</th><th>Colours</th></tr></thead>
            <tbody>
              {c.kinds.map((k) => (
                <tr key={k.id}>
                  <td>{k.name}{k.minStems > 1 && <div style={{ fontSize: 11, color: "var(--ink-soft)" }}>at least {k.minStems} stems</div>}</td>
                  <td>{k.ladder
                    ? <LadderInput name={k.name} steps={k.ladder} onChange={(ladder) => setC({ ...c, kinds: c.kinds.map((x) => (x.id === k.id ? { ...x, ladder } : x)) })} />
                    : <input aria-label={`${k.name} price per stem`} type="number" min={1} style={{ width: 90 }} value={k.pricePerStem}
                      onChange={(e) => setC({ ...c, kinds: c.kinds.map((x) => (x.id === k.id ? { ...x, pricePerStem: taka(e.target.value) } : x)) })} />}</td>
                  <td><Switch on={k.available} onClick={() => toggle("kinds", k.id)} label={k.name} /></td>
                  <td style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {c.colours.filter((col) => col.kind === k.id).map((col) => (
                      <button key={col.id} type="button" className="btn btn-ghost btn-sm" aria-pressed={col.available}
                        style={{ textDecoration: col.available ? "none" : "line-through", opacity: col.available ? 1 : 0.55 }}
                        onClick={() => toggle("colours", col.id)} title={col.source === "own" ? "Your photo" : `Free photo (${col.source})`}>
                        {col.label}
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <h3>Filler (per bouquet)</h3>
        {c.fillers.map((f) => (
          <div key={f.id} className="row" style={{ alignItems: "end", marginBottom: 8 }}>
            <div style={{ minWidth: 130 }}>{f.name}</div>
            {f.levels.map((l) => (
              <div key={l.id} className="field" style={{ maxWidth: 120 }}>
                <label htmlFor={`${f.id}-${l.id}`}>{l.id} (৳)</label>
                <input id={`${f.id}-${l.id}`} type="number" min={0} value={l.price}
                  onChange={(e) => setC({ ...c, fillers: c.fillers.map((x) => (x.id === f.id
                    ? { ...x, levels: x.levels.map((y) => (y.id === l.id ? { ...y, price: taka(e.target.value) } : y)) } : x)) })} />
              </div>
            ))}
            <Switch on={f.available} onClick={() => toggle("fillers", f.id)} label={f.name} />
          </div>
        ))}
      </div>

      <div className="panel">
        <h3>Wraps and ribbons</h3>
        <div className="table" style={{ border: "none" }}>
          <table>
            <thead><tr><th>Wrap</th><th>Extra ৳</th><th>Offered</th></tr></thead>
            <tbody>
              {c.wraps.map((w) => (
                <tr key={w.id}>
                  <td><span aria-hidden style={{ display: "inline-block", width: 14, height: 14, borderRadius: 3, background: w.colour, border: `2px solid ${w.accent ?? "#ccc"}`, marginRight: 8, verticalAlign: "middle" }} />{w.name}</td>
                  <td><input aria-label={`${w.name} extra price`} type="number" min={0} style={{ width: 90 }} value={w.price}
                    onChange={(e) => setC({ ...c, wraps: c.wraps.map((x) => (x.id === w.id ? { ...x, price: taka(e.target.value) } : x)) })} /></td>
                  <td><Switch on={w.available} onClick={() => toggle("wraps", w.id)} label={`${w.name} wrap`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          <span style={{ fontSize: 12, color: "var(--ink-soft)", marginRight: 6 }}>Ribbons:</span>
          {c.ribbons.map((r) => (
            <button key={r.id} type="button" className="btn btn-ghost btn-sm" aria-pressed={r.available}
              style={{ textDecoration: r.available ? "none" : "line-through", opacity: r.available ? 1 : 0.55 }} onClick={() => toggle("ribbons", r.id)}>
              <span aria-hidden style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: r.colour, marginRight: 6, border: "1px solid #ccc" }} />{r.name}
            </button>
          ))}
        </div>
      </div>

      <div className="panel">
        <h3>Extras</h3>
        {c.extraGroups.map((g) => (
          <div key={g.id} className="row" style={{ alignItems: "end", marginBottom: 8 }}>
            <div className="field" style={{ maxWidth: 260 }}>
              <label htmlFor={`extra-${g.id}`}>{g.name}: first, second, ... (৳, commas)</label>
              <input id={`extra-${g.id}`} defaultValue={g.prices.join(", ")}
                onChange={(e) => {
                  const prices = e.target.value.split(",").map((v) => taka(v)).filter((v) => v > 0).slice(0, 5);
                  if (prices.length) setC({ ...c, extraGroups: c.extraGroups.map((x) => (x.id === g.id ? { ...x, prices } : x)) });
                }} />
            </div>
            {c.extras.filter((x) => x.group === g.id).map((x) => (
              <Switch key={x.id} on={x.available} onClick={() => toggle("extras", x.id)} label={x.name} />
            ))}
            <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>{c.extras.filter((x) => x.group === g.id).map((x) => x.name).join(" / ")}</span>
          </div>
        ))}
      </div>

      <div className="panel">
        <h3>Stems per bouquet</h3>
        <div className="row">
          {SHAPES.map((s) => (
            <div key={s} className="field" style={{ maxWidth: 200 }}>
              <label>{SHAPE_LABEL[s]}: fewest to most</label>
              <div style={{ display: "flex", gap: 6 }}>
                {(["min", "max"] as const).map((end) => (
                  <input key={end} aria-label={`${SHAPE_LABEL[s]} ${end === "min" ? "fewest" : "most"} stems`} type="number" min={1} style={{ width: 80 }}
                    value={c.limits[s][end]} onChange={(e) => setC({ ...c, limits: { ...c.limits, [s]: { ...c.limits[s], [end]: taka(e.target.value) } } })} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, alignItems: "center", margin: "16px 0 40px" }}>
        <button className="btn btn-primary" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save prices"}</button>
        <button className="btn btn-ghost" onClick={() => { setC(initial); setMsg("Changes undone."); }} disabled={pending}>Undo changes</button>
        {msg && <span role="status" style={{ fontSize: 13, color: "var(--ink-soft)" }}>{msg}</span>}
      </div>
    </div>
  );
}

