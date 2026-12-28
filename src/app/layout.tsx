import type { Metadata, Viewport } from "next";
import { Archivo, Urbanist } from "next/font/google";
import { INTRO_SCRIPT } from "@/lib/session";
import "./globals.css";

const display = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const text = Urbanist({ subsets: ["latin"], variable: "--font-urbanist", display: "swap" });

const title = "PitStop 63 | Cars & Coffee, Lahore (unofficial concept)";
const description = "The original vision, rebrewed! One lap of PitStop 63, a specialty coffee shop in DHA Phase 6, Lahore. Unofficial concept by Mustafa Rana.";

const images = [{ url: "/share.png", width: 1200, height: 630, alt: "PitStop 63 logo, the line The original vision, rebrewed! and a Salted Caramel Latte" }];

export const metadata: Metadata = {
  // Share previews need a full address: set SITE_URL when the site gets one
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3063"),
  title, description,
  robots: { index: false, follow: false }, // a pitch, so it should not compete with the real brand in search
  openGraph: { type: "website", siteName: "PitStop 63 concept", locale: "en_PK", title, description, images },
  twitter: { card: "summary_large_image", title, description, images },
};
export const viewport: Viewport = { themeColor: "#120d0b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${text.variable}`}>
      <body><script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />{children}</body>
    </html>
  );
}
