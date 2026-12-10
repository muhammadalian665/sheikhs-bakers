import request from 'supertest';
import { API, checkout, createApp, createBranch, createProduct, fillCart, userWithToken, type Ctx } from './helpers.js';
import { UserRole } from '../src/generated/prisma/enums.js';
import { NotificationsWorker, MAX_ATTEMPTS } from '../src/notifications/notifications.worker.js';
import { MailProvider } from '../src/notifications/mail.provider.js';

describe('Order emails through the outbox (CU-13, SY-01, SRS §17)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;
  let worker: NotificationsWorker;

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
    worker = ctx.app.get(NotificationsWorker);
    // Other test files queue emails they never send; start from an empty
    // queue so the worker's batch contains this file's emails.
    await ctx.prisma.notification.updateMany({ where: { status: 'PENDING' }, data: { status: 'SENT' } });
  });
  afterAll(() => ctx.app.close());

  const emailsTo = (to: string) =>
    ctx.prisma.notification.findMany({ where: { to }, orderBy: { id: 'asc' } });

  async function placedOrder() {
    const branch = await createBranch(ctx, 'Email');
    const { variant } = await createProduct(ctx, { name: 'Tart', pricePaisa: 30000, stock: 10, branchIds: [branch.id] });
    const customer = await userWithToken(ctx);
    await fillCart(ctx, customer.token, branch.id, variant.id, 2);
    const order = await checkout(ctx, customer.token, { fulfilment: 'PICKUP' }).expect(201);
    return { branch, customer, order: order.body };
  }

  it('queues a confirmation with the order in the same transaction, then sends it', async () => {
    const { customer, order } = await placedOrder();

    const [queued] = await emailsTo(customer.user.email);
    expect(queued).toMatchObject({ type: 'ORDER_PLACED', status: 'PENDING' });
    expect(queued.subject).toContain(order.orderNo);
    expect(queued.body).toContain(`https://shop.example/orders/${order.id}`);

    await worker.runOnce();
    const [sent] = await emailsTo(customer.user.email);
    expect(sent).toMatchObject({ status: 'SENT', attempts: 1 });
    expect(sent.sentAt).not.toBeNull();
  });

  it('does not queue an email when checkout fails', async () => {
    const branch = await createBranch(ctx, 'No Email');
    const { variant } = await createProduct(ctx, { name: 'Gone', pricePaisa: 30000, stock: 1, branchIds: [branch.id] });
    const customer = await userWithToken(ctx);
    await fillCart(ctx, customer.token, branch.id, variant.id, 1);
    await ctx.prisma.branchProduct.update({
      where: { branchId_variantId: { branchId: branch.id, variantId: variant.id } },
      data: { stockQty: 0 },
    });

    await checkout(ctx, customer.token, { fulfilment: 'PICKUP' }).expect(409);
    expect(await emailsTo(customer.user.email)).toHaveLength(0);
  });

  it('emails the customer when the order is collected and when one is cancelled', async () => {
    const { branch, customer, order } = await placedOrder();
    const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
    for (const status of ['PREPARING', 'READY_FOR_PICKUP', 'COLLECTED']) {
      await request(server).patch(`${API}/staff/orders/${order.id}/status`).auth(staff.token, { type: 'bearer' })
        .send({ status }).expect(200);
    }

    const second = await placedOrder();
    await request(server).post(`${API}/orders/${second.order.id}/cancel`).auth(second.customer.token, { type: 'bearer' })
      .send({ reason: 'Changed my plans' }).expect(200);

    expect((await emailsTo(customer.user.email)).map((e) => e.type)).toEqual(['ORDER_PLACED', 'ORDER_COLLECTED']);
    const cancelled = (await emailsTo(second.customer.user.email)).at(-1)!;
    expect(cancelled.type).toBe('ORDER_CANCELLED');
    expect(cancelled.body).toContain('Reason: Changed my plans');
  });

  it('retries a failed send later and gives up after the last attempt', async () => {
    const { customer } = await placedOrder();
    const mail = ctx.app.get(MailProvider);
    const spy = vi.spyOn(mail, 'send').mockRejectedValue(new Error('SMTP down'));

    await worker.runOnce();
    let [email] = await emailsTo(customer.user.email);
    expect(email).toMatchObject({ status: 'PENDING', attempts: 1, lastError: 'SMTP down' });
    expect(email.sendAfter.getTime()).toBeGreaterThan(Date.now());

    // Pretend the earlier retries happened and the next one is due
    await ctx.prisma.notification.update({
      where: { id: email.id },
      data: { attempts: MAX_ATTEMPTS - 1, sendAfter: new Date(Date.now() - 1000) },
    });
    await worker.runOnce();
    [email] = await emailsTo(customer.user.email);
    expect(email).toMatchObject({ status: 'FAILED', attempts: MAX_ATTEMPTS });

    spy.mockRestore();
  });
});
