export type Lang = "en" | "ar";

export const CURRENCIES = [
  { code: "AED", en: "UAE Dirham", ar: "درهم إماراتي" },
  { code: "INR", en: "Indian Rupee", ar: "روبية هندية" },
  { code: "PKR", en: "Pakistani Rupee", ar: "روبية باكستانية" },
  { code: "BDT", en: "Bangladeshi Taka", ar: "تاكا بنغلاديشية" },
  { code: "PHP", en: "Philippine Peso", ar: "بيزو فلبيني" },
  { code: "EGP", en: "Egyptian Pound", ar: "جنيه مصري" },
  { code: "USD", en: "US Dollar", ar: "دولار أمريكي" },
  { code: "GBP", en: "British Pound", ar: "جنيه إسترليني" },
  { code: "SAR", en: "Saudi Riyal", ar: "ريال سعودي" },
  { code: "EUR", en: "Euro", ar: "يورو" },
] as const;

export const t = {
  chooseLanguage: {
    en: "👋 Welcome to *Gold24Price*!\nاختر لغتك / Choose your language:",
    ar: "👋 Welcome to *Gold24Price*!\nاختر لغتك / Choose your language:",
  },
  langButtonEn: { en: "English", ar: "English" },
  langButtonAr: { en: "العربية", ar: "العربية" },
  menuBody: {
    en: "🥇 What would you like to do?\n\n_Type *EN* / *عربي* to switch language_",
    ar: "🥇 ماذا تريد أن تفعل؟\n\n_اكتب *EN* / *عربي* لتغيير اللغة_",
  },
  welcomeMenu: {
    en: "*Gold24Price* 🥇\nI track live UAE gold prices (24/22/21/18K) in your currency and find top rated gold shops near you.\n\n_Type *EN* / *عربي* to switch language_",
    ar: "*Gold24Price* 🥇\nأتابع أسعار الذهب الحية في الإمارات (24/22/21/18 قيراط) بعملتك وأجد أفضل محلات الذهب القريبة منك.\n\n_اكتب *EN* / *عربي* لتغيير اللغة_",
  },
  btnPrices: { en: "📊 Today's Prices", ar: "📊 أسعار اليوم" },
  btnCurrency: { en: "💱 Change Currency", ar: "💱 تغيير العملة" },
  btnShops: { en: "📍 Shops Near Me", ar: "📍 محلات قريبة" },
  priceHeader: { en: "🥇 Gold Prices", ar: "🥇 أسعار الذهب" },
  asOf: { en: "as of", ar: "بتاريخ" },
  staleNote: {
    en: "⚠️ Live feed unavailable — showing last known prices.",
    ar: "⚠️ البث المباشر غير متاح — نعرض آخر الأسعار المعروفة.",
  },
  sinceYesterday: { en: "since yesterday", ar: "منذ الأمس" },
  sourceLine: {
    en: "📡 Live global spot rates (XAU/USD)\n🔗 wa.me/971524013502?text=hi",
    ar: "📡 أسعار فورية عالمية (XAU/USD)\n🔗 wa.me/971524013502?text=hi",
  },
  chooseCurrency: {
    en: "💱 Choose your currency — I'll remember it for next time.",
    ar: "💱 اختر عملتك — سأتذكرها في المرة القادمة.",
  },
  currencyListButton: { en: "Currencies", ar: "العملات" },
  currencySet: { en: "✅ Currency set to", ar: "✅ تم تعيين العملة إلى" },
  shareLocationPrompt: {
    en: "📍 Share your location and I'll find top rated gold shops near you.\n\nTap 📎 (attach) → Location → Send your current location.",
    ar: "📍 شارك موقعك وسأجد لك أفضل محلات الذهب القريبة منك.\n\nاضغط 📎 (إرفاق) ← الموقع ← أرسل موقعك الحالي.",
  },
  shopsReply: {
    en: "🏪 Here are top rated gold shops near you:",
    ar: "🏪 إليك أفضل محلات الذهب القريبة منك:",
  },
  locationRetry: {
    en: "I need a shared location 📎 → Location — or tap a button below.",
    ar: "أحتاج موقعك المشترك 📎 ← الموقع — أو اضغط على زر أدناه.",
  },
  warmAck: {
    en: "👍 Anytime! Tap a button below whenever you need prices.",
    ar: "👍 في أي وقت! اضغط على زر أدناه متى احتجت الأسعار.",
  },
  mediaFallback: {
    en: "I can only read text and shared locations.",
    ar: "أستطيع قراءة النصوص والمواقع المشتركة فقط.",
  },
  pricesUnavailable: {
    en: "⏳ Prices are briefly unavailable — try again in a minute.",
    ar: "⏳ الأسعار غير متاحة مؤقتاً — حاول مرة أخرى بعد دقيقة.",
  },
  currencySetWithPrices: {
    en: "✅ {code} saved — here are today's prices",
    ar: "✅ تم حفظ {code} — إليك أسعار اليوم",
  },
} as const;

export function tr(key: keyof typeof t, lang: Lang): string {
  return t[key][lang];
}
