/**
 * E2E tests run against a separate database. TEST_DATABASE_URL wins;
 * otherwise DATABASE_URL from .env is reused with the database name
 * "sheikhs_bakers_test". Refuses to run against anything not ending in _test.
 *
 * One-time setup:
 *   docker exec sheikhs-bakers-db psql -U <user> -d <db> -c "CREATE DATABASE sheikhs_bakers_test;"
 *   DATABASE_URL=<test url> pnpm exec prisma migrate deploy
 */
import 'dotenv/config';

const source = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
if (!source) throw new Error('Set TEST_DATABASE_URL (or DATABASE_URL) for e2e tests');

const url = new URL(source);
if (!process.env.TEST_DATABASE_URL) url.pathname = '/sheikhs_bakers_test';
if (!url.pathname.endsWith('_test')) {
  throw new Error(`Refusing to run e2e tests against "${url.pathname}": name must end with _test`);
}

process.env.DATABASE_URL = url.toString();
process.env.NODE_ENV = 'test';
// Never send real email from tests: the mail provider writes to the log instead.
process.env.SMTP_HOST = '';
process.env.PUBLIC_WEB_URL = 'https://shop.example';
process.env.JWT_SECRET ??= 'e2e-only-secret-that-is-at-least-32-characters';
