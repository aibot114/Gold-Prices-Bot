"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { verifySessionToken } from "@/lib/admin-auth";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";

export async function saveCalibration(formData: FormData) {
  const cookieStore = await cookies();
  if (!verifySessionToken(cookieStore.get("admin_session")?.value)) {
    throw new Error("Unauthorized");
  }

  const raw = formData.get("premiumAedPerGram");
  const premium = parseFloat(String(raw ?? "0"));
  if (isNaN(premium)) throw new Error("Invalid number");

  const db = getDb();
  const [existing] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "calibration"))
    .limit(1);

  if (existing) {
    await db
      .update(settings)
      .set({
        value: { premiumAedPerGram: premium },
        updatedAt: new Date(),
      })
      .where(eq(settings.key, "calibration"));
  } else {
    await db.insert(settings).values({
      key: "calibration",
      value: { premiumAedPerGram: premium },
    });
  }
}
