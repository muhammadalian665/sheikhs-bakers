import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * MailProvider (SRS §8): SMTP covers Mailpit locally and Brevo/Resend/SES
 * SMTP relays in production. Without SMTP_HOST, emails go to the log.
 */
@Injectable()
export class MailProvider {
  private readonly logger = new Logger(MailProvider.name);
  private readonly transporter?: Transporter;

  constructor() {
    const config = env();
    if (config.SMTP_HOST) {
      this.transporter = nodemailer.createTransport({
        host: config.SMTP_HOST,
        port: config.SMTP_PORT,
        secure: config.SMTP_PORT === 465,
        auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
      });
    }
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transporter) {
      this.logger.log(`[email to ${message.to}] ${message.subject}`);
      return;
    }
    await this.transporter.sendMail({
      from: env().MAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  }
}
