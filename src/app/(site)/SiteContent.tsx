"use client";

import { useEffect, useMemo, useState } from "react";
import { track } from "@vercel/analytics";
import type { DisplayPayload, SiteCurrency, RetailDisplayPayload, PriceChange } from "@/lib/prices";
import type { Carat } from "@/lib/prices";
import { calibratedGramPrice } from "@/lib/prices";

type PriceSource = "spot" | "dubai-retail";

interface SiteStrings {
  kicker: string;
  perGram: string;
  perOunce: string;
  carat: string;
  sinceYesterday: string;
  currencyLabel: string;
  unitGram: string;
  unitOunce: string;
  ctaText: string;
  ctaSubtext: string;
  botRow: string;
  botLink: string;
  faqTitle: string;
  faqs: { q: string; a: string }[];
  source: string;
  sourceLabel: string;
  sourceSpot: string;
  sourceRetail: string;
  sourceSpotHint: string;
  sourceRetailHint: string;
  sourceRetailAttribution: string;
  disclaimer: string;
  privacy: string;
  staleHint: string;
  langToggle: string;
  langHref: string;
  shareLabel: string;
  trendLabel: string;
  lowLabel: string;
}

interface NormalizedView {
  rows: { karat: string; perGram: number; perOunce: number }[];
  karats: string[];
  timestamp: string;
  isStale: boolean;
  attribution: string;
  change: PriceChange | null;
}

interface SparkPoint {
  date: string;
  price: number;
}

interface HistoryPoint {
  date: string;
  spotUsdOz: number;
  fxRates: Record<string, number>;
}

interface SiteContentProps {
  payload: DisplayPayload;
  retailPayload: RetailDisplayPayload | null;
  strings: SiteStrings;
  history: HistoryPoint[];
  premium: number;
  lang: "ar" | "en";
}

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A16207]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white";

function formatPrice(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPriceShort(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatTimestamp(date: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-AE-u-nu-latn" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Dubai",
  }).format(new Date(date));
}

function formatSparkDate(date: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-AE-u-nu-latn" : "en-US", {
    day: "numeric",
    month: "short",
  }).format(new Date(date));
}

