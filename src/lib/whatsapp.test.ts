import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { extractMessages, verifySignature, type WebhookPayload } from "./whatsapp";

describe("verifySignature", () => {
  const secret = "test-secret";

  beforeEach(() => {
    process.env.WHATSAPP_APP_SECRET = secret;
  });

  afterEach(() => {
    delete process.env.WHATSAPP_APP_SECRET;
  });

  it("accepts a valid signature", () => {
    const body = JSON.stringify({ hello: "world" });
    const sig = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
    expect(verifySignature(body, sig)).toBe(true);
  });

  it("rejects a tampered body", () => {
    const sig =
      "sha256=" + createHmac("sha256", secret).update("original").digest("hex");
    expect(verifySignature("tampered", sig)).toBe(false);
  });

  it("rejects a missing header", () => {
    expect(verifySignature("body", null)).toBe(false);
  });

  it("passes when app secret is not configured", () => {
    delete process.env.WHATSAPP_APP_SECRET;
    expect(verifySignature("body", null)).toBe(true);
  });
});

describe("extractMessages", () => {
  it("extracts text messages with contact name", () => {
    const payload: WebhookPayload = {
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                contacts: [{ wa_id: "9715xxxxxxx", profile: { name: "Ahmed" } }],
                messages: [
                  { id: "wamid.1", from: "9715xxxxxxx", type: "text", text: { body: "hi" } },
                ],
              },
            },
          ],
        },
      ],
    };
    const out = extractMessages(payload);
    expect(out).toHaveLength(1);
    expect(out[0].message.text?.body).toBe("hi");
    expect(out[0].contactName).toBe("Ahmed");
  });

  it("ignores non-message changes (e.g. status updates)", () => {
    const payload = {
      entry: [{ changes: [{ field: "message_template_status_update", value: {} }] }],
    } as WebhookPayload;
    expect(extractMessages(payload)).toHaveLength(0);
  });

  it("handles empty payloads", () => {
    expect(extractMessages({})).toHaveLength(0);
  });
});
