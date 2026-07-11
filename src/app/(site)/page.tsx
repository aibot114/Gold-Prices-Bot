import type { Metadata } from "next";
import { getDisplayPrices, getDailyHistory, getCalibration, getDubaiRetailDisplayPrices, getPriceContext } from "@/lib/prices";
import { computeStats } from "@/lib/site-stats";
import SiteContent from "./SiteContent";

export const revalidate = 300;

const FAQS_AR = [
  {
    q: "لماذا يختلف السعر عن لوحة محل الذهب؟",
    a: "نعرض سعر الذهب العالمي الفوري (XAU/USD) محولاً بسعر الصرف الحالي. محلات الذهب تضيف مصنعية وهامش ربح يختلف من محل لآخر.",
  },
  {
    q: "كم مرة يتم التحديث؟",
    a: "كل 5 دقائق من الأسواق العالمية. خارج ساعات التداول قد يبقى السعر ثابتاً.",
  },
  {
    q: "ما الفرق بين عيار 24 و 21؟",
    a: "عيار 24 ذهب خالص (99.9%). عيار 21 يحتوي 87.5% ذهب والباقي معادن أخرى تزيد الصلابة. لذلك عيار 21 أرخص بنسبة ثابتة.",
  },
  {
    q: "ما الفرق بين الجرام والأونصة؟",
    a: "الأونصة (أونصة تروي) = 31.1 جرام. الأسواق العالمية تسعّر بالأونصة، لكن في الإمارات البيع بالجرام.",
  },
  {
    q: "هل هذه توصية شراء؟",
    a: "لا. الأسعار استرشادية فقط. لا ننشر توصيات استثمارية. استشر متخصصاً قبل أي قرار مالي.",
  },
];

export const metadata: Metadata = {
  title: "سعر الذهب اليوم في الإمارات — Gold24Price",
  description:
    "أسعار الذهب اليوم في الإمارات لحظة بلحظة — عيار 24، 22، 21، 18 قيراط بالدرهم الإماراتي والدولار. سعر جرام الذهب وأونصة الذهب. تحديث كل 5 دقائق من الأسعار العالمية.",
};

export default async function ArabicPage() {
  const ctx = await getPriceContext();
  const [payload, history, premium, retailPayload] = await Promise.all([
    getDisplayPrices(ctx),
    getDailyHistory(30),
    getCalibration(),
    getDubaiRetailDisplayPrices(ctx.current.fxRates),
  ]);

  const { stats } = computeStats(payload, history, premium, "ar");

  const historyPoints = history.map((b) => ({
    date: b.date,
    spotUsdOz: b.spotUsdOz,
    fxRates: b.fxRates,
  }));

  const aedData = payload.byCurrency.AED;
  const price24k = aedData?.rows.find((r) => r.carat === "24")?.perGram ?? 0;
  const priceValidUntil = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  const strings = {
    kicker: "سعر الذهب اليوم في الإمارات",
    perGram: "للجرام",
    perOunce: "للأونصة",
    carat: "قيراط",
    sinceYesterday: "منذ الأمس",
    currencyLabel: "العملة",
    unitGram: "جرام",
    unitOunce: "أونصة",
    ctaText: "تابعنا على واتساب",
    ctaSubtext: "أسعار يومية على قناتنا",
    botRow: "تفضّل المحادثة؟",
    botLink: "جرّب البوت",
    faqTitle: "أسئلة شائعة",
    faqs: FAQS_AR,
    source: "أسعار فورية عالمية (XAU/USD) — gold-api.com · أسعار صرف — open.er-api.com",
    sourceLabel: "مصدر السعر",
    sourceSpot: "العالمي",
    sourceRetail: "دبي",
    sourceRetailAttribution: "أسعار التجزئة — سنشري جولد",
    disclaimer: "الأسعار استرشادية فقط. لا ننشر توصيات استثمارية.",
    privacy: "سياسة الخصوصية",
    staleHint: "تأخر في التحديث",
    langToggle: "EN",
    langHref: "/en",
    shareLabel: "مشاركة",
    avg30Label: "مقابل متوسط 30 يوم",
    cheapestLabel: "أرخص يوم في آخر ٧ أيام",
  };

  const carats = [
    { carat: "24", name: "سعر الذهب عيار 24 في الإمارات", desc: "سعر جرام الذهب عيار 24 الحي في الإمارات", ratio: 1 },
    { carat: "22", name: "سعر الذهب عيار 22 في الإمارات", desc: "سعر جرام الذهب عيار 22 الحي في الإمارات", ratio: 22 / 24 },
    { carat: "21", name: "سعر الذهب عيار 21 في الإمارات", desc: "سعر جرام الذهب عيار 21 الحي في الإمارات", ratio: 21 / 24 },
    { carat: "18", name: "سعر الذهب عيار 18 في الإمارات", desc: "سعر جرام الذهب عيار 18 الحي في الإمارات", ratio: 18 / 24 },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Gold24Price",
              url: "https://www.gold24price.com",
            },
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "الرئيسية", item: "https://www.gold24price.com" },
              ],
            },
            {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: FAQS_AR.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            },
            ...carats.map((c) => ({
              "@context": "https://schema.org",
              "@type": "Product",
              name: c.name,
              description: c.desc,
              brand: { "@type": "Brand", name: "XAU" },
              offers: {
                "@type": "Offer",
                price: (price24k * c.ratio).toFixed(2),
                priceCurrency: "AED",
                availability: "https://schema.org/InStock",
                priceValidUntil,
                url: "https://www.gold24price.com",
              },
            })),
          ]),
        }}
      />
      <SiteContent
        payload={payload}
        retailPayload={retailPayload}
        strings={strings}
        stats={stats}
        history={historyPoints}
        premium={premium}
        lang="ar"
      />
    </>
  );
}
