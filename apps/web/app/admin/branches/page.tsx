import type { Metadata } from "next";
import { Suspense } from "react";
import { toggleZoneAction } from "@/app/actions/admin";
import { SubmitButton } from "@/components/forms";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { formatPaisa } from "@/lib/format";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { AdminBranch } from "@/lib/types";
import { BranchForm, ZoneForm } from "../AdminForms";

export const metadata: Metadata = { title: "Branches" };

export default function AdminBranchesPage() {
  return (
    <section className="container featured">
      <PageHeading eyebrow="AD-02" title="Branches and delivery areas.">
        <p className="muted small">
          Customers can only choose areas listed here, and the fee and minimum order come from the
          area. Outside opening hours, customers must schedule their order.
        </p>
      </PageHeading>
      <Suspense fallback={<LoadingBlock label="Loading branches…" />}>
        <Branches />
      </Suspense>
    </section>
  );
}

async function Branches() {
  const session = await requireSession("/admin/branches", ADMIN_ROLES);
  const result = await attempt(() => authedApi<AdminBranch[]>(session, "/admin/branches", {}, "/admin/branches"));
  if (!result.ok) return <ErrorBlock message={result.error} />;

  return (
    <div className="stack gap-lg">
      {result.data.map((branch) => (
        <div key={branch.id} className="panel account-grid">
          <div className="stack">
            <h2 className="section-title">{branch.name}</h2>
            <BranchForm branch={branch} />
          </div>
          <div className="stack">
            <h3 className="section-subtitle">Delivery areas</h3>
            {branch.deliveryZones.length === 0 && <p className="muted small">No delivery areas: pickup only.</p>}
            <ul className="address-list">
              {branch.deliveryZones.map((zone) => (
                <li key={zone.id}>
                  <div>
                    <strong>{zone.name}</strong>
                    {!zone.isActive && <span className="badge sold-out inline">Off</span>}
                    <p className="muted small">
                      Fee {formatPaisa(zone.feePaisa)} · minimum {formatPaisa(zone.minOrderPaisa)} · ~
                      {zone.estMinutes} min
                    </p>
                  </div>
                  <form action={toggleZoneAction}>
                    <input type="hidden" name="branchId" value={branch.id} />
                    <input type="hidden" name="zoneId" value={zone.id} />
                    <input type="hidden" name="activate" value={String(!zone.isActive)} />
                    <SubmitButton className="link-button" pendingText="…">
                      {zone.isActive ? "Turn off" : "Turn on"}
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
            <ZoneForm branchId={branch.id} />
          </div>
        </div>
      ))}
    </div>
  );
}
