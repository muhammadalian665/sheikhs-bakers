import { emailTemplates, type OrderEmailData } from './notifications.service.js';

const order: OrderEmailData = {
  id: 42,
  orderNo: 'SB-000042',
  customerName: 'Ayesha',
  fulfilment: 'DELIVERY',
  totalPaisa: 215000,
  deliveryFeePaisa: 15000,
  scheduledFor: null,
  branch: { name: 'Johar Town', phone: '042-1234567' },
  addressSnapshot: { line1: 'House 12, Street 4', area: 'Johar Town', city: 'Lahore' },
  items: [{ qty: 2, nameSnapshot: 'Chocolate Brownie', variantLabel: 'Box of 6', lineTotalPaisa: 200000 }],
};

describe('order email templates (CU-13)', () => {
  beforeAll(() => {
    process.env.DATABASE_URL ??= 'postgresql://localhost/x';
    process.env.JWT_SECRET ??= 'x'.repeat(32);
  });

  it('confirms a placed order with items, total, address and a tracking link', () => {
    const email = emailTemplates.orderPlaced(order);
    expect(email.type).toBe('ORDER_PLACED');
    expect(email.subject).toContain('SB-000042');
    expect(email.body).toContain('2 × Chocolate Brownie (Box of 6) — Rs. 2,000');
    expect(email.body).toContain('Delivery — Rs. 150');
    expect(email.body).toContain('Total — Rs. 2,150 (cash on delivery)');
    expect(email.body).toContain('Delivery to: House 12, Street 4, Johar Town, Lahore');
    expect(email.body).toMatch(/Track your order: .+\/orders\/42/);
    expect(email.body).toContain('042-1234567');
  });

  it('says pickup and cash at pickup for pickup orders', () => {
    const email = emailTemplates.orderPlaced({ ...order, fulfilment: 'PICKUP', deliveryFeePaisa: 0, addressSnapshot: null });
    expect(email.body).toContain('Pickup from: Johar Town');
    expect(email.body).toContain('cash at pickup');
    expect(email.body).not.toContain('Delivery —');
  });

  it('thanks the customer when delivered or collected', () => {
    expect(emailTemplates.orderCompleted(order).type).toBe('ORDER_DELIVERED');
    expect(emailTemplates.orderCompleted({ ...order, fulfilment: 'PICKUP' }).type).toBe('ORDER_COLLECTED');
  });

  it('gives the reason when an order is cancelled', () => {
    const email = emailTemplates.orderCancelled({ ...order, cancelledReason: 'Sold out of brownies' });
    expect(email.body).toContain('Reason: Sold out of brownies');
    expect(email.body).toContain('You have not been charged');
  });
});
