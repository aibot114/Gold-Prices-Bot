import { ImageResponse } from "next/og";
import { getDisplayPrices, getDailyHistory, gramPrice } from "@/lib/prices";

export const dynamic = "force-dynamic";

function fmt(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export async function GET() {
  const [payload, history] = await Promise.all([
    getDisplayPrices(),
    getDailyHistory(14),
  ]);

  const data = payload.byCurrency.AED ?? Object.values(payload.byCurrency)[0];
  const price24 = data.rows.find((r) => r.carat === "24")!;
  const change = data.change;
  const isUp = change ? change.pct >= 0 : null;
  const changeStr =
    change && Math.abs(change.pct) >= 0.01
      ? `${isUp ? "+" : ""}${change.pct.toFixed(2)}%`
      : null;

  const sparkPoints = history.map((b) => {
    const fx = b.fxRates.AED ?? 3.6725;
    return gramPrice(b.spotUsdOz, fx, "24");
  });
  const sparkMin = sparkPoints.length > 1 ? Math.min(...sparkPoints) : 0;
  const sparkMax = sparkPoints.length > 1 ? Math.max(...sparkPoints) : 1;
  const sparkRange = sparkMax - sparkMin || 1;

  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#F5F0E4",
        }}
      >
        <span style={{ fontSize: 20, color: "#8A7F63", display: "flex" }}>
          Gold Price Today
        </span>
        <span style={{ fontSize: 104, color: "#231F14", fontWeight: 700, display: "flex", marginTop: 8, letterSpacing: -2 }}>
          {fmt(price24.perGram)}
        </span>
        <span style={{ fontSize: 21, color: "#8A7F63", display: "flex", marginTop: 6 }}>
          AED / gram
        </span>
        {changeStr ? (
          <div style={{ display: "flex", fontSize: 19, fontWeight: 700, color: isUp ? "#1A8C4E" : "#C0392B", backgroundColor: isUp ? "#E8F7EE" : "#FAEAE8", padding: "4px 14px", borderRadius: 20, marginTop: 10 }}>
            {changeStr}
          </div>
        ) : null}
        {sparkPoints.length > 1 ? (
          <div style={{ display: "flex", alignItems: "flex-end", gap: 3, marginTop: 20 }}>
            {sparkPoints.map((p, i) => {
              const h = Math.max(4, Math.round(((p - sparkMin) / sparkRange) * 40) + 4);
              return (
                <div key={i} style={{ display: "flex", width: 22, height: h, backgroundColor: "#C9A227", borderRadius: 3 }} />
              );
            })}
          </div>
        ) : null}
        <span style={{ fontSize: 14, color: "#AAA090", display: "flex", marginTop: 20 }}>
          {sparkPoints.length} data points loaded
        </span>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
