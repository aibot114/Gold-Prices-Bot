import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Gold Price Today in UAE — Gold24Price",
  description:
    "Live gold prices in the UAE for all karats (24, 22, 21, 18K) in AED, USD, INR, and more. Updated every 5 minutes from global spot rates.",
  alternates: {
    canonical: "/en",
    languages: { ar: "/", en: "/en" },
  },
  openGraph: {
    title: "Gold Price Today in UAE",
    description: "Live gold prices — 24/22/21/18K in AED",
    type: "website",
    locale: "en_US",
    alternateLocale: "ar_AE",
    siteName: "Gold24Price",
    images: [
      {
        url: "/api/og/price-card?lang=en",
        width: 1200,
        height: 630,
        alt: "Gold Price Today",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Gold Price Today in UAE — Gold24Price",
    description: "Live gold prices — 24/22/21/18K in AED",
    images: ["/api/og/price-card?lang=en"],
  },
};

export default function EnLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="en" dir="ltr">
      {children}
    </div>
  );
}
