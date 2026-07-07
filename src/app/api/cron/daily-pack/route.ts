import { NextRequest, NextResponse } from "next/server";
import { getDisplayPrices } from "@/lib/prices";
import { sendImage } from "@/lib/whatsapp";
import type { Carat } from "@/lib/prices";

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

  const ownerPhone = process.env.OWNER_WA_PHONE;
  if (!ownerPhone) {
    return NextResponse.json({ ok: false, error: "OWNER_WA_PHONE not set" }, { status: 500 });
  }

  const channelUrl = process.env.NEXT_PUBLIC_CHANNEL_URL ?? "https://www.gold24price.com";

  const payload = await getDisplayPrices();
  const aed = payload.byCurrency.AED;
  if (!aed) {
    return NextResponse.json({ ok: false, error: "No AED data" }, { status: 500 });
  }

  const lines: string[] = ["سعر الذهب اليوم 🥇", ""];
  for (const row of aed.rows) {
    lines.push(`عيار ${row.carat}: ${formatPrice(row.perGram)} درهم/جرام`);
  }

  if (aed.change && Math.abs(aed.change.pct) >= 0.01) {
    const arrow = aed.change.pct > 0 ? "📈" : "📉";
    const sign = aed.change.pct > 0 ? "+" : "";
    lines.push("", `${arrow} ${sign}${aed.change.pct.toFixed(2)}% منذ الأمس`);
  }

  lines.push("", `📡 gold24price.com`, `💬 ${channelUrl}`);
  const caption = lines.join("\n");

  const baseUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://www.gold24price.com";
  const imageUrl = `${baseUrl}/api/og/price-card?karat=24&currency=AED`;

  try {
    await sendImage(ownerPhone, imageUrl, caption);
    return NextResponse.json({ ok: true, sentTo: ownerPhone });
  } catch (e) {
    console.error("daily_pack_failed", e);
    return NextResponse.json(
      { ok: false, error: "send failed", detail: String(e) },
      { status: 500 },
    );
  }
}
