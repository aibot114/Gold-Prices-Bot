import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";
import {
  getDailyHistory,
  getCalibration,
  getPriceContext,
  getDubaiRetailDisplayPrices,
  calibratedGramPrice,
} from "@/lib/prices";

export const dynamic = "force-dynamic"; // cache-bust

function fmt(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

async function loadFonts(origin: string): Promise<{
  almaraiRegular: ArrayBuffer;
  almaraiBold: ArrayBuffer;
  playfair: ArrayBuffer;
  inter: ArrayBuffer;
}> {
  const [almaraiRegular, almaraiBold, playfair, inter] = await Promise.all([
    fetch(`${origin}/fonts/Almarai-Regular.ttf`).then((r) => r.arrayBuffer()),
    fetch(`${origin}/fonts/Almarai-Bold.ttf`).then((r) => r.arrayBuffer()),
    fetch(`${origin}/fonts/PlayfairDisplay-Black.ttf`).then((r) => r.arrayBuffer()),
    fetch(`${origin}/fonts/Inter-SemiBold.ttf`).then((r) => r.arrayBuffer()),
  ]);
  return { almaraiRegular, almaraiBold, playfair, inter };
}

interface VerdictResult {
  labelAr: string;
  labelEn: string;
  bgColor: string;
  subtitleAr: string;
  subtitleEn: string;
  dotColor: string;
  // Legacy fields used by ig-post cron
  emoji: string;
  label: string;
}

export function getVerdict(todayPrice24: number, avgPrice24: number): VerdictResult {
  const diff = (todayPrice24 - avgPrice24) / avgPrice24;
  if (diff < -0.003) {
    return {
      labelAr: "فرصة شراء",
      labelEn: "BUY OPPORTUNITY",
      bgColor: "#0F5132",
      subtitleAr: "أرخص من متوسط الشهر",
      subtitleEn: "Below monthly average",
      dotColor: "#0F5132",
      emoji: "🟢",
      label: "فرصة شراء",
    };
  } else if (diff > 0.003) {
    return {
      labelAr: "انتظر",
      labelEn: "WAIT",
      bgColor: "#7F1D1D",
      subtitleAr: "أعلى من متوسط الشهر",
      subtitleEn: "Above monthly average",
      dotColor: "#B42318",
      emoji: "🔴",
      label: "انتظر",
    };
  } else {
    return {
      labelAr: "مستقر",
      labelEn: "STABLE",
      bgColor: "#44403C",
      subtitleAr: "قريب من متوسط الشهر",
      subtitleEn: "Near monthly average",
      dotColor: "#78716C",
      emoji: "⚪",
      label: "مستقر",
    };
  }
}

function getDubaiDate(): { arabicDay: string; englishTime: string } {
  const now = new Date(Date.now() + 4 * 60 * 60 * 1000); // UTC+4 Dubai
  const arabicDays = [
    "الأحد",
    "الاثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
  ];
  const arabicMonths = [
    "يناير",
    "فبراير",
    "مارس",
    "أبريل",
    "مايو",
    "يونيو",
    "يوليو",
    "أغسطس",
    "سبتمبر",
    "أكتوبر",
    "نوفمبر",
    "ديسمبر",
  ];
  const day = now.getUTCDay();
  const date = now.getUTCDate();
  const month = now.getUTCMonth();
  const hours = now.getUTCHours();
  const minutes = now.getUTCMinutes();
  const ampm = hours >= 12 ? "PM" : "AM";
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  const mm = String(minutes).padStart(2, "0");

  return {
    arabicDay: `${arabicDays[day]} ${date} ${arabicMonths[month]}`,
    englishTime: `${h12}:${mm} ${ampm} · Dubai`,
  };
}

// Compute sparkline 30 points and return SVG path strings
function buildSparkline(
  history: { spotUsdOz: number; fxRates: Record<string, number> }[],
  premium: Parameters<typeof calibratedGramPrice>[3],
): { fillPath: string; strokePath: string; endX: number; endY: number } {
  if (history.length < 2) {
    return {
      fillPath: "M0,21 L380,21 L380,42 L0,42 Z",
      strokePath: "M0,21 L380,21",
      endX: 380,
      endY: 21,
    };
  }
  const prices = history.map((b) => {
    const fx = b.fxRates?.AED ?? 3.6725;
    return calibratedGramPrice(b.spotUsdOz, fx, "24", premium, fx);
  });
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const range = maxP - minP || 1;
  const W = 380;
  const H = 42;
  const pad = 3;
  const points = prices.map((p, i) => {
    const x = (i / (prices.length - 1)) * W;
    const y = pad + ((maxP - p) / range) * (H - pad * 2);
    return { x, y };
  });
  const strokePath = points
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");
  const last = points[points.length - 1];
  const fillPath = `${strokePath} L${W},${H} L0,${H} Z`;
  return { fillPath, strokePath, endX: last.x, endY: last.y };
}

export async function GET(req: NextRequest) {
  const [ctx, premium, history, fontData] = await Promise.all([
    getPriceContext(),
    getCalibration(),
    getDailyHistory(30),
    loadFonts(req.nextUrl.origin),
  ]);

  const retailPayload = await getDubaiRetailDisplayPrices(ctx.current.fxRates);
  const retailRows = retailPayload?.byCurrency.AED?.rows ?? [];

  const karats = ["24", "22", "21", "18"] as const;
  const aedRate = ctx.current.fxRates.AED ?? 3.6725;

  const prices: Record<string, number> = {};
  if (retailRows.length > 0) {
    for (const row of retailRows) {
      prices[row.karat] = row.perGram;
    }
  } else {
    for (const karat of karats) {
      prices[karat] = calibratedGramPrice(
        ctx.current.spotUsdOz,
        aedRate,
        karat,
        premium,
        aedRate
      );
    }
  }

  const avg24k =
    history.length > 0
      ? history.reduce((sum, b) => {
          const fx = b.fxRates?.AED ?? 3.6725;
          return sum + calibratedGramPrice(b.spotUsdOz, fx, "24", premium, fx);
        }, 0) / history.length
      : prices["24"];

  const verdict = getVerdict(prices["24"], avg24k);

  // Day-over-day change
  const yesterday = history.length >= 2 ? history[history.length - 2] : null;
  let changePct = 0;
  let changeUp = false;
  let showChange = false;
  if (yesterday) {
    const yFx = yesterday.fxRates?.AED ?? 3.6725;
    const yPrice = calibratedGramPrice(yesterday.spotUsdOz, yFx, "24", premium, yFx);
    changePct = ((prices["24"] - yPrice) / yPrice) * 100;
    if (Math.abs(changePct) >= 0.01) {
      changeUp = changePct > 0;
      showChange = true;
    }
  }

  const sparkline = buildSparkline(history, premium);
  const { arabicDay, englishTime } = getDubaiDate();

  // compute month label for left x-axis label (30 days ago)
  const thirtyDaysAgo = new Date(Date.now() + 4 * 60 * 60 * 1000 - 29 * 24 * 60 * 60 * 1000);
  const arabicMonths = [
    "يناير","فبراير","مارس","أبريل","مايو","يونيو",
    "يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر",
  ];
  const startLabel = `${thirtyDaysAgo.getUTCDate()} ${arabicMonths[thirtyDaysAgo.getUTCMonth()]}`;

  const fonts = [
    { name: "Almarai", data: fontData.almaraiRegular, style: "normal" as const, weight: 400 as const },
    { name: "Almarai", data: fontData.almaraiBold, style: "normal" as const, weight: 700 as const },
    { name: "Playfair", data: fontData.playfair, style: "normal" as const, weight: 900 as const },
    { name: "Inter", data: fontData.inter, style: "normal" as const, weight: 600 as const },
  ];

  // Scale factor: 2.5x from 432×540 mockup to 1080×1350
  // Key measurements (scaled):
  // top bar: 15px
  // padding horizontal: 55
  // header: brand Playfair 50px, sub 22px, date 27px
  // verdict pill: 65px Arabic, 27px English
  // big price: 205px Playfair
  // sparkline: 105px height
  // karat cards: 55px Playfair price
  // CTA band: 32px Arabic, 22px English, 55px URL

  return new ImageResponse(
    (
      <div
        style={{
          width: 1080,
          height: 1350,
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#F5F0E8",
          fontFamily: "Almarai, sans-serif",
          color: "#1C1917",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* 1. Top gold bar */}
        <div
          style={{
            height: 15,
            display: "flex",
            background: "linear-gradient(90deg,#C9A227 0%,#F4D06F 50%,#C9A227 100%)",
            flexShrink: 0,
          }}
        />

        {/* 2. Header row */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "35px 55px 25px 55px",
            borderBottom: "1px solid rgba(28,25,23,0.15)",
            flexShrink: 0,
          }}
        >
          {/* Brand (RTL: brand on right = flex start in LTR here, so we keep cols as-is) */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            <div
              style={{
                display: "flex",
                fontFamily: "Playfair",
                fontSize: 50,
                fontWeight: 900,
                color: "#1C1917",
                lineHeight: 1,
                letterSpacing: "-1px",
              }}
            >
              <span style={{ display: "flex" }}>gold24price</span>
              <span style={{ display: "flex", color: "#C9A227" }}>.com</span>
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: "Inter",
                fontSize: 22,
                color: "#8a7a6a",
                marginTop: 7,
                letterSpacing: "2px",
              }}
            >
              Daily UAE Gold Rates · Live
            </div>
          </div>
          {/* Date */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <div
              style={{
                display: "flex",
                fontFamily: "Almarai",
                fontSize: 27,
                color: "#5a4a3a",
                fontWeight: 700,
              }}
            >
              {arabicDay}
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: "Inter",
                fontSize: 22,
                color: "#8a7a6a",
                marginTop: 5,
              }}
            >
              {englishTime}
            </div>
          </div>
        </div>

        {/* 3. Verdict section */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "40px 55px 15px 55px",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              backgroundColor: verdict.bgColor,
              color: "#F5F0E8",
              padding: "25px 70px",
              borderRadius: 15,
              boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
            }}
          >
            <div
              style={{
                display: "flex",
                fontFamily: "Almarai",
                fontSize: 65,
                fontWeight: 700,
                lineHeight: 1,
              }}
            >
              {verdict.labelAr}
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: "Inter",
                fontSize: 27,
                fontWeight: 600,
                letterSpacing: "6px",
                marginTop: 10,
                opacity: 0.85,
              }}
            >
              {verdict.labelEn}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 20,
              fontFamily: "Almarai",
              fontSize: 30,
              color: "#8a7a6a",
            }}
          >
            {verdict.subtitleAr} · {verdict.subtitleEn}
          </div>
        </div>

        {/* 4. Big 24K price */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "15px 55px 10px 55px",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              fontFamily: "Playfair",
              fontSize: 205,
              fontWeight: 900,
              color: "#1C1917",
              lineHeight: 1,
              letterSpacing: "-6px",
            }}
          >
            {fmt(prices["24"])}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              gap: 25,
              marginTop: 5,
            }}
          >
            <div
              style={{
                display: "flex",
                fontFamily: "Inter",
                fontSize: 32,
                fontWeight: 600,
                color: "#C9A227",
                letterSpacing: "2px",
              }}
            >
              AED / GRAM · 24K
            </div>
            {showChange && (
              <div
                style={{
                  display: "flex",
                  backgroundColor: changeUp ? "#DCFCE7" : "#FEE2E2",
                  color: changeUp ? "#166534" : "#B42318",
                  fontFamily: "Inter",
                  fontSize: 27,
                  fontWeight: 600,
                  padding: "7px 22px",
                  borderRadius: 30,
                }}
              >
                {changeUp ? "▲" : "▼"} {Math.abs(changePct).toFixed(1)}%
              </div>
            )}
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "Almarai",
              fontSize: 30,
              color: "#5a4a3a",
              marginTop: 10,
            }}
          >
            عيار 24 · درهم إماراتي / جرام
          </div>
        </div>

        {/* 5. Sparkline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            padding: "15px 55px 10px 55px",
            flexShrink: 0,
          }}
        >
          {/* Label row */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 7,
            }}
          >
            <div
              style={{
                display: "flex",
                fontFamily: "Inter",
                fontSize: 22,
                color: "#8a7a6a",
                letterSpacing: "2px",
              }}
            >
              30-DAY TREND
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: "Almarai",
                fontSize: 22,
                color: "#8a7a6a",
              }}
            >
              آخر 30 يوم
            </div>
          </div>
          {/* SVG sparkline */}
          <svg
            width="970"
            height="105"
            viewBox="0 0 380 42"
            preserveAspectRatio="none"
            style={{ display: "block" }}
          >
            <defs>
              <linearGradient id="sparkFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#C9A227" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#C9A227" stopOpacity={0} />
              </linearGradient>
            </defs>
            <path d={sparkline.fillPath} fill="url(#sparkFill)" />
            <path
              d={sparkline.strokePath}
              fill="none"
              stroke="#C9A227"
              strokeWidth={2}
            />
            <circle
              cx={sparkline.endX}
              cy={sparkline.endY}
              r={4}
              fill={verdict.dotColor}
            />
          </svg>
          {/* X-axis labels */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              marginTop: 5,
            }}
          >
            <div
              style={{
                display: "flex",
                fontFamily: "Inter",
                fontSize: 22,
                color: "#8a7a6a",
              }}
            >
              {startLabel}
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: "Almarai",
                fontSize: 22,
                color: "#8a7a6a",
              }}
            >
              اليوم · today
            </div>
          </div>
        </div>

        {/* 6. 3 karat cards */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            gap: 15,
            padding: "20px 55px 15px 55px",
            flexShrink: 0,
          }}
        >
          {(["22", "21", "18"] as const).map((karat) => (
            <div
              key={karat}
              style={{
                display: "flex",
                flex: 1,
                flexDirection: "column",
                alignItems: "center",
                backgroundColor: "#EFE6D3",
                borderRadius: 15,
                padding: "20px 15px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontFamily: "Inter",
                  fontSize: 22,
                  fontWeight: 600,
                  color: "#8a7a6a",
                  letterSpacing: "2px",
                }}
              >
                {karat}K
              </div>
              <div
                style={{
                  display: "flex",
                  fontFamily: "Playfair",
                  fontSize: 55,
                  fontWeight: 900,
                  color: "#1C1917",
                  lineHeight: 1,
                  marginTop: 5,
                }}
              >
                {fmt(prices[karat])}
              </div>
              <div
                style={{
                  display: "flex",
                  fontFamily: "Almarai",
                  fontSize: 22,
                  color: "#8a7a6a",
                  marginTop: 2,
                }}
              >
                {`عيار ${karat}`}
              </div>
            </div>
          ))}
        </div>

        {/* Spacer to push CTA band down */}
        <div style={{ display: "flex", flex: 1 }} />

        {/* 7. Bottom CTA band */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            backgroundColor: "#1C1917",
            padding: "35px 55px",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              fontFamily: "Almarai",
              fontSize: 32,
              fontWeight: 700,
              color: "#F5F0E8",
            }}
          >
            أرسلها لمن يفكر في شراء الذهب 👇
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "Inter",
              fontSize: 22,
              fontWeight: 600,
              color: "#C9A227",
              letterSpacing: "5px",
              marginTop: 5,
            }}
          >
            SHARE WITH SOMEONE BUYING GOLD
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "Playfair",
              fontSize: 55,
              fontWeight: 900,
              color: "#F4D06F",
              marginTop: 15,
              letterSpacing: "-1px",
            }}
          >
            gold24price.com
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      fonts,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    }
  );
}
