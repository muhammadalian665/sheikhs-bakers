import request from 'supertest';
import { API, createApp, createBranch, run, userWithToken, type Ctx } from './helpers.js';
import { UserRole } from '../src/generated/prisma/enums.js';

describe('Staff accounts (AD-03, BR-06)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;
  let admin: Awaited<ReturnType<typeof userWithToken>>;

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
    admin = await userWithToken(ctx, UserRole.ADMIN);
  });
  afterAll(() => ctx.app.close());

  let n = 0;
  const newEmail = () => `new.staff.${run}.${++n}@e2e.test`;

  async function linkFor(email: string, type: string) {
    const mail = await ctx.prisma.notification.findFirstOrThrow({ where: { to: email, type }, orderBy: { id: 'desc' } });
    return /reset-password\?token=([A-Za-z0-9_-]{43})/.exec(mail.body)![1];
  }

  it('invites a new staff member who then sets their own password', async () => {
    const branch = await createBranch(ctx, 'Hiring');
    const email = newEmail();
    const created = await request(server).post(`${API}/admin/users`).auth(admin.token, { type: 'bearer' })
      .send({ name: 'Sana Baker', email, role: 'BRANCH_STAFF', branchId: branch.id }).expect(201);
    expect(created.body).toMatchObject({ role: 'BRANCH_STAFF', isActive: true, branch: { id: branch.id } });
    expect(created.body).not.toHaveProperty('password');

    const token = await linkFor(email, 'STAFF_INVITE');
    await request(server).post(`${API}/auth/reset-password`).send({ token, password: 'my-own-password' }).expect(200);

    const login = await request(server).post(`${API}/auth/login`).send({ email, password: 'my-own-password' }).expect(200);
    expect(login.body.user).toMatchObject({ role: 'BRANCH_STAFF', branchId: branch.id });
  });

  it('requires a branch for staff and managers, rejects duplicate emails', async () => {
    await request(server).post(`${API}/admin/users`).auth(admin.token, { type: 'bearer' })
      .send({ name: 'No Branch', email: newEmail(), role: 'BRANCH_MANAGER' }).expect(400);
    await request(server).post(`${API}/admin/users`).auth(admin.token, { type: 'bearer' })
      .send({ name: 'Dup', email: admin.user.email, role: 'ADMIN' }).expect(409);
    // The developer role can't be handed out from the admin panel
    await request(server).post(`${API}/admin/users`).auth(admin.token, { type: 'bearer' })
      .send({ name: 'Dev', email: newEmail(), role: 'SUPER_DEV' }).expect(400);
  });

  it('keeps staff management to admins', async () => {
    const branch = await createBranch(ctx, 'Private');
    const manager = await userWithToken(ctx, UserRole.BRANCH_MANAGER, branch.id);
    const customer = await userWithToken(ctx);
    await request(server).get(`${API}/admin/users`).auth(manager.token, { type: 'bearer' }).expect(403);
    await request(server).get(`${API}/admin/users`).auth(customer.token, { type: 'bearer' }).expect(403);
  });

  it('deactivating ends the person\'s access immediately; reactivating restores it', async () => {
    const branch = await createBranch(ctx, 'Leaving');
    const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
    await request(server).get(`${API}/staff/orders`).auth(staff.token, { type: 'bearer' }).expect(200);

    await request(server).patch(`${API}/admin/users/${staff.user.id}`).auth(admin.token, { type: 'bearer' })
      .send({ isActive: false }).expect(200);
    await request(server).get(`${API}/staff/orders`).auth(staff.token, { type: 'bearer' }).expect(401);

    await request(server).patch(`${API}/admin/users/${staff.user.id}`).auth(admin.token, { type: 'bearer' })
      .send({ isActive: true }).expect(200);
    await request(server).get(`${API}/staff/orders`).auth(staff.token, { type: 'bearer' }).expect(200);

    const audit = await ctx.prisma.auditLog.findMany({ where: { entity: 'User', entityId: String(staff.user.id) } });
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(['DEACTIVATE', 'REACTIVATE']));
  });

  it('promotes staff to manager and moves them to another branch', async () => {
    const from = await createBranch(ctx, 'From');
    const to = await createBranch(ctx, 'To');
    const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, from.id);
    await request(server).get(`${API}/staff/reports/summary`).auth(staff.token, { type: 'bearer' }).expect(403);

    await request(server).patch(`${API}/admin/users/${staff.user.id}`).auth(admin.token, { type: 'bearer' })
      .send({ role: 'BRANCH_MANAGER', branchId: to.id }).expect(200);

    // The same session picks up the new role and branch straight away
    const report = await request(server).get(`${API}/staff/reports/summary`).auth(staff.token, { type: 'bearer' }).expect(200);
    expect(report.body.salesByBranch[0].branchId).toBe(to.id);
  });

  it('stops admins locking themselves out', async () => {
    await request(server).patch(`${API}/admin/users/${admin.user.id}`).auth(admin.token, { type: 'bearer' })
      .send({ isActive: false }).expect(400);
    await request(server).patch(`${API}/admin/users/${admin.user.id}`).auth(admin.token, { type: 'bearer' })
      .send({ role: 'BRANCH_STAFF' }).expect(400);
  });

  it('emails a staff member a password reset link', async () => {
    const branch = await createBranch(ctx, 'Forgetful');
    const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
    const res = await request(server).post(`${API}/admin/users/${staff.user.id}/reset-password`)
      .auth(admin.token, { type: 'bearer' }).expect(200);
    expect(res.body.message).toContain(staff.user.email);
    expect(await linkFor(staff.user.email, 'PASSWORD_RESET')).toHaveLength(43);
  });
});
