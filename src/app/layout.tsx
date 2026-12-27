import type { Metadata, Viewport } from "next";
import { Archivo, Urbanist } from "next/font/google";
import "./globals.css";

const display = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const text = Urbanist({ subsets: ["latin"], variable: "--font-urbanist", display: "swap" });

export const metadata: Metadata = {
  title: "PitStop 63 | Cars & Coffee, Lahore (unofficial concept)",
  description: "The original vision, rebrewed! An unofficial concept site for PitStop 63, a specialty coffee shop in DHA Phase 6, Lahore.",
  robots: { index: false, follow: false }, // a pitch, so it should not compete with the real brand in search
};
export const viewport: Viewport = { themeColor: "#120d0b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
