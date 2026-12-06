
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Sheikh's Bakers | Freshly Baked, Made with Love",
    template: "%s | Sheikh's Bakers",
  },
  description:
    "Discover freshly baked cakes, breads, pastries and more at Sheikh's Bakers. Quality ingredients, beautiful creations and unforgettable taste.",
  applicationName: "Sheikh's Bakers",
  keywords: [
    "Sheikh's Bakers",
    "bakery",
    "cakes",
    "fresh bread",
    "pastries",
    "bakery Lahore",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
