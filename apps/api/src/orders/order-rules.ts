import { Fulfilment, OrderStatus } from '../generated/prisma/enums.js';

/**
 * Order rules from the client SRS, kept in one place and unit tested.
 *
 *   Delivery: PLACED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
 *   Pickup:   PLACED → PREPARING → READY_FOR_PICKUP → COLLECTED
 *   Any time before DELIVERED/COLLECTED → CANCELLED
 */
const NEXT: Record<Fulfilment, Partial<Record<OrderStatus, OrderStatus>>> = {
  DELIVERY: {
    PLACED: OrderStatus.PREPARING,
    PREPARING: OrderStatus.OUT_FOR_DELIVERY,
    OUT_FOR_DELIVERY: OrderStatus.DELIVERED,
  },
  PICKUP: {
    PLACED: OrderStatus.PREPARING,
    PREPARING: OrderStatus.READY_FOR_PICKUP,
    READY_FOR_PICKUP: OrderStatus.COLLECTED,
  },
};

export const FINAL_STATUSES: OrderStatus[] = [
  OrderStatus.DELIVERED,
  OrderStatus.COLLECTED,
  OrderStatus.CANCELLED,
];

export function isFinal(status: OrderStatus): boolean {
  return FINAL_STATUSES.includes(status);
}

export function nextStatus(
  fulfilment: Fulfilment,
  current: OrderStatus,
): OrderStatus | null {
  return NEXT[fulfilment][current] ?? null;
}

/** BR-05: only one step forward, or cancel before a final status. */
export function canTransition(
  fulfilment: Fulfilment,
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  if (to === OrderStatus.CANCELLED) return !isFinal(from);
  return nextStatus(fulfilment, from) === to;
}

/** BR-03: customers may cancel only until the order reaches PREPARING. */
export function customerCanCancel(status: OrderStatus): boolean {
  return status === OrderStatus.PLACED;
}

/** Discovery Q14: cash on delivery up to PKR 15,000. */
export const COD_LIMIT_PAISA = 15_000_00;
export const MAX_SCHEDULE_DAYS = 7;
/** Earliest a scheduled order can be for, when no item needs longer. */
export const MIN_SCHEDULE_MINUTES = 30;

const KARACHI_OFFSET_MINUTES = 5 * 60; // UTC+5, no daylight saving

/** Minutes since midnight in Asia/Karachi. */
export function karachiMinutesOfDay(date: Date): number {
  const minutes = date.getUTCHours() * 60 + date.getUTCMinutes() + KARACHI_OFFSET_MINUTES;
  return ((minutes % 1440) + 1440) % 1440;
}

/** UTC range of one calendar day in Asia/Karachi ("2026-12-10"). */
export function karachiDayRange(day: string): { start: Date; end: Date } {
  const [y, m, d] = day.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d) - KARACHI_OFFSET_MINUTES * 60_000);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60_000) };
}

export function karachiToday(now = new Date()): string {
  const local = new Date(now.getTime() + KARACHI_OFFSET_MINUTES * 60_000);
  return local.toISOString().slice(0, 10);
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Whether a branch is open at `date`. Branches without hours are always
 * open. Handles hours that pass midnight (e.g. 10:00–01:00).
 */
export function isWithinHours(
  date: Date,
  opensAt: string | null,
  closesAt: string | null,
): boolean {
  if (!opensAt || !closesAt) return true;
  const now = karachiMinutesOfDay(date);
  const open = toMinutes(opensAt);
  const close = toMinutes(closesAt);
  if (open === close) return true;
  return open < close ? now >= open && now < close : now >= open || now < close;
}
