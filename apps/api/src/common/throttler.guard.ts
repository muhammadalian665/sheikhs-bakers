import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

interface TrackedRequest {
  ip?: string;
  path?: string;
  url?: string;
  body?: { email?: unknown };
}

/**
 * Who a rate limit applies to (SRS §16.3, SY-04):
 * - Login: per IP + account, so one attacker can't lock out everyone on a
 *   shared mobile-carrier IP, and one account can't be brute-forced.
 * - Everything else: per client IP. The web server forwards the visitor's
 *   IP (X-Forwarded-For) and `trust proxy` makes Express use it as req.ip.
 */
export function rateLimitKey(req: TrackedRequest): string {
  const ip = req.ip ?? 'unknown';
  const path = req.path ?? req.url ?? '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (path.endsWith('/auth/login') && email) return `${ip}|${email}`;
  return ip;
}

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    return Promise.resolve(rateLimitKey(req as TrackedRequest));
  }
}
