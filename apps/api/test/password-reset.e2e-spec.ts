import request from 'supertest';
import { API, createApp, PASSWORD, userWithToken, type Ctx } from './helpers.js';

describe('Password reset by email (CU-04)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
  });
  afterAll(() => ctx.app.close());

  /** Asks for a reset link and returns the token from the queued email. */
  async function requestLink(email: string) {
    await request(server).post(`${API}/auth/forgot-password`).send({ email }).expect(200);
    const email_ = await ctx.prisma.notification.findFirstOrThrow({
      where: { to: email, type: 'PASSWORD_RESET' },
      orderBy: { id: 'desc' },
    });
    const token = /reset-password\?token=([A-Za-z0-9_-]{43})/.exec(email_.body)?.[1];
    expect(token).toBeDefined();
    return token!;
  }

  it('answers the same way whether or not the account exists', async () => {
    const { user } = await userWithToken(ctx);
    const unknown = await request(server).post(`${API}/auth/forgot-password`)
      .send({ email: `nobody.${Date.now()}@example.com` }).expect(200);
    const known = await request(server).post(`${API}/auth/forgot-password`).send({ email: user.email }).expect(200);
    expect(unknown.body.message).toBe(known.body.message);
  });

  it('stores only a hash of the link secret', async () => {
    const { user } = await userWithToken(ctx);
    const token = await requestLink(user.email);
    const stored = await ctx.prisma.passwordResetToken.findFirstOrThrow({ where: { userId: user.id } });
    expect(stored.tokenHash).not.toContain(token);
    expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('changes the password, ends old sessions, and works only once', async () => {
    const { user, token: oldSession } = await userWithToken(ctx);
    const link = await requestLink(user.email);

    await request(server).get(`${API}/auth/profile`).auth(oldSession, { type: 'bearer' }).expect(200);
    // JWT timestamps are in whole seconds; make sure the reset happens in a later second
    await new Promise((r) => setTimeout(r, 1100));

    await request(server).post(`${API}/auth/reset-password`)
      .send({ token: link, password: 'brand-new-password' }).expect(200);

    await request(server).get(`${API}/auth/profile`).auth(oldSession, { type: 'bearer' }).expect(401);
    await request(server).post(`${API}/auth/login`).send({ email: user.email, password: PASSWORD }).expect(401);
    const login = await request(server).post(`${API}/auth/login`)
      .send({ email: user.email, password: 'brand-new-password' }).expect(200);
    await request(server).get(`${API}/auth/profile`).auth(login.body.accessToken, { type: 'bearer' }).expect(200);

    await request(server).post(`${API}/auth/reset-password`)
      .send({ token: link, password: 'another-password-1' }).expect(400);
  });

  it('only the newest link works', async () => {
    const { user } = await userWithToken(ctx);
    const first = await requestLink(user.email);
    const second = await requestLink(user.email);

    await request(server).post(`${API}/auth/reset-password`).send({ token: first, password: 'new-password-123' }).expect(400);
    await request(server).post(`${API}/auth/reset-password`).send({ token: second, password: 'new-password-123' }).expect(200);
  });

  it('refuses expired and malformed links', async () => {
    const { user } = await userWithToken(ctx);
    const link = await requestLink(user.email);
    await ctx.prisma.passwordResetToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const expired = await request(server).post(`${API}/auth/reset-password`)
      .send({ token: link, password: 'new-password-123' }).expect(400);
    expect(expired.body.error.message).toContain('expired');

    await request(server).post(`${API}/auth/reset-password`)
      .send({ token: 'not-a-real-token', password: 'new-password-123' }).expect(400);
  });
});
