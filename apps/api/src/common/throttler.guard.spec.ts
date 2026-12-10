import { rateLimitKey } from './throttler.guard.js';

describe('rateLimitKey', () => {
  it('limits logins per IP and account', () => {
    expect(
      rateLimitKey({ ip: '203.0.113.5', path: '/api/v1/auth/login', body: { email: ' Ali@Example.com ' } }),
    ).toBe('203.0.113.5|ali@example.com');
  });

  it('gives two customers on the same IP separate login limits', () => {
    const a = rateLimitKey({ ip: '203.0.113.5', path: '/api/v1/auth/login', body: { email: 'a@x.pk' } });
    const b = rateLimitKey({ ip: '203.0.113.5', path: '/api/v1/auth/login', body: { email: 'b@x.pk' } });
    expect(a).not.toBe(b);
  });

  it('limits every other route per client IP', () => {
    expect(rateLimitKey({ ip: '203.0.113.5', path: '/api/v1/orders', body: { email: 'a@x.pk' } })).toBe(
      '203.0.113.5',
    );
  });
});
