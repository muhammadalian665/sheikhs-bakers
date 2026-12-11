import type { IngredientUnit, OrderSource, OrderStatus, Role, StockReason } from "./types";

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

const ROLE_LABEL: Record<Role, string> = {
  CUSTOMER: "Customer",
  BRANCH_STAFF: "Branch staff",
  BRANCH_MANAGER: "Branch manager",
  ADMIN: "Admin (owner)",
  SUPER_DEV: "Developer",
};

export function roleLabel(role: Role): string {
  return ROLE_LABEL[role] ?? role;
}

export function isStaff(role: Role): boolean {
  return role !== "CUSTOMER";
}

export function isAdmin(role: Role): boolean {
  return role === "ADMIN" || role === "SUPER_DEV";
}

const unsplash = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1600&q=80`;

/**
 * Brand photography (Unsplash, free licence). Placeholders until the client
 * supplies their own photos (SRS §2 Q26); swap the IDs here.
 */
export const PHOTOS = {
  // No visible shop names or foreign prices in any of these (checked).
  shop: unsplash("1568254183919-78a4f43a2877"),
  dough: unsplash("1517686469429-8bdb88b9f907"),
  counter: unsplash("1568254183919-78a4f43a2877"),
  cakes: unsplash("1535141192574-5d4897c12636"),
  pastries: unsplash("1530610476181-d83430b64dcd"),
  bread: unsplash("1549931319-a545dcf3bc73"),
  custom: unsplash("1586985289688-ca3cf47d3e6e"),
} as const;

/** A photo that matches the category, for products without their own. */
export function categoryImage(categoryName: string | null | undefined): string {
  const name = (categoryName ?? "").toLowerCase();
  if (name.includes("custom")) return PHOTOS.custom;
  if (name.includes("cake")) return PHOTOS.cakes;
  if (/pastr|patt|puff|croissant|biscuit|cookie/.test(name)) return PHOTOS.pastries;
  if (/bread|bun|loaf|rusk/.test(name)) return PHOTOS.bread;
  return PHOTOS.counter;
}

/** Old placeholder URLs in the data (e.g. example.com) fall back too. */
export function productImage(url: string | null | undefined, categoryName?: string | null): string {
  if (!url || !url.startsWith("https://") || url.includes("://example.com")) {
    return categoryImage(categoryName);
  }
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

/** Short unit names for ingredient amounts (stored as g, ml or pieces). */
export const UNIT_LABEL: Record<IngredientUnit, string> = { G: "g", ML: "ml", PCS: "pcs" };

/** "2.5 kg", "750 g", "12 pcs": big weights and volumes read better in kg and litres. */
export function formatQty(qty: number, unit: IngredientUnit): string {
  const sign = qty < 0 ? "−" : "";
  const n = Math.abs(qty);
  if (unit !== "PCS" && n >= 1000) {
    const big = (n / 1000).toLocaleString("en-PK", { maximumFractionDigits: 2 });
    return `${sign}${big} ${unit === "G" ? "kg" : "L"}`;
  }
  return `${sign}${n.toLocaleString("en-PK")} ${UNIT_LABEL[unit]}`;
}

export const STOCK_REASON_LABEL: Record<StockReason, string> = {
  SALE: "Sold",
  CANCEL_RETURN: "Cancelled order returned",
  RESTOCK: "Received",
  USAGE: "Used",
  WASTE: "Wasted",
  ADJUST: "Counted",
};

/** ST-05: how the order came in. */
export const SOURCE_LABEL: Record<OrderSource, string> = {
  WEB: "Online",
  PHONE: "Phone",
  WHATSAPP: "WhatsApp",
  WALK_IN: "Walk-in",
};
