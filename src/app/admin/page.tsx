import { eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifySessionToken } from "@/lib/admin-auth";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { saveCalibration } from "./actions";

export const dynamic = "force-dynamic";

interface CountRow {
  label: string | null;
  n: number;
}

async function getMetrics() {
  const db = getDb();

  const [totals] = (
    await db.execute(sql`
      SELECT
        (SELECT count(*) FROM users) AS total_users,
        (SELECT count(*) FROM users WHERE created_at >= now() - interval '1 day') AS new_today,
        (SELECT count(*) FROM users WHERE last_seen_at >= now() - interval '1 day') AS active_today,
        (SELECT count(*) FROM events WHERE created_at >= now() - interval '1 day') AS events_today
    `)
  ).rows as Record<string, string>[];

  const perDay = (
    await db.execute(sql`
      SELECT to_char(created_at::date, 'Mon DD') AS label, count(*)::int AS n
      FROM events
      WHERE created_at >= now() - interval '14 days'
      GROUP BY created_at::date
      ORDER BY created_at::date
    `)
  ).rows as unknown as CountRow[];

  const topCurrencies = (
    await db.execute(sql`
      SELECT currency AS label, count(*)::int AS n FROM users
      GROUP BY currency ORDER BY n DESC LIMIT 10
    `)
  ).rows as unknown as CountRow[];

  const topLanguages = (
    await db.execute(sql`
      SELECT language AS label, count(*)::int AS n FROM users
      GROUP BY language ORDER BY n DESC
    `)
  ).rows as unknown as CountRow[];

  const shopsByArea = (
    await db.execute(sql`
      SELECT coalesce(area_label, 'Unknown') AS label, count(*)::int AS n
      FROM events WHERE event_type = 'shops_searched'
      GROUP BY 1 ORDER BY n DESC LIMIT 15
    `)
  ).rows as unknown as CountRow[];

  const eventTypes = (
    await db.execute(sql`
      SELECT event_type AS label, count(*)::int AS n
      FROM events GROUP BY event_type ORDER BY n DESC
    `)
  ).rows as unknown as CountRow[];

  const [calRow] = await db.select().from(settings).where(eq(settings.key, "calibration")).limit(1);
  const calibration = (calRow?.value as { premiumAedPerGram?: number })?.premiumAedPerGram ?? 0;

  return { totals, perDay, topCurrencies, topLanguages, shopsByArea, eventTypes, calibration };
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <p className="text-sm text-zinc-400">{label}</p>
      <p className="mt-1 text-3xl font-semibold text-amber-400">{value}</p>
    </div>
  );
}

function CountTable({ title, rows }: { title: string; rows: CountRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <h2 className="mb-3 font-medium text-zinc-200">{title}</h2>
      {rows.length === 0 && <p className="text-sm text-zinc-500">No data yet.</p>}
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.label ?? "?"} className="text-sm">
            <div className="flex justify-between text-zinc-300">
              <span>{r.label}</span>
              <span className="text-zinc-400">{r.n}</span>
            </div>
            <div className="mt-1 h-1.5 rounded bg-zinc-800">
              <div
                className="h-1.5 rounded bg-amber-400"
                style={{ width: `${(r.n / max) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CalibrationCard({ current }: { current: number }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <h2 className="mb-3 font-medium text-zinc-200">Price Calibration</h2>
      <form action={saveCalibration}>
        <label className="block text-sm text-zinc-400 mb-1">
          Premium (AED per gram, applied to all karats)
        </label>
        <div className="flex gap-2">
          <input
            type="number"
            name="premiumAedPerGram"
            step="0.01"
            defaultValue={current}
            className="w-32 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100"
          />
          <button
            type="submit"
            className="rounded-lg bg-amber-500 px-4 py-1.5 text-sm font-medium text-zinc-950 hover:bg-amber-400"
          >
            Save
          </button>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          0 = no adjustment. Positive = raise site/bot prices. Applies live, no redeploy needed.
        </p>
      </form>
    </div>
  );
}

export default async function AdminPage() {
  const cookieStore = await cookies();
  if (!verifySessionToken(cookieStore.get("admin_session")?.value)) {
    redirect("/admin/login");
  }

  const { totals, perDay, topCurrencies, topLanguages, shopsByArea, eventTypes, calibration } =
    await getMetrics();

  return (
    <main dir="ltr" lang="en" className="min-h-screen bg-zinc-950 p-6 text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-6">
        <h1 className="text-2xl font-semibold">🥇 Gold Bot — Insights</h1>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard label="Total users" value={totals.total_users} />
          <StatCard label="New today" value={totals.new_today} />
          <StatCard label="Active today" value={totals.active_today} />
          <StatCard label="Messages today" value={totals.events_today} />
        </div>

        <CalibrationCard current={calibration} />

        <div className="grid gap-4 md:grid-cols-2">
          <CountTable title="Activity — last 14 days" rows={perDay} />
          <CountTable title="What people do" rows={eventTypes} />
          <CountTable title="Top currencies" rows={topCurrencies} />
          <CountTable title="Languages" rows={topLanguages} />
          <CountTable title="Shop searches by area" rows={shopsByArea} />
        </div>
      </div>
    </main>
  );
}
