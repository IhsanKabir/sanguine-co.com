"use client";

import { useState, useTransition, type FormEvent } from "react";
import { createManualOrder } from "@/lib/actions/manual-order";
import { formatBdt } from "@/lib/utils";
import { Link } from "@/i18n/routing";
import Icon from "@/components/storefront/Icon";
import {
  ORDER_SOURCES, ORDER_SOURCE_LABELS, isMadeToOrder, manualTotals, manualUnitPrice, type OrderSource,
} from "@/lib/manual-order-rules";

type Product = {
  id: string;
  name: string;
  sku: string;
  priceBdt: number;
  priceMinBdt: number | null;
  priceMaxBdt: number | null;
  preorderOnly: boolean;
  preorderEnabled: boolean;
  stock: number;
  segmentId: string | null;
  colors: unknown;
  sizes: unknown;
};

type LineItem = {
  productId: string;
  qty: number;
  color: string;
  size: string;
  /** Made-to-order pieces: the price agreed in the chat (text while typing). */
  price: string;
};

/** The price a made-to-order line starts with: its one shop price, else empty. */
const startPrice = (p: Product | undefined): string => {
  if (!p || !isMadeToOrder(p)) return "";
  const one = manualUnitPrice(p, true, null);
  return one === null ? "" : String(one);
};

const FREE_SHIPPING_THRESHOLD = 5000;

