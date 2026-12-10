import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../common/auth-user.js';

export interface AuditEntry {
  actor?: Pick<AuthUser, 'sub' | 'role'> | null;
  /** CREATE, UPDATE, DEACTIVATE, STATUS_CHANGE, CANCEL, LOGIN, LOGIN_FAILED … */
  action: string;
  entity: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

type Db = Prisma.TransactionClient | PrismaService;

/** Removes secrets before anything is written to the audit log. */
function scrub(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(
    JSON.stringify(value, (key, v) => (key === 'password' ? undefined : v)),
  );
}

/**
 * Append-only audit log (SY-03, ADR-7). Pass the transaction client so the
 * record is written in the same transaction as the change it describes.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  log(entry: AuditEntry, db: Db = this.prisma) {
    return db.auditLog.create({
      data: {
        actorId: entry.actor?.sub ?? null,
        actorRole: entry.actor?.role ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId:
          entry.entityId === undefined || entry.entityId === null
            ? null
            : String(entry.entityId),
        before: scrub(entry.before),
        after: scrub(entry.after),
        ip: entry.ip ?? null,
      },
    });
  }

  list(filter: {
    entity?: string;
    actorId?: number;
    limit: number;
    beforeId?: number;
  }) {
    return this.prisma.auditLog.findMany({
      where: {
        entity: filter.entity,
        actorId: filter.actorId,
        id: filter.beforeId ? { lt: filter.beforeId } : undefined,
      },
      orderBy: { id: 'desc' },
      take: filter.limit,
    });
  }
}
