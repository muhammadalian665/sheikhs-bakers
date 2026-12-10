import {
  canTransition,
  customerCanCancel,
  isWithinHours,
  karachiDayRange,
  karachiToday,
  nextStatus,
} from './order-rules.js';

describe('order status machine (BR-05)', () => {
  it('moves delivery orders forward one step at a time', () => {
    expect(canTransition('DELIVERY', 'PLACED', 'PREPARING')).toBe(true);
    expect(canTransition('DELIVERY', 'PREPARING', 'OUT_FOR_DELIVERY')).toBe(true);
    expect(canTransition('DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED')).toBe(true);
  });

  it('rejects skipping steps and going backwards', () => {
    expect(canTransition('DELIVERY', 'PLACED', 'DELIVERED')).toBe(false);
    expect(canTransition('DELIVERY', 'PREPARING', 'PLACED')).toBe(false);
    expect(canTransition('DELIVERY', 'DELIVERED', 'OUT_FOR_DELIVERY')).toBe(false);
  });

  it('uses pickup steps for pickup orders', () => {
    expect(nextStatus('PICKUP', 'PREPARING')).toBe('READY_FOR_PICKUP');
    expect(nextStatus('PICKUP', 'READY_FOR_PICKUP')).toBe('COLLECTED');
    expect(canTransition('PICKUP', 'PREPARING', 'OUT_FOR_DELIVERY')).toBe(false);
  });

  it('allows cancelling only before a final status', () => {
    expect(canTransition('DELIVERY', 'PREPARING', 'CANCELLED')).toBe(true);
    expect(canTransition('DELIVERY', 'DELIVERED', 'CANCELLED')).toBe(false);
    expect(canTransition('PICKUP', 'COLLECTED', 'CANCELLED')).toBe(false);
    expect(canTransition('PICKUP', 'CANCELLED', 'CANCELLED')).toBe(false);
  });

  it('lets customers cancel only before preparing (BR-03)', () => {
    expect(customerCanCancel('PLACED')).toBe(true);
    expect(customerCanCancel('PREPARING')).toBe(false);
    expect(customerCanCancel('OUT_FOR_DELIVERY')).toBe(false);
  });
});

describe('branch hours (Asia/Karachi)', () => {
  // 2026-12-10T05:00Z is 10:00 in Karachi
  const tenAm = new Date('2026-12-10T05:00:00Z');
  const elevenPm = new Date('2026-12-10T18:00:00Z');
  const halfPastMidnight = new Date('2026-12-10T19:30:00Z');

  it('treats branches without hours as always open', () => {
    expect(isWithinHours(tenAm, null, null)).toBe(true);
  });

  it('checks normal daytime hours', () => {
    expect(isWithinHours(tenAm, '09:00', '22:00')).toBe(true);
    expect(isWithinHours(elevenPm, '09:00', '22:00')).toBe(false);
  });

  it('handles hours that pass midnight', () => {
    expect(isWithinHours(halfPastMidnight, '10:00', '01:00')).toBe(true);
    expect(isWithinHours(new Date('2026-12-10T21:00:00Z'), '10:00', '01:00')).toBe(false);
  });
});

describe('Karachi day boundaries', () => {
  it('starts the Karachi day at 19:00 UTC the day before', () => {
    const { start, end } = karachiDayRange('2026-12-10');
    expect(start.toISOString()).toBe('2026-12-09T19:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-10T19:00:00.000Z');
  });

  it('rolls over to the next day at 19:00 UTC', () => {
    expect(karachiToday(new Date('2026-12-10T18:59:00Z'))).toBe('2026-12-10');
    expect(karachiToday(new Date('2026-12-10T19:00:00Z'))).toBe('2026-12-11');
  });
});
