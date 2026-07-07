import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://www.gold24price.com";
  const now = new Date();

  return [
    { url: base, lastModified: now, changeFrequency: "hourly", priority: 1, alternates: { languages: { ar: base, en: `${base}/en` } } },
    { url: `${base}/en`, lastModified: now, changeFrequency: "hourly", priority: 0.9, alternates: { languages: { ar: base, en: `${base}/en` } } },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
  ];
}
