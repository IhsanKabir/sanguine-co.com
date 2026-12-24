import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/** How far back the counts and the list go. */
const DAYS = 30;
const LIST_LIMIT = 30;
const BUILD_PATHS = ["/build", "/en/build", "/bn/build"];

interface SentRow {
  created_at: string | Date;
  design: string | null;
  total: number | null;
  stems: number | null;
  locale: string | null;
}

interface Counts {
  visits: number;
  sends: number;
}

/** drizzle's execute() has returned both `Row[]` and `{ rows }` across driver versions. */
function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return ((result as { rows?: T[] }).rows ?? []);
}

async function readSends(): Promise<{ counts: Counts; rows: SentRow[] }> {
  // ISO string, not a Date: postgres.js rejects Date params in raw sql (see admin/behavior).
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const paths = sql.join(BUILD_PATHS.map((p) => sql`${p}`), sql`, `);
  const [countRes, listRes] = await Promise.all([
    db.execute(sql`
      select
        count(*) filter (where type = 'page_view' and path in (${paths}))::int as visits,
        count(*) filter (where type = 'builder_send')::int as sends
      from events
      where not is_staff and created_at >= ${since}::timestamptz`),
    db.execute(sql`
      select created_at, payload->>'design' as design, (payload->>'total')::int as total,
        (payload->>'stems')::int as stems, payload->>'locale' as locale
      from events
      where type = 'builder_send' and not is_staff and created_at >= ${since}::timestamptz
      order by created_at desc
      limit ${LIST_LIMIT}`),
  ]);
  return { counts: rowsOf<Counts>(countRes)[0] ?? { visits: 0, sends: 0 }, rows: rowsOf<SentRow>(listRes) };
}

const when = (at: string | Date): string =>
  new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Admin, Bouquet builder: how many people opened the builder and how many sent a design on
 * WhatsApp, with each sent design one tap away (to match it to the WhatsApp chat).
 */
export default async function BuilderSends() {
  let data: Awaited<ReturnType<typeof readSends>>;
  try {
    data = await readSends();
  } catch (err) {
    console.error("[admin/builder] could not read sent designs", err);
    return <div className="panel"><h3>Designs sent</h3><p>Could not load just now. Please refresh in a moment.</p></div>;
  }
  const { counts, rows } = data;
  return (
    <div className="panel">
      <h3>Designs sent (last {DAYS} days)</h3>
      <p style={{ color: "var(--ink-soft)", marginTop: 0 }}>
        {counts.sends} sent on WhatsApp (each tap of Send counts, so one customer can send twice) from {counts.visits} builder visits. Visits count only people who accepted cookies,
        so the real number is higher. Your own browser is left out.
      </p>
      {rows.length === 0 ? <p>No designs sent yet.</p> : (
        <div className="table" style={{ border: "none" }}>
          <table>
            <thead><tr><th>Sent</th><th>Stems</th><th>Total</th><th>Design</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r.created_at) + (r.design ?? "")}>
                  <td>{when(r.created_at)}</td>
                  <td>{r.stems ?? ""}</td>
                  <td>{r.total == null ? "" : `৳${r.total.toLocaleString("en-IN")}`}</td>
                  <td>{r.design
                    ? <a href={`/${r.locale === "bn" ? "bn" : "en"}/build?${r.design}`} target="_blank" rel="noopener noreferrer">Open design</a>
                    : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
