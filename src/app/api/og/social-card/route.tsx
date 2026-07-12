import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";
import {
  getDailyHistory,
  getCalibration,
  getPriceContext,
  getDubaiRetailDisplayPrices,
  calibratedGramPrice,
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

export interface VerdictResult {
  emoji: string;
  label: string;
  bgColor: string;
  textColor: string;
}

export function getVerdict(todayPrice24: number, avgPrice24: number): VerdictResult {
  const diff = (todayPrice24 - avgPrice24) / avgPrice24;
  if (diff < -0.003) {
    return { emoji: "🟢", label: "فرصة شراء", bgColor: "#15803D", textColor: "#FFFFFF" };
  } else if (diff > 0.003) {
    return { emoji: "🔴", label: "انتظر", bgColor: "#B42318", textColor: "#FFFFFF" };
  } else {
    return { emoji: "⚪", label: "مستقر", bgColor: "#6B7280", textColor: "#FFFFFF" };
  }
}

export async function GET(req: NextRequest) {
  const GOLD = "#C9A227";
  const INK = "#1C1917";
  const GOLD_TEXT = "#E6C34A";

  const [ctx, premium, history, fontData] = await Promise.all([
    getPriceContext(),
    getCalibration(),
    getDailyHistory(30),
    loadFonts(req.nextUrl.origin),
  ]);

  const retailPayload = await getDubaiRetailDisplayPrices(ctx.current.fxRates);
  const retailRows = retailPayload?.byCurrency.AED?.rows ?? [];

  // Get today's Dubai retail AED prices for all 4 karats
  const karats = ["24", "22", "21", "18"] as const;

  const aedRate = ctx.current.fxRates.AED ?? 3.6725;

  const prices: Record<string, number> = {};
  if (retailRows.length > 0) {
    for (const row of retailRows) {
      prices[row.karat] = row.perGram;
    }
  } else {
    // Fall back to spot
    for (const karat of karats) {
      prices[karat] = calibratedGramPrice(
        ctx.current.spotUsdOz,
        aedRate,
        karat,
        premium,
        aedRate,
      );
    }
  }

  // Compute 30-day average of calibrated 24k AED price
  const avg24k =
    history.length > 0
      ? history.reduce((sum, b) => {
          const fx = b.fxRates.AED ?? 3.6725;
          return sum + calibratedGramPrice(b.spotUsdOz, fx, "24", premium, fx);
        }, 0) / history.length
      : prices["24"];

  const verdict = getVerdict(prices["24"], avg24k);

  // Day change using yesterday's 24k price
  const yesterday = history.length >= 2 ? history[history.length - 2] : null;
  let changeStr = "";
  let changeUp = false;
  if (yesterday) {
    const yFx = yesterday.fxRates.AED ?? 3.6725;
    const yPrice = calibratedGramPrice(yesterday.spotUsdOz, yFx, "24", premium, yFx);
    const pct = ((prices["24"] - yPrice) / yPrice) * 100;
    if (Math.abs(pct) >= 0.01) {
      changeUp = pct > 0;
      changeStr = `${changeUp ? "📈" : "📉"} ${changeUp ? "ارتفع" : "نزل"} ${Math.abs(pct).toFixed(1)}% منذ الأمس`;
    }
  }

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

  return new ImageResponse(
    (
      <div
        style={{
          width: 1080,
          height: 1080,
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#FBF9F3",
          fontFamily: "Almarai, system-ui",
        }}
      >
        {/* Top gold bar */}
        <div
          style={{
            width: 1080,
            height: 8,
            backgroundColor: GOLD,
            display: "flex",
          }}
        />

        {/* Verdict Badge */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            paddingTop: 60,
            paddingBottom: 30,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              backgroundColor: verdict.bgColor,
              color: verdict.textColor,
              fontSize: 56,
              fontWeight: 700,
              paddingTop: 20,
              paddingBottom: 20,
              paddingLeft: 48,
              paddingRight: 48,
              borderRadius: 60,
              direction: "rtl",
            }}
          >
            <span style={{ display: "flex" }}>{verdict.emoji}</span>
            <span style={{ display: "flex" }}>{verdict.label}</span>
          </div>
        </div>

        {/* Divider */}
        <div
          style={{
            width: 900,
            height: 2,
            backgroundColor: "#E7E5E4",
            display: "flex",
            marginLeft: 90,
          }}
        />

        {/* Karat prices */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "30px 80px",
            gap: 12,
            direction: "rtl",
          }}
        >
          {karats.map((karat) => (
            <div
              key={karat}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                width: "100%",
                backgroundColor: karat === "24" ? INK : "#F5F5F4",
                color: karat === "24" ? GOLD_TEXT : INK,
                borderRadius: 16,
                paddingTop: 20,
                paddingBottom: 20,
                paddingLeft: 40,
                paddingRight: 40,
              }}
            >
              <span
                style={{
                  display: "flex",
                  fontSize: 38,
                  fontWeight: 700,
                }}
              >
                {`عيار ${karat}`}
              </span>
              <span
                style={{
                  display: "flex",
                  fontSize: 38,
                  fontWeight: 700,
                  direction: "ltr",
                }}
              >
                {fmt(prices[karat])} <span style={{ display: "flex", marginRight: 8, opacity: 0.7, fontSize: 28 }}>AED/غرام</span>
              </span>
            </div>
          ))}
        </div>

        {/* Divider */}
        <div
          style={{
            width: 900,
            height: 2,
            backgroundColor: "#E7E5E4",
            display: "flex",
            marginLeft: 90,
          }}
        />

        {/* Change badge */}
        {changeStr ? (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              paddingTop: 24,
              paddingBottom: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                fontSize: 34,
                fontWeight: 700,
                color: changeUp ? "#15803D" : "#B42318",
                backgroundColor: changeUp ? "#DCFCE7" : "#FEE4E2",
                paddingTop: 12,
                paddingBottom: 12,
                paddingLeft: 32,
                paddingRight: 32,
                borderRadius: 40,
                direction: "rtl",
              }}
            >
              {changeStr}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", height: 24 }} />
        )}

        {/* CTA + domain */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            flexGrow: 1,
            gap: 8,
            direction: "rtl",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 30,
              color: "#78716C",
              fontWeight: 400,
            }}
          >
            {"انشره لمن يريد شراء الذهب 👇"}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 32,
              fontWeight: 700,
              color: GOLD,
            }}
          >
            <span style={{ display: "flex" }}>🌐</span>
            <span style={{ display: "flex" }}>gold24price.com</span>
          </div>
        </div>

        {/* Bottom gold bar */}
        <div
          style={{
            width: 1080,
            height: 8,
            backgroundColor: GOLD,
            display: "flex",
          }}
        />
      </div>
    ),
    { width: 1080, height: 1080, fonts },
  );
}
