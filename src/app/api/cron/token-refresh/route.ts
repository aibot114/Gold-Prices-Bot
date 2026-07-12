import { NextRequest, NextResponse } from "next/server";
import { refreshAccessToken } from "@/lib/instagram";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    await refreshAccessToken();
    console.log("token-refresh: Instagram access token refreshed successfully");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("token-refresh: failed", e);
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
