import type { Metadata } from "next";
import { headers } from "next/headers";
import { Noto_Kufi_Arabic } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const notoKufi = Noto_Kufi_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700"],
  variable: "--font-kufi",
  display: "swap",
});

export const metadata: Metadata = {
  title: "سعر الذهب اليوم في الإمارات — Gold24Price",
  description:
    "أسعار الذهب اليوم في الإمارات لحظة بلحظة — عيار 24، 22، 21، 18 قيراط بالدرهم الإماراتي والدولار. سعر جرام الذهب وأونصة الذهب. تحديث كل 5 دقائق من الأسعار العالمية.",
  metadataBase: new URL("https://www.gold24price.com"),
  alternates: {
    canonical: "/",
    languages: { ar: "/", en: "/en" },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/favicon.png", type: "image/png", sizes: "32x32" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "سعر الذهب اليوم في الإمارات",
    description: "أسعار الذهب الحية — 24/22/21/18 قيراط بالدرهم",
    type: "website",
    locale: "ar_AE",
    alternateLocale: "en_US",
    siteName: "Gold24Price",
    images: [
      {
        url: "/api/og/price-card",
        width: 1200,
        height: 630,
        alt: "سعر الذهب اليوم",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "سعر الذهب اليوم في الإمارات — Gold24Price",
    description: "أسعار الذهب الحية — 24/22/21/18 قيراط بالدرهم",
    images: ["/api/og/price-card"],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const h = await headers();
  const pathname = h.get("x-nextjs-path") ?? h.get("x-invoke-path") ?? "";
  const isEn = pathname.startsWith("/en");

  return (
    <html
      lang={isEn ? "en" : "ar"}
      dir={isEn ? "ltr" : "rtl"}
      className={notoKufi.variable}
    >
      <body className="min-h-dvh font-[family-name:var(--font-kufi)]">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
