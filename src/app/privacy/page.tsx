import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — Gold24Price",
};

export default function PrivacyPage() {
  return (
    <main dir="ltr" lang="en" className="mx-auto max-w-2xl px-6 py-12 bg-[#F5F0E4] text-[#231F14] min-h-dvh">
      <h1 className="text-2xl font-semibold text-[#231F14]">Privacy Policy</h1>
      <p className="mt-1 text-sm text-[#8A7F63]">
        Effective date: 4 July 2026 &middot; Last updated: 4 July 2026
      </p>

      <section className="mt-8 space-y-6 text-sm leading-relaxed text-[#6B6353]">
        <div>
          <h2 className="font-medium text-[#231F14]">1. Who we are</h2>
          <p>
            Gold24Price (&ldquo;we&rdquo;, &ldquo;us&rdquo;) operates a WhatsApp
            bot that provides live gold price information. This policy explains
            what data we collect through the bot and how we use it.
          </p>
        </div>

        <div>
          <h2 className="font-medium text-[#231F14]">2. Data we collect</h2>
          <ul className="ml-4 mt-1 list-disc space-y-1">
            <li>
              <strong>WhatsApp phone number and display name</strong> — provided
              automatically by WhatsApp when you message the bot.
            </li>
            <li>
              <strong>Preferences</strong> — your chosen language and currency,
              so we can remember them for next time.
            </li>
            <li>
              <strong>Approximate location</strong> — only when you voluntarily
              share your location to find nearby gold shops. We round coordinates
              to approximately 1&nbsp;km precision and store only a city-level
              label (e.g.&nbsp;&ldquo;Dubai&rdquo;). We never store your exact
              GPS position.
            </li>
            <li>
              <strong>Usage events</strong> — which features you use (prices,
              currency change, shop search) in aggregate, to improve the service.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-medium text-[#231F14]">3. How we use your data</h2>
          <ul className="ml-4 mt-1 list-disc space-y-1">
            <li>Deliver gold price information in your preferred currency.</li>
            <li>Remember your preferences so you don&rsquo;t have to re-enter them.</li>
            <li>Show aggregate usage trends (e.g.&nbsp;most popular currencies) to improve the product.</li>
          </ul>
          <p className="mt-2">
            We do <strong>not</strong> sell, rent, or share your personal data
            with third parties for marketing purposes.
          </p>
        </div>

        <div>
          <h2 className="font-medium text-[#231F14]">4. Third-party services</h2>
          <p>
            The bot runs on Meta&rsquo;s WhatsApp Business Platform. Messages
            are processed through Meta&rsquo;s infrastructure subject to{" "}
            <a
              href="https://www.whatsapp.com/legal/privacy-policy"
              className="text-[#C9A227] underline underline-offset-2"
              target="_blank"
              rel="noopener noreferrer"
            >
              WhatsApp&rsquo;s Privacy Policy
            </a>
            . Our server infrastructure is hosted on Vercel (USA) and our
            database on Neon (USA).
          </p>
        </div>

        <div>
          <h2 className="font-medium text-[#231F14]">5. Data retention</h2>
          <p>
            We retain your preferences and usage data for as long as you use the
            bot. If you stop using the service, your data is automatically
            deleted after 12&nbsp;months of inactivity. You can request deletion
            at any time by messaging &ldquo;delete my data&rdquo; to the bot or
            contacting us below.
          </p>
        </div>

        <div>
          <h2 className="font-medium text-[#231F14]">6. Your rights</h2>
          <p>
            You may request access to, correction of, or deletion of your
            personal data at any time by contacting us.
          </p>
        </div>

        <div>
          <h2 className="font-medium text-[#231F14]">7. Changes</h2>
          <p>
            We may update this policy from time to time. Material changes will
            be communicated through the bot.
          </p>
        </div>

        <div>
          <h2 className="font-medium text-[#231F14]">8. Contact</h2>
          <p>
            For privacy questions or data requests, email{" "}
            <a
              href="mailto:autoflow101@gmail.com"
              className="text-[#C9A227] underline underline-offset-2"
            >
              autoflow101@gmail.com
            </a>
            .
          </p>
        </div>
      </section>
    </main>
  );
}
