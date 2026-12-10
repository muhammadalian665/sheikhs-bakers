import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { MailProvider } from './mail.provider.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationsWorker } from './notifications.worker.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [MailProvider, NotificationsService, NotificationsWorker],
  exports: [NotificationsService, NotificationsWorker, MailProvider],
})
export class NotificationsModule {}
