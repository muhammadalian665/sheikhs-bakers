/**
 * 12-factor configuration validated at startup (SRS §20).
 * The API refuses to start with missing or weak secrets.
 */
export interface AppEnv {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL: string;
  JWT_SECRET: string;
  JWT_TTL_SECONDS: number;
  WEB_ORIGINS: string[];
  /** Public address of the website, used for links in emails. */
  PUBLIC_WEB_URL: string;
  /** Without SMTP_HOST, emails are written to the log instead of sent. */
  SMTP_HOST?: string;
  SMTP_PORT: number;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  MAIL_FROM: string;
}

function positiveInt(
  value: string | undefined,
  fallback: number,
  name: string,
): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const errors: string[] = [];

  if (!source.DATABASE_URL) errors.push('DATABASE_URL is required');

  const jwtSecret = source.JWT_SECRET ?? '';
  if (jwtSecret.length < 32) {
    errors.push('JWT_SECRET is required and must be at least 32 characters');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment:\n - ${errors.join('\n - ')}`);
  }

  const webOrigins = (source.WEB_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    NODE_ENV: source.NODE_ENV ?? 'development',
    PORT: positiveInt(source.PORT, 4000, 'PORT'),
    DATABASE_URL: source.DATABASE_URL!,
    JWT_SECRET: jwtSecret,
    JWT_TTL_SECONDS: positiveInt(source.JWT_TTL_SECONDS, 28800, 'JWT_TTL_SECONDS'),
    WEB_ORIGINS: webOrigins,
    PUBLIC_WEB_URL: (source.PUBLIC_WEB_URL || webOrigins[0] || 'http://localhost:3000').replace(/\/+$/, ''),
    SMTP_HOST: source.SMTP_HOST || undefined,
    SMTP_PORT: positiveInt(source.SMTP_PORT, 1025, 'SMTP_PORT'),
    SMTP_USER: source.SMTP_USER || undefined,
    SMTP_PASS: source.SMTP_PASS || undefined,
    MAIL_FROM: source.MAIL_FROM || "Sheikh's Bakers <no-reply@sheikhsbakers.pk>",
  };
}

let cached: AppEnv | undefined;

export function env(): AppEnv {
  cached ??= loadEnv();
  return cached;
}
