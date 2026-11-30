"use client";

import { useState, useTransition } from "react";
import { removeShortLink, saveShortLink } from "@/lib/actions/short-links";
import type { ShortLinks } from "@/lib/short-links";

export interface LinkPage { label: string; path: string }

interface ShortLinkSettingsProps {
  initial: ShortLinks;
  /** Pages to choose from: the live products, the flowers shop and the home page. */
  pages: LinkPage[];
  siteUrl: string;
}

const OTHER = "__other";
const NONE = "";

/**
 * Admin, Settings, Order links: sanguine-co.com/go/<code> for posts, Reels and ads. Change the
 * page here and every post that carries the link follows, with nothing to re-post.
 */
export default function ShortLinkSettings({ initial, pages, siteUrl }: ShortLinkSettingsProps) {
  const [links, setLinks] = useState<ShortLinks>(initial);
  const [code, setCode] = useState("");
  // Starts on "Choose a page": a preselected first product was saved by mistake once (30 Nov 2026).
  const [choice, setChoice] = useState(NONE);
  const [other, setOther] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const labelOf = (path: string) => pages.find((p) => p.path === path)?.label ?? path;
  const fullUrl = (c: string) => `${siteUrl.replace(/^https?:\/\//, "")}/go/${c}`;

  const save = () => {
    if (choice === NONE) { setMsg("Choose the page this link opens."); return; }
    const target = choice === OTHER ? other : choice;
    start(async () => {
      const res = await saveShortLink({ code, target });
      if (!res.ok) { setMsg(res.error); return; }
      setLinks(res.links);
      setMsg(`Saved: ${fullUrl(code.trim().toLowerCase())} now opens ${labelOf(res.links[code.trim().toLowerCase()])}.`);
      setCode("");
      setChoice(NONE);
    });
  };

  const edit = (c: string) => {
    setCode(c);
    const path = links[c];
    if (pages.some((p) => p.path === path)) { setChoice(path); setOther(""); }
    else { setChoice(OTHER); setOther(path); }
    setMsg(`Editing ${fullUrl(c)}: choose the new page and press Save.`);
  };

  const remove = (c: string) => {
    if (!window.confirm(`Remove ${fullUrl(c)}? Posts that carry it will open the flowers shop instead.`)) return;
    start(async () => {
      const res = await removeShortLink(c);
      if (!res.ok) { setMsg(res.error); return; }
      setLinks(res.links);
      setMsg(`Removed ${fullUrl(c)}. Anyone who still opens it lands in the flowers shop.`);
    });
  };

  const codes = Object.keys(links).sort();
  return (
    <div className="panel" id="order-links" style={{ gridColumn: "1 / -1" }}>
      <h3>Order links</h3>
      <p style={{ fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.6 }}>
        Put <b>{fullUrl("…")}</b> in captions and ads. Change its page here at any time and every post follows.
        A removed or mistyped link opens the flowers shop.
      </p>
      {codes.length > 0 && (
        <div className="table" style={{ border: "none", marginTop: 8 }}>
        <table>
          <thead><tr><th>Link</th><th>Opens</th><th /></tr></thead>
          <tbody>
            {codes.map((c) => (
              <tr key={c}>
                <td><code>{fullUrl(c)}</code></td>
                <td>{labelOf(links[c])}</td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => edit(c)} disabled={pending}>Change</button>{" "}
                  <button className="btn btn-ghost btn-sm" onClick={() => remove(c)} disabled={pending}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <div className="field">
          <label htmlFor="link-code">Link name</label>
          <input id="link-code" value={code} placeholder="gerbera-1800" maxLength={40} onChange={(e) => setCode(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="link-page">Opens</label>
          <select id="link-page" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value={NONE} disabled>Choose a page</option>
            {pages.map((p) => <option key={p.path} value={p.path}>{p.label}</option>)}
            <option value={OTHER}>Another page (paste its address)</option>
          </select>
        </div>
      </div>
      {choice === OTHER && (
        <div className="field" style={{ marginTop: 10 }}>
          <label htmlFor="link-other">Page address on this site</label>
          <input id="link-other" value={other} placeholder="https://sanguine-co.com/en/occasion/love" onChange={(e) => setOther(e.target.value)} />
        </div>
      )}
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10 }}>
        <button className="btn btn-primary btn-sm" onClick={save} disabled={pending || code.trim() === "" || choice === NONE}>{pending ? "Saving…" : "Save"}</button>
        {msg && <span role="status" style={{ fontSize: 12, color: "var(--ink-soft)" }}>{msg}</span>}
      </div>
    </div>
  );
}
