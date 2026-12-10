import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { env } from './config/env.js';
import { configureApp } from './setup.js';

// Fail fast on missing or weak configuration before anything else starts.
const config = env();

const { AppModule, ObserveInstrument } = await import('./app.module.js');

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  configureApp(app);

  await app.listen(config.PORT);
}

await bootstrap();
