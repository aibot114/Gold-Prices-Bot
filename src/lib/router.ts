import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { users } from "./db/schema";
import { logEvent } from "./events";
import { CURRENCIES, tr, type Lang } from "./i18n";
import { getPriceContext, gramPrice, priceChange, type Carat } from "./prices";
import { sendButtons, sendList, sendText, type Button, type InboundMessage } from "./whatsapp";

type User = typeof users.$inferSelect;

async function upsertUser(waPhone: string, name?: string): Promise<{ user: User; isNew: boolean }> {
  const db = getDb();
  const [existing] = await db.select().from(users).where(eq(users.waPhone, waPhone)).limit(1);
  if (existing) {
    const [updated] = await db
      .update(users)
      .set({ lastSeenAt: new Date(), ...(name && !existing.name ? { name } : {}) })
      .where(eq(users.id, existing.id))
      .returning();
    return { user: updated, isNew: false };
  }
  const [created] = await db.insert(users).values({ waPhone, name }).returning();
  return { user: created, isNew: true };
}

function menuButtons(lang: Lang): Button[] {
  return [
    { id: "menu_prices", title: tr("btnPrices", lang) },
    { id: "menu_currency", title: tr("btnCurrency", lang) },
    { id: "menu_shops", title: tr("btnShops", lang) },
  ];
}

async function sendLanguagePicker(to: string): Promise<void> {
  await sendButtons(to, tr("chooseLanguage", "en"), [
    { id: "lang_en", title: tr("langButtonEn", "en") },
    { id: "lang_ar", title: tr("langButtonAr", "en") },
  ]);
}

async function sendMenu(to: string, lang: Lang): Promise<void> {
  await sendButtons(to, tr("menuBody", lang), menuButtons(lang));
}

function formatMoney(value: number, currency: string, lang: Lang): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-AE" : "en", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

async function buildPriceCard(user: User): Promise<string> {
  const { current, dayAgo, stale } = await getPriceContext();
  const lang = user.language as Lang;
  const fx = current.fxRates[user.currency] ?? current.fxRates.AED;
  const currency = current.fxRates[user.currency] ? user.currency : "AED";

  const time = new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dubai",
  }).format(current.fetchedAt);

  const lines: string[] = [
    `${tr("priceHeader", lang)} — ${currency}`,
    `${tr("asOf", lang)} ${time} (UAE)`,
    "",
  ];
  for (const carat of ["24", "22", "21", "18"] as Carat[]) {
    lines.push(`${carat}K: ${formatMoney(gramPrice(current.spotUsdOz, fx, carat), currency, lang)}/g`);
  }

  if (dayAgo) {
    const change = priceChange(current, dayAgo, currency);
    if (change && Math.abs(change.pct) >= 0.01) {
      const arrow = change.pct > 0 ? "📈" : "📉";
      const sign = change.pct > 0 ? "+" : "";
      lines.push(
        "",
        `${arrow} ${sign}${change.pct.toFixed(2)}% (${sign}${change.abs24k.toFixed(2)} ${currency} on 24K) ${tr("sinceYesterday", lang)}`,
      );
    }
  }

  if (stale) lines.push("", tr("staleNote", lang));
  lines.push("", tr("trustLine", lang));
  return lines.join("\n");
}

async function sendPriceCard(user: User): Promise<void> {
  const card = await buildPriceCard(user);
  await sendButtons(user.waPhone, card, menuButtons(user.language as Lang));
}

async function sendCurrencyList(user: User): Promise<void> {
  const lang = user.language as Lang;
  await sendList(
    user.waPhone,
    tr("chooseCurrency", lang),
    tr("currencyListButton", lang),
    tr("currencyListButton", lang),
    CURRENCIES.map((c) => ({ id: `cur_${c.code}`, title: c.code, description: c[lang] })),
  );
}

export async function handleMessage(message: InboundMessage, contactName?: string): Promise<void> {
  const { user, isNew } = await upsertUser(message.from, contactName);
  const lang = user.language as Lang;
  const db = getDb();

  // Brand-new user: always start with the language picker.
  if (isNew) {
    await sendLanguagePicker(user.waPhone);
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  const buttonId =
    message.interactive?.button_reply?.id ?? message.interactive?.list_reply?.id ?? null;

  if (buttonId === "lang_en" || buttonId === "lang_ar") {
    const newLang: Lang = buttonId === "lang_ar" ? "ar" : "en";
    await db.update(users).set({ language: newLang }).where(eq(users.id, user.id));
    await logEvent({ userId: user.id, type: "language_set", language: newLang });
    await sendMenu(user.waPhone, newLang);
    return;
  }

  if (buttonId === "menu_prices") {
    await sendPriceCard(user);
    await logEvent({ userId: user.id, type: "prices_viewed", currency: user.currency, language: lang });
    return;
  }

  if (buttonId === "menu_currency") {
    await sendCurrencyList(user);
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  if (buttonId?.startsWith("cur_")) {
    const code = buttonId.slice(4);
    if (CURRENCIES.some((c) => c.code === code)) {
      const [updated] = await db
        .update(users)
        .set({ currency: code })
        .where(eq(users.id, user.id))
        .returning();
      await logEvent({ userId: user.id, type: "currency_changed", currency: code, language: lang });
      await sendText(user.waPhone, `${tr("currencySet", lang)} ${code}`);
      await sendPriceCard(updated);
      return;
    }
  }

  if (buttonId === "menu_shops") {
    await sendText(user.waPhone, tr("shareLocationPrompt", lang));
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  if (message.type === "location" && message.location) {
    const { latitude, longitude } = message.location;
    const mapsUrl = `https://www.google.com/maps/search/gold+shops/@${latitude},${longitude},15z`;
    await sendText(user.waPhone, `${tr("shopsReply", lang)}\n${mapsUrl}`);
    await logEvent({
      userId: user.id,
      type: "shops_searched",
      language: lang,
      lat: latitude,
      lng: longitude,
    });
    await sendMenu(user.waPhone, lang);
    return;
  }

  // Anything else (free text, unknown buttons): show the menu — never dead air.
  await sendMenu(user.waPhone, lang);
  await logEvent({ userId: user.id, type: "menu_shown", language: lang });
}