function Sparkline({
  points,
  lowIndex,
  lowLabel,
  lang,
  currency,
}: {
  points: SparkPoint[];
  lowIndex: number;
  lowLabel: string;
  lang: string;
  currency: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  if (points.length < 2) return null;
  const prices = points.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const GOLD = "#C9A227";
  const lastIndex = points.length - 1;

  return (
    <div
      dir="ltr"
      className="relative flex items-end w-full h-14 gap-[3px]"
      onMouseLeave={() => setActive(null)}
    >
      {points.map((p, i) => {
        const pct = ((p.price - min) / range) * 100;
        const h = Math.max(8, pct * 0.85 + 8);
        const isActive = active === i;
        const isLow = i === lowIndex;
        const isLast = i === lastIndex;
        const emphasized = isActive || isLast || isLow;
        return (
          <div
            key={i}
            className="relative flex-1 rounded-[3px] cursor-pointer transition-opacity duration-150"
            style={{
              height: `${h}%`,
              backgroundColor: isLow ? "#15803D" : GOLD,
              opacity: emphasized ? 1 : 0.4,
            }}
            onMouseEnter={() => setActive(i)}
            onClick={() => setActive(active === i ? null : i)}
          >
            {isLow && !isActive && (
              <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full bg-[#15803D]" />
            )}
            {isActive && (
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 pointer-events-none z-10 whitespace-nowrap rounded-lg bg-[#1C1917] px-2.5 py-1.5 text-xs text-white shadow-lg">
                {isLow && (
                  <span className="mb-0.5 block text-[10px] font-semibold text-[#4ADE80]">
                    {lowLabel}
                  </span>
                )}
                <span className="font-bold tabular-nums">{formatPrice(p.price)}</span>
                <span className="text-white/60"> {currency}</span>
                <br />
                <span className="text-white/50">{formatSparkDate(p.date, lang)}</span>
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#1C1917]" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function SiteContent({
  payload,
  retailPayload,
  strings,
  history,
  premium,
  lang,
}: SiteContentProps) {
  const [currency, setCurrency] = useState<SiteCurrency>("AED");
  const [unit, setUnit] = useState<"gram" | "ounce">("gram");
  const [activeKarat, setActiveKarat] = useState("24");
  const [showCurrencySheet, setShowCurrencySheet] = useState(false);
  const [faqOpen, setFaqOpen] = useState<number | null>(null);
  const [source, setSource] = useState<PriceSource>(
    retailPayload ? "dubai-retail" : "spot",
  );

  useEffect(() => {
    const stored = localStorage.getItem("gold24_price_source");
    if (stored === "spot") setSource("spot");
  }, []);

  function handleSourceChange(s: PriceSource) {
    setSource(s);
    if (s === "spot" && activeKarat === "14") setActiveKarat("24");
    localStorage.setItem("gold24_price_source", s);
    track("source_switch", { source: s, lang });
  }

  const sparkCarat: Carat = activeKarat === "14" ? "24" : (activeKarat as Carat);

  const view = useMemo<NormalizedView>(() => {
    const spotChange =
      (payload.byCurrency[currency] ?? payload.byCurrency.AED)?.change ?? null;
    if (source === "dubai-retail" && retailPayload) {
      const rd = retailPayload.byCurrency[currency] ?? retailPayload.byCurrency.AED;
      return {
        rows: rd.rows.map((r) => ({ karat: r.karat, perGram: r.perGram, perOunce: r.perOunce })),
        karats: rd.rows.map((r) => r.karat),
        timestamp: retailPayload.sourceUpdatedAt,
        isStale: Date.now() - new Date(retailPayload.scrapedAt).getTime() > 2 * 60 * 60 * 1000,
        attribution: strings.sourceRetailAttribution,
        // Retail has no stored day history; the daily % move tracks the global
        // market, so we reuse the spot day-change for the "since yesterday" badge.
        change: spotChange,
      };
    }
    const sd = payload.byCurrency[currency] ?? payload.byCurrency.AED;
    return {
      rows: sd.rows.map((r) => ({ karat: r.carat, perGram: r.perGram, perOunce: r.perOunce })),
      karats: ["24", "22", "21", "18"],
      timestamp: String(sd.fetchedAt),
      isStale: sd.stale || Date.now() - new Date(sd.fetchedAt).getTime() > 2 * 60 * 60 * 1000,
      attribution: strings.source,
      change: sd.change,
    };
  }, [source, currency, retailPayload, payload, strings.source, strings.sourceRetailAttribution]);

  const sparkline = useMemo<SparkPoint[]>(() => {
    return history.map((b) => {
      const fx = b.fxRates[currency] ?? b.fxRates.AED ?? 3.6725;
      const aedRate = b.fxRates.AED ?? 3.6725;
      return {
        date: b.date,
        price: calibratedGramPrice(b.spotUsdOz, fx, sparkCarat, premium, aedRate),
      };
    });
  }, [history, currency, sparkCarat, premium]);

  const { sparkMin, sparkMax, lowIndex } = useMemo(() => {
    if (sparkline.length < 2) return { sparkMin: 0, sparkMax: 0, lowIndex: -1 };
    let lo = 0;
    for (let i = 1; i < sparkline.length; i++) {
      if (sparkline[i].price < sparkline[lo].price) lo = i;
    }
    return {
      sparkMin: sparkline[lo].price,
      sparkMax: Math.max(...sparkline.map((p) => p.price)),
      lowIndex: lo,
    };
  }, [sparkline]);

  const activeRow = view.rows.find((r) => r.karat === activeKarat) ?? view.rows[0];
  const displayPrice = unit === "gram" ? activeRow.perGram : activeRow.perOunce;
  const unitLabel = unit === "gram" ? strings.unitGram : strings.unitOunce;
  const botUrl = process.env.NEXT_PUBLIC_BOT_URL ?? "https://wa.me/971524013502";
  const channelUrl = process.env.NEXT_PUBLIC_CHANNEL_URL ?? botUrl;
  const changeUp = view.change ? view.change.pct >= 0 : null;
  const hasChange = view.change && Math.abs(view.change.pct) >= 0.01;
  const sourceHint =
    source === "dubai-retail" ? strings.sourceRetailHint : strings.sourceSpotHint;

  async function handleShare() {
    track("share_click", { lang, currency, carat: activeKarat });
    const url =
      lang === "ar"
        ? "https://www.gold24price.com"
        : "https://www.gold24price.com/en";
    const text = `${strings.kicker} — ${formatPrice(displayPrice)} ${currency}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: strings.kicker, text, url });
      } catch {}
    } else {
      await navigator.clipboard.writeText(`${text}\n${url}`);
    }
  }

  const currencyOptions = (
    <>
      <div className="mb-5 grid grid-cols-3 gap-2.5">
        {payload.availableCurrencies.map((c) => (
          <button
            key={c}
            onClick={() => {
              setCurrency(c);
              setShowCurrencySheet(false);
            }}
            aria-pressed={c === currency}
            className={`cursor-pointer rounded-xl border px-3 py-3 text-sm font-semibold tabular-nums transition-colors ${FOCUS} ${
              c === currency
                ? "border-[#1C1917] bg-[#1C1917] text-[#E6C34A]"
                : "border-[#E7E0D0] bg-white text-[#57534E] hover:border-[#A16207]"
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {(["gram", "ounce"] as const).map((u) => (
          <button
            key={u}
            onClick={() => setUnit(u)}
            aria-pressed={unit === u}
            className={`cursor-pointer rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${FOCUS} ${
              unit === u
                ? "border-[#1C1917] bg-[#1C1917] text-[#E6C34A]"
                : "border-[#E7E0D0] bg-white text-[#57534E] hover:border-[#A16207]"
            }`}
          >
            {u === "gram" ? strings.unitGram : strings.unitOunce}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <main className="mx-auto max-w-md px-4 pb-14 sm:px-6 lg:max-w-5xl lg:px-8">
      {/* Header */}
      <header className="flex items-center justify-between py-5">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-lg"
          />
          <span className="text-lg font-bold tracking-tight text-[#1C1917]">
            gold24price
          </span>
        </div>
        <a
          href={strings.langHref}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold text-[#57534E] transition-colors hover:bg-black/[0.04] hover:text-[#1C1917] ${FOCUS}`}
        >
          {strings.langToggle}
        </a>
      </header>

      {/* Desktop popover backdrop — invisible click-catcher, mobile uses its own visible backdrop */}
      {showCurrencySheet && (
        <div
          className="fixed inset-0 z-40 hidden lg:block"
          onClick={() => setShowCurrencySheet(false)}
          aria-hidden="true"
        />
      )}

      {/* Hero Card */}
      <section className="hero-grid rounded-3xl border border-[#EFE9DA] bg-white p-6 shadow-[0_2px_16px_rgba(28,25,23,0.05)]">
        {/* Kicker (h1) + currency chip */}
        <div className="area-kicker flex items-start justify-between gap-3">
          <h1 className="text-[17px] font-bold leading-snug text-[#1C1917]">
            {strings.kicker}
          </h1>
          <div className="relative shrink-0">
            <button
              onClick={() => setShowCurrencySheet(true)}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E4DAC2] bg-[#F8F3E7] px-3.5 py-2 text-sm font-semibold text-[#57534E] shadow-sm transition-colors hover:border-[#A16207] hover:text-[#1C1917] active:bg-[#F2EAD6] ${FOCUS}`}
              aria-haspopup="dialog"
              aria-expanded={showCurrencySheet}
            >
              <span className="tabular-nums">{currency}</span>
              <span className="text-[#B8AC8C]">·</span>
              <span>{unitLabel}</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                className="text-[#A79A78]"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {/* Desktop popover — mobile uses the bottom sheet instead */}
            {showCurrencySheet && (
              <div
                className="hidden lg:block absolute end-0 top-full z-50 mt-2 w-72 rounded-2xl border border-[#E7E0D0] bg-white p-5 shadow-xl animate-[fade-up_0.15s_ease-out]"
                role="dialog"
                aria-label={strings.currencyLabel}
                onClick={(e) => e.stopPropagation()}
              >
                <p className="mb-3 text-sm font-semibold text-[#57534E]">
                  {strings.currencyLabel}
                </p>
                {currencyOptions}
              </div>
            )}
          </div>
        </div>

        {/* Source selector — only when retail data is available */}
        {retailPayload && (
          <div className="area-source mt-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-[#A79A78]">
                {strings.sourceLabel}
              </span>
              <div className="flex rounded-full border border-[#E4DAC2] bg-[#F8F3E7] p-0.5">
                {([
                  { value: "spot" as PriceSource, label: strings.sourceSpot },
                  { value: "dubai-retail" as PriceSource, label: strings.sourceRetail },
                ]).map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleSourceChange(opt.value)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      source === opt.value
                        ? "bg-[#1C1917] text-[#E6C34A] shadow-sm"
                        : "text-[#78716C] hover:text-[#57534E]"
                    } ${FOCUS}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-[#A79A78]">
              {sourceHint}
            </p>
          </div>
        )}

        {/* Price */}
        <div className="area-price mt-4 flex items-baseline gap-2">
          <span
            key={`${currency}-${activeKarat}-${unit}`}
            className="text-[clamp(3rem,15vw,4rem)] font-bold leading-none tracking-tight text-[#1C1917] tabular-nums animate-[fade-in_0.22s_ease-out]"
          >
            {formatPrice(displayPrice)}
          </span>
          <span className="text-lg font-semibold text-[#A79A78]">{currency}</span>
        </div>

        {/* Sub-line + delta */}
        <div className="area-delta mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <p className="text-sm text-[#78716C]">
            {lang === "ar"
              ? `للـ${unitLabel} · عيار ${activeKarat}`
              : `per ${unitLabel} · ${activeKarat}K`}
          </p>
          {hasChange && view.change && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                changeUp
                  ? "bg-[#FEE4E2] text-[#B42318]"
                  : "bg-[#DCFCE7] text-[#15803D]"
              }`}
            >
              {changeUp ? "▲" : "▼"} {changeUp ? "+" : ""}
              {view.change.pct.toFixed(2)}% · {strings.sinceYesterday}
            </span>
          )}
        </div>

        {/* Sparkline with timeframe + range labels */}
        {sparkline.length >= 2 && (
          <div className="area-chart mt-4 lg:mt-0">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#A79A78]">
              <span>{strings.trendLabel}</span>
              <span className="tabular-nums" dir="ltr">
                {formatPriceShort(sparkMin)}–{formatPriceShort(sparkMax)} {currency}
              </span>
            </div>
            <Sparkline
              points={sparkline}
              lowIndex={lowIndex}
              lowLabel={strings.lowLabel}
              lang={lang}
              currency={currency}
            />
          </div>
        )}

        {/* Karat selector */}
        <nav
          aria-label={strings.carat}
          className="area-karats mt-5 flex justify-center gap-3"
        >
          {view.karats.map((k) => {
            const isActive = k === activeKarat;
            return (
              <button
                key={k}
                onClick={() => setActiveKarat(k)}
                aria-pressed={isActive}
                className={`flex h-14 w-14 shrink-0 cursor-pointer flex-col items-center justify-center rounded-full transition-all duration-200 ${FOCUS} ${
                  isActive
                    ? "bg-[#1C1917] text-[#E6C34A] shadow-md"
                    : "border border-[#E7E0D0] bg-white text-[#78716C] hover:border-[#A16207] hover:text-[#57534E]"
                }`}
              >
                <span className="text-lg font-bold leading-none tabular-nums">
                  {k}
                </span>
                <span className="mt-0.5 text-[10px] leading-none opacity-80">
                  {strings.carat}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Timestamp */}
        <div className="area-time mt-5 flex items-center justify-center gap-1.5 text-xs text-[#78716C]">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              view.isStale ? "bg-[#B8AC8C]" : "bg-[#15803D]"
            }`}
            aria-hidden="true"
          />
          <time dateTime={new Date(view.timestamp).toISOString()}>
            {formatTimestamp(view.timestamp, lang)}
          </time>
          {view.isStale && <span>· {strings.staleHint}</span>}
        </div>

        {/* CTA row */}
        <div className="area-cta mt-5">
          <div className="flex gap-2.5">
            <a
              href={channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("whatsapp_channel_click", { lang })}
              className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#25D366] text-base font-semibold text-[#06301B] transition-transform hover:brightness-[1.03] active:scale-[0.99] ${FOCUS}`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                <path d="M12 2C6.477 2 2 6.477 2 12c0 1.89.525 3.66 1.438 5.168L2 22l4.832-1.438A9.955 9.955 0 0012 22c5.523 0 10-4.477 10-10S17.523 2 12 2zm0 18a7.96 7.96 0 01-4.11-1.14l-.29-.174-3.01.79.8-2.93-.19-.3A7.96 7.96 0 014 12c0-4.411 3.589-8 8-8s8 3.589 8 8-3.589 8-8 8z" />
              </svg>
              {strings.ctaText}
            </a>
            <button
              onClick={handleShare}
              className={`flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-[#E7E0D0] bg-white text-[#57534E] transition-colors hover:border-[#A16207] hover:text-[#1C1917] active:bg-[#F8F3E7] ${FOCUS}`}
              aria-label={strings.shareLabel}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-[#78716C]">
            {strings.ctaSubtext}
          </p>
        </div>
      </section>

      {/* Bot row */}
      <p className="mt-6 text-center text-sm text-[#78716C]">
        {strings.botRow}{" "}
        <a
          href={botUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("bot_link_click", { lang })}
          className={`rounded font-semibold text-[#A16207] underline underline-offset-2 hover:text-[#855107] ${FOCUS}`}
        >
          {strings.botLink}
        </a>
      </p>

      {/* FAQ */}
      <section className="mt-9">
        <h2 className="mb-3 text-lg font-bold text-[#1C1917]">
          {strings.faqTitle}
        </h2>
        <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
          {strings.faqs.map((faq, i) => {
            const open = faqOpen === i;
            return (
              <div
                key={i}
                className="overflow-hidden rounded-2xl border border-[#EFE9DA] bg-white"
              >
                <button
                  onClick={() => setFaqOpen(open ? null : i)}
                  aria-expanded={open}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-start text-sm font-medium text-[#1C1917] ${FOCUS}`}
                >
                  <span>{faq.q}</span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className={`shrink-0 text-[#A79A78] transition-transform duration-200 ${
                      open ? "rotate-180" : ""
                    }`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                <div
                  className="grid transition-[grid-template-rows] duration-200 ease-out"
                  style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
                >
                  <div className="overflow-hidden">
                    <p className="ar-body-text px-4 pb-4 text-sm leading-relaxed text-[#57534E]">
                      {faq.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-9 space-y-1.5 border-t border-[#EFE9DA] pt-5 text-center text-xs text-[#78716C]">
        <p className="ar-body-text">{view.attribution}</p>
        <p className="ar-body-text">{strings.disclaimer}</p>
        <a
          href="/privacy"
          className={`inline-block rounded font-medium text-[#A16207] underline underline-offset-2 hover:text-[#855107] ${FOCUS}`}
        >
          {strings.privacy}
        </a>
      </footer>

      {/* Currency bottom sheet — mobile only; desktop uses the popover above */}
      {showCurrencySheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 animate-[fade-in_0.2s_ease-out] lg:hidden"
          onClick={() => setShowCurrencySheet(false)}
          role="dialog"
          aria-modal="true"
          aria-label={strings.currencyLabel}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-8 shadow-2xl animate-[sheet-up_0.28s_cubic-bezier(0.32,0.72,0,1)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#E7E0D0]" />
            <p className="mb-3 text-sm font-semibold text-[#57534E]">
              {strings.currencyLabel}
            </p>
            {currencyOptions}
          </div>
        </div>
      )}
    </main>
  );
}
