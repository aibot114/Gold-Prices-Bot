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
    en: "👋 Welcome to Gold Prices Bot!\nاختر لغتك / Choose your language:",
    ar: "👋 Welcome to Gold Prices Bot!\nاختر لغتك / Choose your language:",
  },
  langButtonEn: { en: "English", ar: "English" },
  langButtonAr: { en: "العربية", ar: "العربية" },
  menuBody: {
    en: "🥇 What would you like to do?",
    ar: "🥇 ماذا تريد أن تفعل؟",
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
  trustLine: {
    en: "ℹ️ Jewellery shops add making charges (≈AED 10–20/g or 6–14%) + 5% VAT. 24K investment bars are VAT-free.",
    ar: "ℹ️ محلات المجوهرات تضيف أجور صياغة (≈١٠–٢٠ درهم/جم أو ٦–١٤٪) + ٥٪ ضريبة. سبائك ٢٤ قيراط الاستثمارية معفاة من الضريبة.",
  },
  chooseCurrency: {
    en: "💱 Choose your currency — I'll remember it for next time.",
    ar: "💱 اختر عملتك — سأتذكرها في المرة القادمة.",
  },
  currencyListButton: { en: "Currencies", ar: "العملات" },
  currencySet: { en: "✅ Currency set to", ar: "✅ تم تعيين العملة إلى" },
  shareLocationPrompt: {
    en: "📍 Share your location and I'll find gold shops near you.\n\nTap 📎 (attach) → Location → Send your current location.",
    ar: "📍 شارك موقعك وسأجد لك محلات الذهب القريبة منك.\n\nاضغط 📎 (إرفاق) ← الموقع ← أرسل موقعك الحالي.",
  },
  shopsReply: {
    en: "🏪 Here are gold shops near you:",
    ar: "🏪 إليك محلات الذهب القريبة منك:",
  },
} as const;

export function tr(key: keyof typeof t, lang: Lang): string {
  return t[key][lang];
}
