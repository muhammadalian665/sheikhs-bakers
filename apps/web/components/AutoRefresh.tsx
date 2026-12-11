"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Polling (SRS ADR-6, Phase 1–2): re-fetches the page's server data every
 * few seconds while the tab is visible, and right away when it comes back
 * into view or the connection returns. With `background`, it keeps polling
 * while the tab is hidden (the order board must alert even then; browsers
 * slow hidden timers down to about once a minute).
 */
export function AutoRefresh({ seconds = 15, background = false }: { seconds?: number; background?: boolean }) {
  const router = useRouter();

  useEffect(() => {
    const tick = () => {
      if ((background || document.visibilityState === "visible") && navigator.onLine) router.refresh();
    };
    const timer = window.setInterval(tick, seconds * 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [router, seconds, background]);

  return null;
}
