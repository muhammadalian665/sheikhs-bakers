import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { MailProvider } from './mail.provider.js';

export const MAX_ATTEMPTS = 5;
const BATCH = 20;
/** While one worker sends a claimed email, others leave it alone this long. */
const LEASE_MINUTES = 5;

interface Claimed {
  id: number;
  to: string;
  subject: string;
  body: string;
  attempts: number;
}

/**
 * Sends emails from the outbox (SRS §17): every 10 seconds, retries with
 * growing delays (2, 4, 8, 16 minutes), gives up after 5 attempts.
 * Safe with several API instances: rows are claimed with SKIP LOCKED.
 */
@Injectable()
export class NotificationsWorker {
  private readonly logger = new Logger(NotificationsWorker.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailProvider,
  ) {}

  @Interval(10_000)
  async tick() {
    // Tests call runOnce() themselves.
    if (process.env.NODE_ENV === 'test' || this.running) return;
    this.running = true;
    try {
      await this.runOnce();
    } catch (error) {
      this.logger.error('Email worker failed', error instanceof Error ? error.stack : String(error));
    } finally {
      this.running = false;
    }
  }

  /** Sends one batch of due emails. Returns how many were sent. */
  async runOnce(): Promise<number> {
    const claimed = await this.prisma.$queryRaw<Claimed[]>`
      UPDATE "Notification"
      SET "attempts" = "attempts" + 1,
          "sendAfter" = NOW() + make_interval(mins => ${LEASE_MINUTES})
      WHERE "id" IN (
        SELECT "id" FROM "Notification"
        WHERE "status" = 'PENDING' AND "sendAfter" <= NOW()
        ORDER BY "id"
        LIMIT ${BATCH}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING "id", "to", "subject", "body", "attempts"`;

    let sent = 0;
    for (const email of claimed) {
      try {
        await this.mail.send({ to: email.to, subject: email.subject, text: email.body });
        await this.prisma.notification.update({
          where: { id: email.id },
          data: { status: 'SENT', sentAt: new Date(), lastError: null },
        });
        sent++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const giveUp = email.attempts >= MAX_ATTEMPTS;
        await this.prisma.notification.update({
          where: { id: email.id },
          data: {
            status: giveUp ? 'FAILED' : 'PENDING',
            lastError: message.slice(0, 500),
            sendAfter: new Date(Date.now() + 2 ** email.attempts * 60_000),
          },
        });
        this.logger.warn(`Email ${email.id} failed (attempt ${email.attempts}): ${message}`);
      }
    }
    return sent;
  }
}
