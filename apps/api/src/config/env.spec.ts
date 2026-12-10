import { loadEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://localhost/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('loadEnv', () => {
  it('refuses to start without a JWT secret', () => {
    expect(() => loadEnv({ DATABASE_URL: base.DATABASE_URL })).toThrow(/JWT_SECRET/);
  });

  it('refuses a short JWT secret', () => {
    expect(() => loadEnv({ ...base, JWT_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('refuses to start without a database URL', () => {
    expect(() => loadEnv({ JWT_SECRET: base.JWT_SECRET })).toThrow(/DATABASE_URL/);
  });

  it('applies defaults and splits the CORS allow-list', () => {
    const config = loadEnv({ ...base, WEB_ORIGIN: 'https://a.pk, https://b.pk' });
    expect(config.PORT).toBe(4000);
    expect(config.JWT_TTL_SECONDS).toBe(28800);
    expect(config.WEB_ORIGINS).toEqual(['https://a.pk', 'https://b.pk']);
  });
});
