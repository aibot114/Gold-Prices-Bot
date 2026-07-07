import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";
import {
  getDisplayPrices,
  getDailyHistory,
  gramPrice,
  type SiteCurrency,
} from "@/lib/prices";

export const dynamic = "force-dynamic";

function fmt(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

async function loadFonts(
  origin: string,
): Promise<{ regular: ArrayBuffer; bold: ArrayBuffer }> {
  const [regular, bold] = await Promise.all([
    fetch(`${origin}/fonts/Almarai-Regular.ttf`).then((r) => r.arrayBuffer()),
    fetch(`${origin}/fonts/Almarai-Bold.ttf`).then((r) => r.arrayBuffer()),
  ]);
  return { regular, bold };
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const lang = searchParams.get("lang") === "en" ? "en" : "ar";
  const currency = (searchParams.get("currency") ?? "AED") as SiteCurrency;
  const isAr = lang === "ar";

  const [payload, history, fontData] = await Promise.all([
    getDisplayPrices(),
    getDailyHistory(14),
    loadFonts(req.nextUrl.origin),
  ]);

  const data = payload.byCurrency[currency] ?? payload.byCurrency.AED;
  const rows = data.rows;
  const price24 = rows.find((r) => r.carat === "24")!;
  const change = data.change;

  const sparkPoints = history.map((b) => {
    const fx = b.fxRates[currency] ?? b.fxRates.AED ?? 3.6725;
    return gramPrice(b.spotUsdOz, fx, "24");
  });

  const isUp = change ? change.pct >= 0 : null;
  const changeStr =
    change && Math.abs(change.pct) >= 0.01
      ? `${isUp ? "+" : ""}${change.pct.toFixed(2)}%`
      : null;

  const title = isAr ? "سعر الذهب اليوم" : "Gold Price Today";
  const perGramLabel = isAr ? `${currency} / غرام` : `${currency} / gram`;
  const karatLabel = isAr ? "عيار ٢٤" : "24K";

  const dubaiTime = new Date().toLocaleString("en-GB", {
    timeZone: "Asia/Dubai",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const SPARK_W = 480;
  const SPARK_H = 52;
  const sparkMin = sparkPoints.length > 1 ? Math.min(...sparkPoints) : 0;
  const sparkMax = sparkPoints.length > 1 ? Math.max(...sparkPoints) : 1;
  const sparkRange = sparkMax - sparkMin || 1;
  const barGap = 3;
  const barW =
    sparkPoints.length > 1
      ? Math.floor(
          (SPARK_W - barGap * (sparkPoints.length - 1)) / sparkPoints.length,
        )
      : 8;

  const fonts = [
    {
      name: "NotoKufi",
      data: fontData.regular,
      style: "normal" as const,
      weight: 400 as const,
    },
    {
      name: "NotoKufi",
      data: fontData.bold,
      style: "normal" as const,
      weight: 700 as const,
    },
  ];

  const GOLD = "#C9A227";
  const GOLD_LIGHT = "#F5EFD6";

  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#FBF9F3",
          fontFamily: "NotoKufi, system-ui",
          position: "relative",
        }}
      >
        {/* Top gold bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 5,
            backgroundColor: GOLD,
            display: "flex",
          }}
        />

        {/* Bottom gold bar */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            width: 1200,
            height: 4,
            backgroundColor: GOLD,
            display: "flex",
          }}
        />

        {/* HEADER */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "40px 64px 0 64px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <img
              src={`${req.nextUrl.origin}/logo.png`}
              width={52}
              height={52}
              style={{ borderRadius: 10 }}
            />
            <span
              style={{
                fontSize: 28,
                color: "#1C1917",
                fontWeight: 700,
                display: "flex",
              }}
            >
              gold24price.com
            </span>
          </div>
          <span
            style={{
              fontSize: 26,
              color: "#78716C",
              display: "flex",
            }}
          >
            {title}
          </span>
        </div>

        {/* MAIN CONTENT — centered */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flexGrow: 1,
            alignItems: "center",
            justifyContent: "center",
            padding: "0 64px",
          }}
        >
          {/* Karat badge */}
          <div
            style={{
              display: "flex",
              backgroundColor: GOLD,
              color: "#FFFFFF",
              fontSize: 22,
              fontWeight: 700,
              padding: "8px 28px",
              borderRadius: 28,
            }}
          >
            {karatLabel}
          </div>

          {/* Big price */}
          <span
            style={{
              fontSize: 148,
              color: "#1C1917",
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: -4,
              display: "flex",
              marginTop: 12,
            }}
          >
            {fmt(price24.perGram)}
          </span>

          {/* Currency + change badge */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              marginTop: 8,
            }}
          >
            <span
              style={{ fontSize: 28, color: "#78716C", display: "flex" }}
            >
              {perGramLabel}
            </span>
            {changeStr ? (
              <span
                style={{
                  display: "flex",
                  fontSize: 24,
                  fontWeight: 700,
                  color: GOLD,
                  backgroundColor: GOLD_LIGHT,
                  padding: "6px 20px",
                  borderRadius: 24,
                }}
              >
                {changeStr}
              </span>
            ) : null}
          </div>

          {/* Sparkline */}
          {sparkPoints.length > 1 ? (
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                width: SPARK_W,
                height: SPARK_H,
                gap: barGap,
                marginTop: 24,
              }}
            >
              {sparkPoints.map((p, i) => {
                const h =
                  Math.max(
                    4,
                    Math.round(
                      ((p - sparkMin) / sparkRange) * (SPARK_H - 4),
                    ) + 4,
                  );
                return (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      width: barW,
                      height: h,
                      backgroundColor: GOLD,
                      borderRadius: 3,
                      opacity: i === sparkPoints.length - 1 ? 1 : 0.45,
                    }}
                  />
                );
              })}
            </div>
          ) : null}
        </div>

        {/* FOOTER — big timestamp */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            padding: "0 64px 36px 64px",
          }}
        >
          <span
            style={{
              fontSize: 24,
              color: "#A8A29E",
              display: "flex",
            }}
          >
            {dubaiTime} UAE
          </span>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts },
  );
}
