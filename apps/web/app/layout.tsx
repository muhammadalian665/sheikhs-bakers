import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Sheikh's Bakers | Freshly Baked, Made with Love",
    template: "%s | Sheikh's Bakers",
  },
  description:
    "Order freshly baked cakes, breads and pastries from Sheikh's Bakers in Johar Town, DHA and Model Town, Lahore. Delivery or pickup, cash on delivery.",
  applicationName: "Sheikh's Bakers",
  keywords: ["Sheikh's Bakers", "bakery", "cakes", "fresh bread", "pastries", "bakery Lahore"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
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
