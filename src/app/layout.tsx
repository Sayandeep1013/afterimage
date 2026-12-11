import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Nav } from "@/components/Nav";
import { AdFooter } from "@/components/ads/AdFooter";
import { AdsRuntime } from "@/components/ads/AdsRuntime";
import { dailyDate } from "@/lib/daily";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "afterimage: memory games", template: "%s · afterimage" },
  description:
    "see it, lose it, rebuild it. short perception and memory games with dailies and challenge links.",
  icons: { icon: "/icon.svg" },
  openGraph: { siteName: "afterimage", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <Nav today={dailyDate(new Date(), process.env.DAILY_TZ ?? "UTC")} />
        {children}
        <AdFooter />
        <AdsRuntime />
      </body>
    </html>
  );
}
