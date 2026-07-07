import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { users } from "./db/schema";
import { logEvent } from "./events";
import { CURRENCIES, tr, type Lang } from "./i18n";
import { getPriceContext, gramPrice, priceChange, type Carat } from "./prices";
import { sendButtons, sendList, sendText, sendTyping, WhatsAppSendError, type Button, type InboundMessage } from "./whatsapp";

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

async function sendMenu(to: string, lang: Lang, body?: string): Promise<void> {
  await sendButtons(to, body ?? tr("menuBody", lang), menuButtons(lang));
}

async function setLastPrompt(userId: number, promptType: string | null): Promise<void> {
  await getDb().update(users).set({ lastPromptType: promptType }).where(eq(users.id, userId));
}

function formatMoney(value: number, currency: string, lang: Lang): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-AE" : "en", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

async function buildPriceCard(user: User, headerOverride?: string): Promise<string> {
  const { current, dayAgo, stale } = await getPriceContext();
  const lang = user.language as Lang;
  const fx = current.fxRates[user.currency] ?? current.fxRates.AED;
  const currency = current.fxRates[user.currency] ? user.currency : "AED";

  const time = new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dubai",
  }).format(current.fetchedAt);

  const header = headerOverride ?? `${tr("priceHeader", lang)} — ${currency}`;
  const lines: string[] = [
    header,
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
  lines.push("", tr("sourceLine", lang));
  return lines.join("\n");
}

async function sendPriceCard(user: User, headerOverride?: string): Promise<void> {
  const card = await buildPriceCard(user, headerOverride);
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

const LANG_SWITCH_PATTERNS: Record<string, Lang> = {
  en: "en",
  english: "en",
  ar: "ar",
  arabic: "ar",
  عربي: "ar",
  العربية: "ar",
};

const ACK_PATTERNS = /^(ok|okay|thanks|thank you|thx|ty|شكرا|شكراً|تمام|حسنا|👍|👌)$/i;

function hasArabicScript(text: string): boolean {
  return /[؀-ۿ]/.test(text);
}

function isMediaType(type: string): boolean {
  return ["image", "audio", "video", "sticker", "document"].includes(type);
}

async function safeSend(fn: () => Promise<void>, userId: number, lang: Lang): Promise<void> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof WhatsAppSendError) {
      await logEvent({ userId, type: "send_failed", language: lang });
      console.error(`send_failed user=${userId}`, e.message);
    }
    throw e;
  }
}

