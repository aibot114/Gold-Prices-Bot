import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { processedMessages } from "@/lib/db/schema";
import { handleMessage } from "@/lib/router";
import { extractMessages, verifySignature, type WebhookPayload } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

// Meta webhook verification handshake.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  if (
    params.get("hub.mode") === "subscribe" &&
    params.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN
  ) {
    return new NextResponse(params.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  if (!verifySignature(rawBody, req.headers.get("x-hub-signature-256"))) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let payload: WebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }

  for (const { message, contactName } of extractMessages(payload)) {
    try {
      // Meta retries deliveries; skip already-processed message ids.
      const inserted = await getDb()
        .insert(processedMessages)
        .values({ waMessageId: message.id })
        .onConflictDoNothing()
        .returning();
      if (inserted.length === 0) continue;

      await handleMessage(message, contactName);
    } catch (e) {
      console.error("handleMessage failed", e);
      // Release dedupe row so Meta's retry can reprocess this message
      try {
        await getDb()
          .delete(processedMessages)
          .where(eq(processedMessages.waMessageId, message.id));
      } catch (delErr) {
        console.error("dedupe row cleanup failed", delErr);
      }
    }
  }

  return new NextResponse("OK", { status: 200 });
}
