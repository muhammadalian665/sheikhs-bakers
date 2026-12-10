import { STATUS_LABEL } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

/** Order status with colour and a text label (SRS §18.3). */
export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`status status-${status.toLowerCase()}`}>{STATUS_LABEL[status]}</span>;
}
