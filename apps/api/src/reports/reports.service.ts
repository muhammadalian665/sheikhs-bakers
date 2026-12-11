import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { karachiDayRange } from '../orders/order-rules.js';
import { OrderStatus } from '../generated/prisma/enums.js';
import { rupees, toCsv } from './csv.js';
import type { ExportQueryDto } from './dto/export-query.dto.js';

/** A year at most, so one export can't scan the whole history at once. */
const MAX_DAYS = 366;

const karachi = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "2026-12-11 14:05" in Asia/Karachi. */
function karachiDateTime(date: Date): string {
  const p = Object.fromEntries(karachi.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export interface ExportFile {
  filename: string;
  csv: string;
}

/** AD-06: report exports with date range and branch filters. */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private range(query: Omit<ExportQueryDto, 'type'>) {
    if (query.from > query.to) throw new BadRequestException('The start date must be on or before the end date.');
    const start = karachiDayRange(query.from).start;
    const end = karachiDayRange(query.to).end;
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);
    if (days > MAX_DAYS) throw new BadRequestException(`Export at most ${MAX_DAYS} days at a time.`);
    return { start, end };
  }

  private filename(type: string, query: ExportQueryDto, branchName?: string) {
    const branch = branchName ? `-${branchName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : '';
    return `sheikhs-bakers-${type}${branch}-${query.from}-to-${query.to}.csv`;
  }

  async export(query: ExportQueryDto): Promise<ExportFile> {
    const branch = query.branchId
      ? await this.prisma.branch.findUnique({ where: { id: query.branchId }, select: { name: true } })
      : null;
    if (query.branchId && !branch) throw new BadRequestException('Branch not found');

    const csv =
      query.type === 'orders'
        ? await this.orders(query)
        : query.type === 'sales'
          ? await this.sales(query)
          : await this.items(query);
    return { filename: this.filename(query.type, query, branch?.name), csv };
  }

  /** One row per order, cancelled ones included with their reason. */
  private async orders(query: ExportQueryDto) {
    const { start, end } = this.range(query);
    const orders = await this.prisma.order.findMany({
      where: { createdAt: { gte: start, lt: end }, branchId: query.branchId },
      orderBy: { createdAt: 'asc' },
      include: {
        branch: { select: { name: true } },
        items: { select: { qty: true } },
      },
    });

    return toCsv(
      ['Order', 'Placed (Karachi)', 'Branch', 'Source', 'Fulfilment', 'Status', 'Customer', 'Phone', 'Items',
        'Subtotal (Rs)', 'Delivery (Rs)', 'Total (Rs)', 'Payment', 'Scheduled for (Karachi)', 'Cancel reason'],
      orders.map((o) => [
        o.orderNo,
        karachiDateTime(o.createdAt),
        o.branch.name,
        o.source,
        o.fulfilment,
        o.status,
        o.customerName,
        o.customerPhone,
        o.items.reduce((n, i) => n + i.qty, 0),
        rupees(o.subtotalPaisa),
        rupees(o.deliveryFeePaisa),
        rupees(o.totalPaisa),
        `${o.paymentMethod} ${o.paymentStatus}`,
        o.scheduledFor ? karachiDateTime(o.scheduledFor) : '',
        o.cancelledReason,
      ]),
    );
  }

  /** Sales per Karachi calendar day per branch (cancelled orders excluded). */
  async salesRows(query: Omit<ExportQueryDto, 'type'>) {
    const { start, end } = this.range(query);
    const branchFilter = query.branchId ?? null;
    const rows = await this.prisma.$queryRaw<
      { day: string; branch: string; orders: bigint; cancelled: bigint; sales: bigint | null }[]
    >`
      SELECT to_char(("o"."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Karachi', 'YYYY-MM-DD') AS "day",
             "b"."name" AS "branch",
             COUNT(*) FILTER (WHERE "o"."status" <> 'CANCELLED') AS "orders",
             COUNT(*) FILTER (WHERE "o"."status" = 'CANCELLED') AS "cancelled",
             SUM("o"."totalPaisa") FILTER (WHERE "o"."status" <> 'CANCELLED') AS "sales"
      FROM "Order" "o" JOIN "Branch" "b" ON "b"."id" = "o"."branchId"
      WHERE "o"."createdAt" >= ${start} AND "o"."createdAt" < ${end}
        AND (${branchFilter}::int IS NULL OR "o"."branchId" = ${branchFilter}::int)
      GROUP BY 1, 2
      ORDER BY 1, 2`;
    return rows.map((r) => ({
      day: r.day,
      branch: r.branch,
      orders: Number(r.orders),
      cancelled: Number(r.cancelled),
      salesPaisa: Number(r.sales ?? 0),
    }));
  }

  private async sales(query: ExportQueryDto) {
    const rows = await this.salesRows(query);
    return toCsv(
      ['Date', 'Branch', 'Orders', 'Sales (Rs)', 'Cancelled orders'],
      rows.map((r) => [r.day, r.branch, r.orders, rupees(r.salesPaisa), r.cancelled]),
    );
  }

  /** Units and sales per product size, best sellers first. */
  async itemRows(query: Omit<ExportQueryDto, 'type'>) {
    const { start, end } = this.range(query);
    const rows = await this.prisma.orderItem.groupBy({
      by: ['nameSnapshot', 'variantLabel'],
      where: {
        order: {
          createdAt: { gte: start, lt: end },
          branchId: query.branchId,
          status: { not: OrderStatus.CANCELLED },
        },
      },
      _sum: { qty: true, lineTotalPaisa: true },
      orderBy: { _sum: { qty: 'desc' } },
    });
    return rows.map((r) => ({
      product: r.nameSnapshot,
      size: r.variantLabel,
      qty: r._sum.qty ?? 0,
      salesPaisa: r._sum.lineTotalPaisa ?? 0,
    }));
  }

  private async items(query: ExportQueryDto) {
    const rows = await this.itemRows(query);
    return toCsv(
      ['Product', 'Size', 'Units sold', 'Sales (Rs)'],
      rows.map((r) => [r.product, r.size, r.qty, rupees(r.salesPaisa)]),
    );
  }

  /** The same figures as the CSVs, as data for the printable (PDF) report. */
  async rangeReport(query: Omit<ExportQueryDto, 'type'>) {
    const [days, items, branch] = await Promise.all([
      this.salesRows(query),
      this.itemRows(query),
      query.branchId
        ? this.prisma.branch.findUnique({ where: { id: query.branchId }, select: { name: true } })
        : Promise.resolve(null),
    ]);
    return {
      from: query.from,
      to: query.to,
      branch: branch?.name ?? null,
      totals: {
        orders: days.reduce((n, d) => n + d.orders, 0),
        cancelled: days.reduce((n, d) => n + d.cancelled, 0),
        salesPaisa: days.reduce((n, d) => n + d.salesPaisa, 0),
      },
      days,
      items,
    };
  }
}
