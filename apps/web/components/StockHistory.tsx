import Link from "next/link";
import { formatDateTime, formatQty, STOCK_REASON_LABEL } from "@/lib/format";
import type { StockMove } from "@/lib/types";

/** SRS §11 stock_movements: every change with who, why and the balance after. */
export function StockHistory({ moves }: { moves: StockMove[] }) {
  if (moves.length === 0) return <p className="empty">No stock changes recorded yet.</p>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Item</th>
            <th scope="col">What happened</th>
            <th scope="col" className="num">
              Change
            </th>
            <th scope="col" className="num">
              Left after
            </th>
            <th scope="col">By</th>
          </tr>
        </thead>
        <tbody>
          {moves.map((m) => (
            <tr key={m.id}>
              <td className="nowrap">{formatDateTime(m.at)}</td>
              <td>
                {m.item}
                <span className="muted small block">{m.itemType === "PRODUCT" ? "Ready item" : "Ingredient"}</span>
              </td>
              <td>
                {STOCK_REASON_LABEL[m.reason]}
                {m.refOrderId && (
                  <>
                    {" "}
                    <Link href={`/orders/${m.refOrderId}`} className="text-link small">
                      order
                    </Link>
                  </>
                )}
                {m.note && <span className={`small block${m.note.startsWith("Short by") ? " short-note" : " muted"}`}>{m.note}</span>}
              </td>
              <td className={`num nowrap ${m.delta < 0 ? "delta-out" : "delta-in"}`}>
                {m.delta > 0 ? "+" : ""}
                {formatQty(m.delta, m.unit)}
              </td>
              <td className="num nowrap">{formatQty(m.balanceAfter, m.unit)}</td>
              <td className="small">{m.by ?? "System"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
