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

  return {
    NODE_ENV: source.NODE_ENV ?? 'development',
    PORT: positiveInt(source.PORT, 4000, 'PORT'),
    DATABASE_URL: source.DATABASE_URL!,
    JWT_SECRET: jwtSecret,
    JWT_TTL_SECONDS: positiveInt(source.JWT_TTL_SECONDS, 28800, 'JWT_TTL_SECONDS'),
    WEB_ORIGINS: (source.WEB_ORIGIN ?? 'http://localhost:3000')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}

let cached: AppEnv | undefined;

export function env(): AppEnv {
  cached ??= loadEnv();
  return cached;
}
