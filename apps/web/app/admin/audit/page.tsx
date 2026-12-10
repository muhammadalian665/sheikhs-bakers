import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { authedApi, requireSession } from "@/lib/session";
import type { AuditEntry } from "@/lib/types";

export const metadata: Metadata = { title: "Audit log" };

const ENTITIES = ["Order", "Product", "ProductVariant", "BranchProduct", "Category", "Branch", "DeliveryZone", "User"];

type SearchParams = Promise<{ entity?: string; before?: string }>;

export default function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <PageHeading eyebrow="AD-07" title="Audit log.">
        <p className="muted small">Every change and login, newest first. Entries can&apos;t be edited or deleted.</p>
      </PageHeading>
      <Suspense fallback={<LoadingBlock label="Loading audit log…" />}>
        <AuditLog searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

function summarize(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = JSON.stringify(value);
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

async function AuditLog({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/admin/audit", ["ADMIN"]);
  const { entity, before } = await searchParams;
  const filter = entity && ENTITIES.includes(entity) ? entity : undefined;
  const beforeId = Number(before) || undefined;

  const params = new URLSearchParams({ limit: "50" });
  if (filter) params.set("entity", filter);
  if (beforeId) params.set("beforeId", String(beforeId));

  const result = await attempt(() => authedApi<AuditEntry[]>(session, `/admin/audit-logs?${params}`, {}, "/admin/audit"));
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const entries = result.data;

  return (
    <>
      <nav className="category-list" aria-label="Filter">
        <Link href="/admin/audit" className={`category-tag${!filter ? " active" : ""}`}>
          All
        </Link>
        {ENTITIES.map((e) => (
          <Link key={e} href={`/admin/audit?entity=${e}`} className={`category-tag${filter === e ? " active" : ""}`}>
            {e}
          </Link>
        ))}
      </nav>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Who</th>
              <th scope="col">What</th>
              <th scope="col">Before → after</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="nowrap">{formatDateTime(e.at)}</td>
                <td>
                  {e.actorId ? `User #${e.actorId}` : "—"}
                  <span className="muted small block">{e.actorRole ?? ""}</span>
                </td>
                <td>
                  <strong>{e.action}</strong> {e.entity}
                  {e.entityId ? ` #${e.entityId}` : ""}
                </td>
                <td className="mono small">
                  {summarize(e.before)}
                  {e.before !== null && e.before !== undefined && e.after ? " → " : ""}
                  {summarize(e.after)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {entries.length === 50 && (
        <Link
          href={`/admin/audit?${new URLSearchParams({ ...(filter ? { entity: filter } : {}), before: String(entries[entries.length - 1].id) })}`}
          className="button secondary"
        >
          Older entries
        </Link>
      )}
    </>
  );
}
