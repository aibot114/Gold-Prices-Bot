import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { settings } from "./db/schema";

const GRAPH_API_BASE = "https://graph.facebook.com/v21.0";
const IG_ACCOUNT_ID = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID ?? "17841419748787430";

async function getAccessToken(): Promise<string> {
  // Try DB first, fall back to env var
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(settings)
      .where(eq(settings.key, "instagram_access_token"))
      .limit(1);
    if (row) {
      const val = row.value as { token?: string };
      if (val.token) return val.token;
    }
  } catch {
    // Fall through to env var
  }
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  if (!token) throw new Error("No Instagram access token available");
  return token;
}

async function saveAccessToken(token: string): Promise<void> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "instagram_access_token"))
    .limit(1);

  if (existing) {
    await db
      .update(settings)
      .set({ value: { token }, updatedAt: new Date() })
      .where(eq(settings.key, "instagram_access_token"));
  } else {
    await db.insert(settings).values({ key: "instagram_access_token", value: { token } });
  }
}

/**
 * Step 1: Create a media container for the image post.
 * Returns the container ID.
 */
export async function createMediaContainer(
  imageUrl: string,
  caption: string,
): Promise<string> {
  const accessToken = await getAccessToken();

  const url = new URL(`${GRAPH_API_BASE}/${IG_ACCOUNT_ID}/media`);
  url.searchParams.set("image_url", imageUrl);
  url.searchParams.set("caption", caption);
  url.searchParams.set("access_token", accessToken);

  const res = await fetch(url.toString(), {
    method: "POST",
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`createMediaContainer failed: ${res.status} ${body}`);
  }

  const json = (await res.json()) as { id?: string; error?: { message: string } };
  if (!json.id) throw new Error(`createMediaContainer: no id in response: ${JSON.stringify(json)}`);

  return json.id;
}

/**
 * Step 2: Publish the media container.
 * Returns the published media ID.
 */
export async function publishContainer(containerId: string): Promise<string> {
  const accessToken = await getAccessToken();

  const url = new URL(`${GRAPH_API_BASE}/${IG_ACCOUNT_ID}/media_publish`);
  url.searchParams.set("creation_id", containerId);
  url.searchParams.set("access_token", accessToken);

  const res = await fetch(url.toString(), {
    method: "POST",
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`publishContainer failed: ${res.status} ${body}`);
  }

  const json = (await res.json()) as { id?: string; error?: { message: string } };
  if (!json.id) throw new Error(`publishContainer: no id in response: ${JSON.stringify(json)}`);

  return json.id;
}

/**
 * Refresh the long-lived Instagram access token (valid for 60 days).
 * Reads token from DB (fallback env), hits Graph API, saves new token to DB.
 * Returns the new token.
 */
export async function refreshAccessToken(): Promise<string> {
  const currentToken = await getAccessToken();

  const url = new URL(`${GRAPH_API_BASE}/oauth/access_token`);
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", currentToken);

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`refreshAccessToken failed: ${res.status} ${body}`);
  }

  const json = (await res.json()) as { access_token?: string; error?: { message: string } };
  if (!json.access_token) {
    throw new Error(`refreshAccessToken: no access_token in response: ${JSON.stringify(json)}`);
  }

  await saveAccessToken(json.access_token);
  return json.access_token;
}
