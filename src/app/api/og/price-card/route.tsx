import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";
import {
  getDisplayPrices,
  getDubaiRetailDisplayPrices,
  getDailyHistory,
  getCalibration,
  getPriceContext,
  calibratedGramPrice,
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

  const ctx = await getPriceContext();
  const [payload, retailPayload, history, premium, fontData] =
    await Promise.all([
      getDisplayPrices(ctx),
      getDubaiRetailDisplayPrices(ctx.current.fxRates),
      getDailyHistory(14),
      getCalibration(),
      loadFonts(req.nextUrl.origin),
    ]);

  // Default to Dubai retail (the site's default face); fall back to spot.
  const retailRows =
    retailPayload?.byCurrency[currency]?.rows ??
    retailPayload?.byCurrency.AED?.rows;
  const useRetail = !!retailRows && retailRows.length > 0;

  const spotData = payload.byCurrency[currency] ?? payload.byCurrency.AED;

  let price24: number;
  let changeStr: string | null = null;
  let isUp: boolean | null = null;

  if (useRetail) {
    // Retail has no day-over-day history yet — match the site, which shows
    // no delta badge in retail mode.
    price24 = (retailRows.find((r) => r.karat === "24") ?? retailRows[0]).perGram;
  } else {
    price24 = spotData.rows.find((r) => r.carat === "24")!.perGram;
    const change = spotData.change;
    isUp = change ? change.pct >= 0 : null;
    changeStr =
      change && Math.abs(change.pct) >= 0.01
        ? `${isUp ? "+" : ""}${change.pct.toFixed(2)}%`
        : null;
  }

  // Sparkline: global 14-day trend, calibrated to match the site.
  const sparkPoints = history.map((b) => {
    const fx = b.fxRates[currency] ?? b.fxRates.AED ?? 3.6725;
    const aedRate = b.fxRates.AED ?? 3.6725;
    return calibratedGramPrice(b.spotUsdOz, fx, "24", premium, aedRate);
  });

  const title = isAr ? "سعر الذهب اليوم" : "Gold Price Today";
  const perGramLabel = isAr ? `${currency} / غرام` : `${currency} / gram`;
  const karatLabel = isAr ? "عيار 24" : "24K";
  const sourceLabel = useRetail
    ? isAr
      ? "أسعار دبي · سنشري جولد"
      : "Dubai retail · Century Gold"
    : isAr
      ? "السعر العالمي الفوري"
      : "Global spot price";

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
      name: "Almarai",
      data: fontData.regular,
      style: "normal" as const,
      weight: 400 as const,
    },
    {
      name: "Almarai",
      data: fontData.bold,
      style: "normal" as const,
      weight: 700 as const,
    },
  ];

  const GOLD = "#C9A227";
  const INK = "#1C1917";
  const GOLD_TEXT = "#E6C34A";
  // Buyer framing: price down = green (cheaper), price up = red.
  const UP_BG = "#FEE4E2";
  const UP_FG = "#B42318";
  const DOWN_BG = "#DCFCE7";
  const DOWN_FG = "#15803D";

  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#FBF9F3",
          fontFamily: "Almarai, system-ui",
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
                color: INK,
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
              direction: isAr ? "rtl" : "ltr",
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
          {/* Karat pill — charcoal + gold, matching the site's active state */}
          <div
            style={{
              display: "flex",
              backgroundColor: INK,
              color: GOLD_TEXT,
              fontSize: 22,
              fontWeight: 700,
              padding: "8px 28px",
              borderRadius: 28,
              direction: isAr ? "rtl" : "ltr",
            }}
          >
            {karatLabel}
          </div>

          {/* Big price */}
          <span
            style={{
              fontSize: 148,
              color: INK,
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: -4,
              display: "flex",
              marginTop: 12,
            }}
          >
            {fmt(price24)}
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
              style={{
                fontSize: 28,
                color: "#78716C",
                display: "flex",
                direction: isAr ? "rtl" : "ltr",
              }}
            >
              {perGramLabel}
            </span>
            {changeStr ? (
              <span
                style={{
                  display: "flex",
                  fontSize: 24,
                  fontWeight: 700,
                  color: isUp ? UP_FG : DOWN_FG,
                  backgroundColor: isUp ? UP_BG : DOWN_BG,
                  padding: "6px 20px",
                  borderRadius: 24,
                }}
              >
                {isUp ? "▲" : "▼"} {changeStr}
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
                    Math.round(((p - sparkMin) / sparkRange) * (SPARK_H - 4)) +
                      4,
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

        {/* FOOTER — source + timestamp */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 12,
            padding: "0 64px 36px 64px",
          }}
        >
          <span
            style={{
              fontSize: 24,
              color: "#A8A29E",
              display: "flex",
              direction: isAr ? "rtl" : "ltr",
            }}
          >
            {sourceLabel}
          </span>
          <span style={{ fontSize: 24, color: "#D6D3D1", display: "flex" }}>
            ·
          </span>
          <span style={{ fontSize: 24, color: "#A8A29E", display: "flex" }}>
            {dubaiTime} UAE
          </span>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts },
  );
}
