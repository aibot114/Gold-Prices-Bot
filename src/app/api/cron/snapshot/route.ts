import { NextRequest, NextResponse } from "next/server";
import { getPriceContext } from "@/lib/prices";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { current, stale } = await getPriceContext();
  return NextResponse.json({
    ok: true,
    spotUsdOz: current.spotUsdOz,
    fetchedAt: current.fetchedAt.toISOString(),
    stale,
  });
}