export default function ManualOrderForm({ products }: { products: Product[] }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [area, setArea] = useState("");
  const [city, setCity] = useState("Dhaka");
  const [postcode, setPostcode] = useState("");
  const [items, setItems] = useState<LineItem[]>([]);
  const [shippingFee, setShippingFee] = useState("0");
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState<OrderSource>("whatsapp");
  const [deposit, setDeposit] = useState("0");
  const [sendEmail, setSendEmail] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ orderId: string; number: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const productById = new Map(products.map((p) => [p.id, p]));

  /** The unit price the server will use (null: a made-to-order line still needs its price). */
  const unitFor = (it: LineItem): number | null => {
    const p = productById.get(it.productId);
    if (!p) return null;
    const made = isMadeToOrder(p);
    return manualUnitPrice(p, made, made ? parseInt(it.price, 10) || null : null);
  };
  const subtotal = items.reduce((s, it) => s + (unitFor(it) ?? 0) * it.qty, 0);
  const shipping = parseInt(shippingFee, 10) || 0;
  const depositPaid = parseInt(deposit, 10) || 0;
  const totals = manualTotals(subtotal, shipping, depositPaid);
  const total = totals.ok ? totals.collectBdt : subtotal + shipping;
  const hasEmail = email.trim() !== "";

  const addLine = () => {
    if (products.length === 0) return;
    const first = products[0];
    setItems((prev) => [...prev, { productId: first.id, qty: 1, color: "", size: "", price: startPrice(first) }]);
  };

  const updateLine = (idx: number, patch: Partial<LineItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeLine = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Restore every field to its initial value so "Create another" starts from
  // a blank form without forcing a full page reload.
  const resetForm = () => {
    setName(""); setEmail(""); setPhone("");
    setLine1(""); setArea(""); setCity("Dhaka"); setPostcode("");
    setItems([]); setShippingFee("0"); setNotes("");
    setSource("whatsapp"); setDeposit("0");
    setSendEmail(true); setError(null); setDone(null);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (items.length === 0) { setError("Add at least one piece."); return; }
    const unpriced = items.find((it) => unitFor(it) === null);
    if (unpriced) { setError(`Enter the price agreed for ${productById.get(unpriced.productId)?.name ?? "the piece"}.`); return; }
    if (!totals.ok) { setError(totals.error); return; }
    startTransition(async () => {
      const r = await createManualOrder({
        customer: {
          fullName: name.trim(),
          email: email.trim() || null,
          phone: phone.trim(),
        },
        source,
        depositPaidBdt: depositPaid,
        shipping: {
          line1: line1.trim(),
          area: area.trim() || null,
          city: city.trim(),
          postcode: postcode.trim() || null,
        },
        items: items.map((it) => ({
          productId: it.productId,
          qty: it.qty,
          color: it.color || null,
          size: it.size || null,
          unitPriceBdt: parseInt(it.price, 10) || null,
        })),
        shippingBdt: shipping,
        notes: notes.trim() || null,
        sendCustomerEmail: sendEmail && hasEmail,
      });
      if (r.ok) setDone({ orderId: r.orderId, number: r.number });
      else setError(r.error);
    });
  };

  if (done) {
    return (
      <div style={{ padding: 32, background: "#eef7ee", border: "1px solid #4caf50" }}>
        <h2 className="serif" style={{ fontSize: 28, color: "var(--purple-900)", margin: 0 }}>Order created.</h2>
        <p style={{ fontSize: 14, color: "var(--ink-soft)", margin: "8px 0" }}>
          Number: <b style={{ fontFamily: "var(--mono)" }}>{done.number}</b>
        </p>
        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <Link href="/admin/orders" className="btn btn-primary btn-sm">Back to orders</Link>
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>Create another</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "grid", gap: 18, maxWidth: 880 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end" }}>
        <div>
          <h1 className="admin-h1">New manual order</h1>
          <p className="admin-sub">An order taken on WhatsApp, a call or in person. Bouquets and other made-to-order pieces need no stock: type the price agreed in the chat. Pieces from the shelf take their stock as usual.</p>
        </div>
        <Link href="/admin/orders" className="btn btn-ghost btn-sm">Cancel</Link>
      </div>

      <fieldset style={{ border: "1px solid var(--line)", padding: 16 }}>
        <legend style={{ fontSize: 11, letterSpacing: ".15em", color: "var(--ink-soft)", textTransform: "uppercase", padding: "0 8px" }}>Customer</legend>
        <div className="row">
          <div className="field"><label>Full name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required minLength={1} maxLength={120} /></div>
          <div className="field"><label>Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required minLength={6} maxLength={40} placeholder="+8801XXXXXXXXX" /></div>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <div className="field">
            <label>Email (optional)</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} placeholder="customer@mail.co" />
          </div>
          <div className="field">
            <label>Came from</label>
            <select value={source} onChange={(e) => setSource(e.target.value as OrderSource)}>
              {ORDER_SOURCES.map((s) => <option key={s} value={s}>{ORDER_SOURCE_LABELS[s]}</option>)}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset style={{ border: "1px solid var(--line)", padding: 16 }}>
        <legend style={{ fontSize: 11, letterSpacing: ".15em", color: "var(--ink-soft)", textTransform: "uppercase", padding: "0 8px" }}>Delivery</legend>
        <div className="field"><label>Address line 1</label>
          <input value={line1} onChange={(e) => setLine1(e.target.value)} required minLength={1} maxLength={200} placeholder="House, road, building" /></div>
        <div className="row" style={{ marginTop: 8 }}>
          <div className="field"><label>Area</label>
            <input value={area} onChange={(e) => setArea(e.target.value)} maxLength={80} /></div>
          <div className="field"><label>City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} required minLength={1} maxLength={80} /></div>
          <div className="field"><label>Postcode</label>
            <input value={postcode} onChange={(e) => setPostcode(e.target.value)} maxLength={20} /></div>
        </div>
      </fieldset>

      <fieldset style={{ border: "1px solid var(--line)", padding: 16 }}>
        <legend style={{ fontSize: 11, letterSpacing: ".15em", color: "var(--ink-soft)", textTransform: "uppercase", padding: "0 8px" }}>Pieces</legend>

        {items.length === 0 && (
          <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "0 0 12px" }}>No pieces in this order yet.</p>
        )}

        {items.map((it, i) => {
          const p = productById.get(it.productId);
          const colorOptions = (p?.colors as string[] | null) ?? [];
          const sizeOptions = (p?.sizes as string[] | null) ?? [];
          const made = p ? isMadeToOrder(p) : false;
          return (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 110px 80px auto", gap: 8, alignItems: "end", marginBottom: 8 }}>
              <div className="field" style={{ margin: 0 }}>
                <label>Piece</label>
                <select value={it.productId} onChange={(e) => updateLine(i, { productId: e.target.value, qty: 1, color: "", size: "", price: startPrice(productById.get(e.target.value)) })}>
                  {products.map((p) => {
                    const pMade = isMadeToOrder(p);
                    const one = manualUnitPrice(p, pMade, null);
                    return (
                      <option key={p.id} value={p.id} disabled={!pMade && p.stock === 0}>
                        {p.name} ({p.sku}) · {pMade ? "made to order" : `${p.stock} in stock`}{one !== null ? ` · ${formatBdt(one)}` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Colour</label>
                {colorOptions.length > 0 ? (
                  <select value={it.color} onChange={(e) => updateLine(i, { color: e.target.value })}>
                    <option value="">-</option>
                    {colorOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                ) : (
                  <input value={it.color} onChange={(e) => updateLine(i, { color: e.target.value })} placeholder="-" />
                )}
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Size</label>
                {sizeOptions.length > 0 ? (
                  <select value={it.size} onChange={(e) => updateLine(i, { size: e.target.value })}>
                    <option value="">-</option>
                    {sizeOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                ) : (
                  <input value={it.size} onChange={(e) => updateLine(i, { size: e.target.value })} placeholder="-" />
                )}
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Price (৳)</label>
                {made ? (
                  <input type="number" min={1} value={it.price} onChange={(e) => updateLine(i, { price: e.target.value })} placeholder="Agreed" required />
                ) : (
                  <div style={{ padding: "10px 0", fontSize: 14 }}>{p ? formatBdt(p.priceBdt) : "-"}</div>
                )}
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Qty</label>
                <input type="number" min={1} max={made ? 50 : p?.stock ?? 50} value={it.qty} onChange={(e) => updateLine(i, { qty: parseInt(e.target.value, 10) || 1 })} />
              </div>
              <button type="button" className="icon-btn" onClick={() => removeLine(i)} title="Remove">
                <Icon name="x" size={12} />
              </button>
            </div>
          );
        })}

        <button type="button" className="btn btn-ghost btn-sm" onClick={addLine}>
          <Icon name="plus" size={12} /> Add piece
        </button>
      </fieldset>

      <fieldset style={{ border: "1px solid var(--line)", padding: 16 }}>
        <legend style={{ fontSize: 11, letterSpacing: ".15em", color: "var(--ink-soft)", textTransform: "uppercase", padding: "0 8px" }}>Totals</legend>
        <div className="row">
          <div className="field"><label>Shipping fee (৳, 0 = complimentary)</label>
            <input type="number" min={0} value={shippingFee} onChange={(e) => setShippingFee(e.target.value)} placeholder="80" /></div>
          <div className="field"><label>Deposit already paid (৳, bKash)</label>
            <input type="number" min={0} value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="0" /></div>
          <div className="field"><label>Subtotal</label>
            <div style={{ padding: "10px 0", fontSize: 14 }}>{formatBdt(subtotal)}</div></div>
          <div className="field"><label>Rider collects (cash)</label>
            <div style={{ padding: "10px 0", fontSize: 18, fontFamily: "var(--serif)", color: "var(--purple-900)" }}>{formatBdt(total)}</div></div>
        </div>
        {!totals.ok && <p style={{ fontSize: 12, color: "var(--err)", marginTop: 6 }}>{totals.error}</p>}
        {subtotal >= FREE_SHIPPING_THRESHOLD && shipping > 0 && (
          <p style={{ fontSize: 11, color: "var(--gold-deep)", marginTop: 6 }}>
            Note: subtotal is over {formatBdt(FREE_SHIPPING_THRESHOLD)}: storefront would normally complimentary-ship this.
          </p>
        )}
      </fieldset>

      <div className="field">
        <label>Internal notes (saved on order)</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} style={{ width: "100%", padding: 10, fontFamily: "inherit", fontSize: 14, border: "1px solid var(--line)" }} placeholder="e.g. customer called from Gulshan; prefers afternoon delivery" />
      </div>

      <label className="seg-check" style={hasEmail ? undefined : { opacity: 0.5 }}>
        <input type="checkbox" checked={sendEmail && hasEmail} disabled={!hasEmail} onChange={(e) => setSendEmail(e.target.checked)} />
        Email the customer the order confirmation with its tracking link{hasEmail ? "" : " (needs an email)"}
      </label>

      {error && <p style={{ color: "var(--err)", fontSize: 13 }}>{error}</p>}

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <Link href="/admin/orders" className="btn btn-ghost btn-sm">Cancel</Link>
        <button type="submit" className="btn btn-primary" disabled={pending || items.length === 0} style={{ minWidth: 200 }}>
          {pending ? "Creating…" : `Create order · ${formatBdt(total)}`}
        </button>
      </div>
    </form>
  );
}
