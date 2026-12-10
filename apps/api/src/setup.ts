import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { env } from './config/env.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { requestId } from './common/request-id.middleware.js';

/**
 * Applies security and HTTP conventions (SRS §13.1, §16, SY-04).
 * Shared by main.ts and the e2e tests so both run the same app.
 */
export function configureApp(app: INestApplication) {
  const config = env();

  app.setGlobalPrefix('api/v1');

  const http = app.getHttpAdapter().getInstance();
  // Behind Caddy / Cloudflare in production: trust the first proxy for req.ip
  http.set?.('trust proxy', 1);

  app.use(requestId);
  app.use(helmet());

  app.enableCors({
    origin: config.WEB_ORIGINS,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  app.enableShutdownHooks();
  return app;
}
