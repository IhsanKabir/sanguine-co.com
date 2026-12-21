"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type { PricedDesign } from "@/lib/builder/price";

interface Props {
  open: boolean;
  onClose: () => void;
  priced: PricedDesign;
  money: (n: number) => string;
  /** Advance if the bouquet is wanted within 48 hours, and for a later date. */
  advanceSoon: number;
  advanceLater: number;
  whatsappHref: string;
  onSend: () => void;
}

/**
 * The bouquet's price line by line, the advance, and the button that sends the design on
 * WhatsApp. First test: the shop confirms the date and takes the advance in the chat.
 */
export default function BuilderReview({ open, onClose, priced, money, advanceSoon, advanceLater, whatsappHref, onSend }: Props) {
  const t = useTranslations("builder");
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="bld-review" aria-labelledby="bld-review-title" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bld-review-body">
        <h2 id="bld-review-title">{t("reviewTitle")}</h2>
        <table>
          <tbody>
            {priced.lines.map((l, i) => (
              <tr key={i}>
                <th scope="row">{l.label}{l.qty > 1 && !l.label.includes(" x") && !l.label.includes("included") ? <small> × {l.qty}</small> : null}</th>
                <td>{money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th scope="row">{t("total")}</th><td>{money(priced.total)}</td></tr>
          </tfoot>
        </table>
        <ul className="bld-promises">
          <li>{t("advanceRule", { soon: money(advanceSoon), later: money(advanceLater) })}</li>
          <li>{t("sketchNote")}</li>
          <li>{t("madeFresh")}</li>
        </ul>
        <div className="bld-review-actions">
          <a className="bld-send" href={whatsappHref} target="_blank" rel="noopener noreferrer" onClick={onSend}>{t("sendWhatsapp")}</a>
          <button type="button" className="bld-ghost" onClick={onClose}>{t("keepEditing")}</button>
        </div>
      </div>
    </dialog>
  );
}
