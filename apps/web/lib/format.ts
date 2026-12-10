import type { OrderStatus, Role } from "./types";

/** BR-10: amounts are integer paisa. */
export function formatPaisa(paisa: number): string {
  return `Rs. ${(paisa / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

const TIME_ZONE = "Asia/Karachi";

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** "09:00" → "9:00 am" */
export function formatHours(opensAt: string | null, closesAt: string | null): string {
  if (!opensAt || !closesAt) return "Open daily";
  const fmt = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    const suffix = h >= 12 ? "pm" : "am";
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
  };
  return `${fmt(opensAt)} – ${fmt(closesAt)}`;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Placed",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  READY_FOR_PICKUP: "Ready for pickup",
  COLLECTED: "Collected",
  CANCELLED: "Cancelled",
};

/** Steps shown on the tracking page (CU-10). */
export const STATUS_STEPS = {
  DELIVERY: ["PLACED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"],
  PICKUP: ["PLACED", "PREPARING", "READY_FOR_PICKUP", "COLLECTED"],
} as const satisfies Record<string, OrderStatus[]>;

/** The single next step staff can move an order to (BR-05). */
export function nextStatus(
  fulfilment: "DELIVERY" | "PICKUP",
  status: OrderStatus,
): OrderStatus | null {
  const steps: readonly OrderStatus[] = STATUS_STEPS[fulfilment];
  const index = steps.indexOf(status);
  return index >= 0 && index < steps.length - 1 ? steps[index + 1] : null;
}

export const FINAL_STATUSES: OrderStatus[] = ["DELIVERED", "COLLECTED", "CANCELLED"];

export function isStaff(role: Role): boolean {
  return role !== "CUSTOMER";
}

export function isAdmin(role: Role): boolean {
  return role === "ADMIN" || role === "SUPER_DEV";
}

/** Product photos; placeholder until the client supplies real ones. */
export const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=900&q=80";

/** Old placeholder URLs in the data (e.g. example.com) fall back too. */
export function productImage(url: string | null | undefined): string {
  if (!url || !url.startsWith("https://") || url.includes("://example.com")) return FALLBACK_IMAGE;
  return url;
}

/**
 * Hosts the Next.js server may fetch to resize images (see next.config.ts).
 * Other admin-entered URLs load directly in the browser, so the server never
 * fetches arbitrary URLs (SRS §16, SSRF).
 */
const OPTIMIZED_HOSTS = ["images.unsplash.com"];

export function canOptimizeImage(url: string): boolean {
  try {
    return OPTIMIZED_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}
