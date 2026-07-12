import { NextRequest, NextResponse } from "next/server";
import {
  getPriceContext,
  getCalibration,
  getDailyHistory,
  getDubaiRetailDisplayPrices,
  calibratedGramPrice,
  type Carat,
} from "@/lib/prices";
import { createMediaContainer, publishContainer } from "@/lib/instagram";
import { getVerdict } from "@/app/api/og/social-card/route";

export const dynamic = "force-dynamic";

function formatPrice(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const karats: Carat[] = ["24", "22", "21", "18"];

  try {
    const [ctx, premium, history] = await Promise.all([
      getPriceContext(),
      getCalibration(),
      getDailyHistory(30),
    ]);

    const retailPayload = await getDubaiRetailDisplayPrices(ctx.current.fxRates);
    const retailRows = retailPayload?.byCurrency.AED?.rows ?? [];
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
          aedRate,
        );
      }
    }

    // 30-day average
    const avg24k =
      history.length > 0
        ? history.reduce((sum, b) => {
            const fx = b.fxRates.AED ?? 3.6725;
            return sum + calibratedGramPrice(b.spotUsdOz, fx, "24", premium, fx);
          }, 0) / history.length
        : prices["24"];

    const verdict = getVerdict(prices["24"], avg24k);

    const imageUrl = `${process.env.NEXT_PUBLIC_SITE_URL}/api/og/social-card`;

    const caption = [
      "سعر الذهب اليوم في الإمارات 🥇",
      "",
      `${verdict.emoji} ${verdict.label}`,
      "",
      `عيار 24: ${formatPrice(prices["24"])} AED`,
      `عيار 22: ${formatPrice(prices["22"])} AED`,
      `عيار 21: ${formatPrice(prices["21"])} AED`,
      `عيار 18: ${formatPrice(prices["18"])} AED`,
      "",
      "📡 gold24price.com",
      "أرسلها لمن يريد شراء الذهب 👇",
    ].join("\n");

    console.log("ig-post: creating media container...");
    const containerId = await createMediaContainer(imageUrl, caption);

    console.log(`ig-post: publishing container ${containerId}...`);
    const mediaId = await publishContainer(containerId);

    console.log(`ig-post: success, mediaId=${mediaId}`);
    return NextResponse.json({ ok: true, mediaId });
  } catch (e) {
    console.error("ig-post: failed", e);
    return NextResponse.json(
      { ok: false, error: String(e) },
      { status: 500 },
    );
  }
}
