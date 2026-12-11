import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { env } from '../config/env.js';

type Db = Prisma.TransactionClient | PrismaService;

export interface OutgoingEmail {
  type: string;
  to: string;
  subject: string;
  body: string;
}

/** What the order emails need to know (all values snapshotted on the order). */
export interface OrderEmailData {
  id: number;
  orderNo: string;
  customerName: string;
  fulfilment: 'DELIVERY' | 'PICKUP';
  totalPaisa: number;
  deliveryFeePaisa: number;
  scheduledFor: Date | null;
  cancelledReason?: string | null;
  branch: { name: string; phone?: string | null };
  addressSnapshot?: unknown;
  items: { qty: number; nameSnapshot: string; variantLabel: string; lineTotalPaisa: number }[];
}

const rupees = (paisa: number) => `Rs. ${(paisa / 100).toLocaleString('en-PK')}`;

const karachiTime = (date: Date) =>
  new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);

function orderLink(id: number) {
  return `${env().PUBLIC_WEB_URL}/orders/${id}`;
}

function itemLines(order: OrderEmailData) {
  return order.items
    .map((i) => `  ${i.qty} × ${i.nameSnapshot} (${i.variantLabel}) — ${rupees(i.lineTotalPaisa)}`)
    .join('\n');
}

function address(order: OrderEmailData): string {
  const a = order.addressSnapshot as { line1?: string; area?: string; city?: string } | null | undefined;
  return a?.line1 ? `${a.line1}, ${a.area}, ${a.city}` : '';
}

/** Plain-text emails: readable in every mail app and on slow connections. */
export const emailTemplates = {
  orderPlaced(order: OrderEmailData): Omit<OutgoingEmail, 'to'> {
    const when = order.scheduledFor ? `Scheduled for ${karachiTime(order.scheduledFor)}` : 'As soon as possible';
    const where =
      order.fulfilment === 'DELIVERY'
        ? `Delivery to: ${address(order)}`
        : `Pickup from: ${order.branch.name}`;
    return {
      type: 'ORDER_PLACED',
      subject: `Order ${order.orderNo} received — Sheikh's Bakers`,
      body: [
        `Hi ${order.customerName},`,
        '',
        `Thank you! ${order.branch.name} has received your order ${order.orderNo}.`,
        '',
        itemLines(order),
        order.deliveryFeePaisa ? `  Delivery — ${rupees(order.deliveryFeePaisa)}` : null,
        `  Total — ${rupees(order.totalPaisa)} (cash ${order.fulfilment === 'DELIVERY' ? 'on delivery' : 'at pickup'})`,
        '',
        where,
        when,
        '',
        `Track your order: ${orderLink(order.id)}`,
        order.branch.phone ? `Questions? Call ${order.branch.name}: ${order.branch.phone}` : null,
        '',
        "Sheikh's Bakers",
      ]
        .filter((line) => line !== null)
        .join('\n'),
    };
  },

  orderCompleted(order: OrderEmailData): Omit<OutgoingEmail, 'to'> {
    const delivered = order.fulfilment === 'DELIVERY';
    return {
      type: delivered ? 'ORDER_DELIVERED' : 'ORDER_COLLECTED',
      subject: `Order ${order.orderNo} ${delivered ? 'delivered' : 'collected'} — thank you!`,
      body: [
        `Hi ${order.customerName},`,
        '',
        `Your order ${order.orderNo} has been ${delivered ? 'delivered' : 'collected'}. We hope you enjoy it!`,
        '',
        `Want the same again? Reorder in one tap: ${orderLink(order.id)}`,
        '',
        "Sheikh's Bakers",
      ].join('\n'),
    };
  },

  orderCancelled(order: OrderEmailData): Omit<OutgoingEmail, 'to'> {
    return {
      type: 'ORDER_CANCELLED',
      subject: `Order ${order.orderNo} cancelled — Sheikh's Bakers`,
      body: [
        `Hi ${order.customerName},`,
        '',
        `Your order ${order.orderNo} from ${order.branch.name} has been cancelled.`,
        order.cancelledReason ? `Reason: ${order.cancelledReason}` : null,
        '',
        'You have not been charged: orders are paid in cash on delivery or at pickup.',
        order.branch.phone ? `If this is unexpected, please call ${order.branch.name}: ${order.branch.phone}` : null,
        '',
        `Order details: ${orderLink(order.id)}`,
        '',
        "Sheikh's Bakers",
      ]
        .filter((line) => line !== null)
        .join('\n'),
    };
  },
};

/** CU-04: password reset link (valid for a limited time, single use). */
export function passwordResetEmail(name: string, link: string, minutes: number): Omit<OutgoingEmail, 'to'> {
  return {
    type: 'PASSWORD_RESET',
    subject: "Reset your Sheikh's Bakers password",
    body: [
      `Hi ${name},`,
      '',
      'We received a request to reset your password. Use this link to choose a new one:',
      '',
      link,
      '',
      `The link works once and expires in ${minutes} minutes.`,
      "If you didn't ask for this, you can ignore this email: your password stays the same.",
      '',
      "Sheikh's Bakers",
    ].join('\n'),
  };
}

/** AD-03: a new staff account; the person sets their own password. */
export function staffInviteEmail(name: string, role: string, branch: string | null, link: string, hours: number): Omit<OutgoingEmail, 'to'> {
  return {
    type: 'STAFF_INVITE',
    subject: "Your Sheikh's Bakers staff account",
    body: [
      `Hi ${name},`,
      '',
      `An account has been created for you as ${role}${branch ? ` at ${branch}` : ''}.`,
      'Use this link to choose your password and sign in:',
      '',
      link,
      '',
      `The link works once and expires in ${hours} hours. If it expires, ask the owner to send a new one.`,
      '',
      "Sheikh's Bakers",
    ].join('\n'),
  };
}

/**
 * Outbox (SRS §17). Call `enqueue` with the transaction client so the email
 * is stored only if the change it announces is committed.
 */
@Injectable()
export class NotificationsService {
  enqueue(db: Db, email: OutgoingEmail) {
    return db.notification.create({ data: email });
  }

  /** Same as `enqueue`, for several emails in one statement. */
  enqueueMany(db: Db, emails: OutgoingEmail[]) {
    return emails.length === 0 ? Promise.resolve({ count: 0 }) : db.notification.createMany({ data: emails });
  }
}
