import type { Metadata, Viewport } from "next";
import { Rozha_One } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import "./globals.css";

/** The one display face, self-hosted and subset by Next.js (SRS §6). */
const rozha = Rozha_One({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-rozha",
});

export const metadata: Metadata = {
  title: {
    default: "Sheikh's Bakers | Cakes, bread and pastries in Lahore",
    template: "%s | Sheikh's Bakers",
  },
  description:
    "Order cakes, bread and pastries from Sheikh's Bakers in Johar Town, DHA and Model Town, Lahore. Delivery or pickup, cash on delivery.",
  applicationName: "Sheikh's Bakers",
  keywords: ["Sheikh's Bakers", "bakery Lahore", "cakes", "fresh bread", "pastries", "custom cakes"],
};

export const viewport: Viewport = {
  themeColor: "#3a1f15",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={rozha.variable}>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
