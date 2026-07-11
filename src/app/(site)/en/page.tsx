import { getDisplayPrices, getDailyHistory, getCalibration, getDubaiRetailDisplayPrices, getPriceContext } from "@/lib/prices";
import { computeStats } from "@/lib/site-stats";
import SiteContent from "../SiteContent";

export const revalidate = 300;

const FAQS_EN = [
  {
    q: "Why does the price differ from the gold shop board?",
    a: "We show the global spot price (XAU/USD) converted at the current exchange rate. Shops add making charges and a profit margin that varies by store.",
  },
  {
    q: "How often does it update?",
    a: "Every 5 minutes from global markets. Outside trading hours the price may stay flat.",
  },
  {
    q: "What's the difference between 24K and 21K?",
    a: "24K is pure gold (99.9%). 21K contains 87.5% gold with other metals for hardness. That's why 21K is proportionally cheaper.",
  },
  {
    q: "Gram vs. ounce?",
    a: "One troy ounce = 31.1 grams. Global markets price in ounces, but UAE retail sells by the gram.",
  },
  {
    q: "Is this investment advice?",
    a: "No. Prices are for reference only. We don't publish investment recommendations. Consult a specialist before any financial decision.",
  },
];

export default async function EnglishPage() {
  const ctx = await getPriceContext();
  const [payload, history, premium, retailPayload] = await Promise.all([
    getDisplayPrices(ctx),
    getDailyHistory(30),
    getCalibration(),
    getDubaiRetailDisplayPrices(ctx.current.fxRates),
  ]);

  const { stats } = computeStats(payload, history, premium, "en");

  const historyPoints = history.map((b) => ({
    date: b.date,
    spotUsdOz: b.spotUsdOz,
    fxRates: b.fxRates,
  }));

  const aedData = payload.byCurrency.AED;
  const price24k = aedData?.rows.find((r) => r.carat === "24")?.perGram ?? 0;
  const priceValidUntil = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  const strings = {
    kicker: "Gold Price Today in UAE",
    perGram: "per gram",
    perOunce: "per ounce",
    carat: "K",
    sinceYesterday: "since yesterday",
    currencyLabel: "Currency",
    unitGram: "gram",
    unitOunce: "ounce",
    ctaText: "Follow us on WhatsApp",
    ctaSubtext: "Daily prices on our channel",
    botRow: "Prefer a conversation?",
    botLink: "Try the bot",
    faqTitle: "Frequently Asked Questions",
    faqs: FAQS_EN,
    source: "Live global spot rates (XAU/USD) — gold-api.com · FX rates — open.er-api.com",
    sourceLabel: "Source",
    sourceSpot: "Spot",
    sourceRetail: "Dubai",
    sourceRetailAttribution: "Retail prices — Century Gold",
    disclaimer: "Prices are for reference only. We don't publish investment recommendations.",
    privacy: "Privacy Policy",
    staleHint: "delayed update",
    langToggle: "عربي",
    langHref: "/",
    shareLabel: "Share",
    avg30Label: "vs. 30-day average",
    cheapestLabel: "Cheapest in the last 7 days",
  };

  const carats = [
    { carat: "24", name: "24K Gold Price in UAE", desc: "Live 24K gold price per gram in the UAE", ratio: 1 },
    { carat: "22", name: "22K Gold Price in UAE", desc: "Live 22K gold price per gram in the UAE", ratio: 22 / 24 },
    { carat: "21", name: "21K Gold Price in UAE", desc: "Live 21K gold price per gram in the UAE", ratio: 21 / 24 },
    { carat: "18", name: "18K Gold Price in UAE", desc: "Live 18K gold price per gram in the UAE", ratio: 18 / 24 },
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
                { "@type": "ListItem", position: 1, name: "Home", item: "https://www.gold24price.com/en" },
              ],
            },
            {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: FAQS_EN.map((f) => ({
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
                url: "https://www.gold24price.com/en",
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
        lang="en"
      />
    </>
  );
}