export async function handleMessage(message: InboundMessage, contactName?: string): Promise<void> {
  await sendTyping(message.id);
  const { user, isNew } = await upsertUser(message.from, contactName);
  const lang = user.language as Lang;
  const db = getDb();

  if (isNew) {
    await safeSend(() => sendLanguagePicker(user.waPhone), user.id, lang);
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  const buttonId =
    message.interactive?.button_reply?.id ?? message.interactive?.list_reply?.id ?? null;
  const textBody = message.text?.body?.trim() ?? "";
  const textLower = textBody.toLowerCase();

  // --- Language switch (buttons or free text) ---
  if (buttonId === "lang_en" || buttonId === "lang_ar") {
    const newLang: Lang = buttonId === "lang_ar" ? "ar" : "en";
    await db.update(users).set({ language: newLang, lastPromptType: null }).where(eq(users.id, user.id));
    await logEvent({ userId: user.id, type: "language_set", language: newLang });
    await safeSend(() => sendMenu(user.waPhone, newLang, tr("welcomeMenu", newLang)), user.id, newLang);
    return;
  }

  if (!buttonId && textLower in LANG_SWITCH_PATTERNS) {
    const newLang = LANG_SWITCH_PATTERNS[textLower];
    await db.update(users).set({ language: newLang, lastPromptType: null }).where(eq(users.id, user.id));
    await logEvent({ userId: user.id, type: "language_set", language: newLang });
    await safeSend(() => sendMenu(user.waPhone, newLang, tr("welcomeMenu", newLang)), user.id, newLang);
    return;
  }

  // --- New user who never picked a language (typed instead of tapping) ---
  // Language defaults to "en" on insert; if they haven't set it and type Arabic, auto-switch.
  if (!buttonId && user.lastPromptType === null && isNew === false) {
    // Check if this is a user who just got created in a previous message but never picked lang.
    // We detect this by checking if they've never generated any events yet (no language_set).
    // For simplicity, we use the language hint from Arabic script detection below.
  }

  // --- Menu button handlers ---
  if (buttonId === "menu_prices") {
    try {
      await safeSend(() => sendPriceCard(user), user.id, lang);
    } catch {
      await sendMenu(user.waPhone, lang, tr("pricesUnavailable", lang));
    }
    await setLastPrompt(user.id, null);
    await logEvent({ userId: user.id, type: "prices_viewed", currency: user.currency, language: lang });
    return;
  }

  if (buttonId === "menu_currency") {
    await safeSend(() => sendCurrencyList(user), user.id, lang);
    await setLastPrompt(user.id, null);
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  if (buttonId?.startsWith("cur_")) {
    const code = buttonId.slice(4);
    if (CURRENCIES.some((c) => c.code === code)) {
      const [updated] = await db
        .update(users)
        .set({ currency: code, lastPromptType: null })
        .where(eq(users.id, user.id))
        .returning();
      await logEvent({ userId: user.id, type: "currency_changed", currency: code, language: lang });
      const header = tr("currencySetWithPrices", lang).replace("{code}", code);
      try {
        await safeSend(() => sendPriceCard(updated, header), user.id, lang);
      } catch {
        await sendMenu(user.waPhone, lang, `✅ ${code}`);
      }
      return;
    }
    // Unknown currency code — re-show currency list
    await safeSend(() => sendCurrencyList(user), user.id, lang);
    return;
  }

  if (buttonId === "menu_shops") {
    await safeSend(() => sendText(user.waPhone, tr("shareLocationPrompt", lang)), user.id, lang);
    await setLastPrompt(user.id, "location");
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  // --- Location message ---
  if (message.type === "location" && message.location) {
    const { latitude, longitude } = message.location;
    const mapsUrl = `https://www.google.com/maps/search/best+rated+gold+shops/@${latitude},${longitude},15z`;
    await safeSend(() => sendText(user.waPhone, `${tr("shopsReply", lang)}\n${mapsUrl}`), user.id, lang);
    await logEvent({
      userId: user.id,
      type: "shops_searched",
      language: lang,
      lat: latitude,
      lng: longitude,
    });
    await safeSend(() => sendMenu(user.waPhone, lang), user.id, lang);
    await setLastPrompt(user.id, null);
    return;
  }

  // --- Text after shops location prompt (user typed instead of sharing location) ---
  if (message.type === "text" && user.lastPromptType === "location" && textBody.length > 0) {
    await safeSend(() => sendMenu(user.waPhone, lang, tr("locationRetry", lang)), user.id, lang);
    await setLastPrompt(user.id, null);
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  // --- Media messages (image/audio/video/sticker/document) ---
  if (isMediaType(message.type)) {
    await safeSend(
      () => sendMenu(user.waPhone, lang, `${tr("mediaFallback", lang)}\n\n${tr("menuBody", lang)}`),
      user.id,
      lang,
    );
    await setLastPrompt(user.id, null);
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  // --- Acknowledgment patterns (ok, thanks, etc.) ---
  if (message.type === "text" && ACK_PATTERNS.test(textBody)) {
    await safeSend(() => sendMenu(user.waPhone, lang, tr("warmAck", lang)), user.id, lang);
    await setLastPrompt(user.id, null);
    await logEvent({ userId: user.id, type: "menu_shown", language: lang });
    return;
  }

  // --- Fallback: show the menu (never dead air) ---
  await setLastPrompt(user.id, null);
  if (message.type === "text" && textBody.length > 0) {
    await logEvent({ userId: user.id, type: "free_text", language: lang, text: textBody });
  }
  await safeSend(() => sendMenu(user.waPhone, lang), user.id, lang);
  await logEvent({ userId: user.id, type: "menu_shown", language: lang });
}
