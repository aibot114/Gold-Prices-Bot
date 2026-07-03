import { createHmac, timingSafeEqual } from "node:crypto";

const GRAPH_VERSION = "v23.0";

function apiUrl() {
  return `https://graph.facebook.com/${GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
}

/** Verify Meta's X-Hub-Signature-256 header against the raw request body. */
export function verifySignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) return true; // not configured yet (dev); enforce once set
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const received = signatureHeader.slice("sha256=".length);
  if (expected.length !== received.length) return false;
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(received, "hex"));
}

async function send(payload: Record<string, unknown>): Promise<void> {
  const res = await fetch(apiUrl(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...payload }),
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`WhatsApp send failed ${res.status}: ${body}`);
  }
}

export async function sendText(to: string, body: string): Promise<void> {
  await send({ to, type: "text", text: { body, preview_url: true } });
}

export interface Button {
  id: string;
  title: string; // max 20 chars
}

export async function sendButtons(to: string, body: string, buttons: Button[]): Promise<void> {
  await send({
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: body },
      action: {
        buttons: buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })),
      },
    },
  });
}

export interface ListRow {
  id: string;
  title: string; // max 24 chars
  description?: string; // max 72 chars
}

export async function sendList(
  to: string,
  body: string,
  buttonText: string,
  sectionTitle: string,
  rows: ListRow[],
): Promise<void> {
  await send({
    to,
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: body },
      action: {
        button: buttonText,
        sections: [{ title: sectionTitle, rows }],
      },
    },
  });
}

// --- Inbound webhook payload types (the fields we use) ---

export interface InboundMessage {
  id: string;
  from: string; // phone number, no plus sign
  type: string;
  text?: { body: string };
  interactive?: {
    type: "button_reply" | "list_reply";
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string };
  };
  location?: { latitude: number; longitude: number };
}

export interface WebhookPayload {
  entry?: {
    changes?: {
      field: string;
      value: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: InboundMessage[];
      };
    }[];
  }[];
}

export function extractMessages(
  payload: WebhookPayload,
): { message: InboundMessage; contactName?: string }[] {
  const out: { message: InboundMessage; contactName?: string }[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      const name = change.value.contacts?.[0]?.profile?.name;
      for (const message of change.value.messages ?? []) {
        out.push({ message, contactName: name });
      }
    }
  }
  return out;
}
