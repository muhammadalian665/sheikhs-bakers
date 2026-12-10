"use client";

import { usePathname } from "next/navigation";

/** The customer footer isn't shown inside the staff and admin tools. */
export function FooterGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/staff") || pathname.startsWith("/admin")) return null;
  return children;
}
