import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { StaffMember } from "@/lib/types";
import { roleLabel } from "@/lib/format";
import { InviteStaffForm, StaffResetButton, StaffRoleForm, StaffStatusButton } from "./StaffForms";

export const metadata: Metadata = { title: "Staff" };

export default function AdminStaffPage() {
  return (
    <section className="container featured">
      <PageHeading eyebrow="Admin" title="Staff accounts">
        <p className="muted small">
          Each person gets their own account, so the audit log shows who did what. New staff receive an
          email to choose their own password. Deactivating signs someone out straight away.
        </p>
      </PageHeading>
      <Suspense fallback={<LoadingBlock label="Loading staff…" />}>
        <Staff />
      </Suspense>
    </section>
  );
}

async function Staff() {
  const session = await requireSession("/admin/staff", ADMIN_ROLES);
  const result = await attempt(() =>
    Promise.all([authedApi<StaffMember[]>(session, "/admin/users", {}, "/admin/staff"), getBranches()]),
  );
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const [staff, branches] = result.data;
  const options = branches.map((b) => ({ id: b.id, name: b.name }));

  return (
    <div className="stack gap-lg">
      <div className="panel stack">
        <h2 className="section-title">Add a staff member</h2>
        <InviteStaffForm branches={options} />
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Role and branch</th>
              <th scope="col">Status</th>
              <th scope="col">Password</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((member) => (
              <tr key={member.id} className={member.isActive ? "" : "row-off"}>
                <td>
                  <strong>{member.name}</strong>
                  <span className="muted small block">{member.email}</span>
                  {member.phone && <span className="muted small block">{member.phone}</span>}
                </td>
                <td>
                  {member.role === "SUPER_DEV" ? (
                    <span className="muted small">Developer (managed by the developer)</span>
                  ) : (
                    <StaffRoleForm member={member} branches={options} />
                  )}
                  <span className="muted small block">
                    Now: {roleLabel(member.role)}
                    {member.branch ? ` · ${member.branch.name}` : ""}
                  </span>
                </td>
                <td>
                  {member.role === "SUPER_DEV" ? null : (
                    <StaffStatusButton member={member} isSelf={member.id === session.user.id} />
                  )}
                </td>
                <td>{member.role === "SUPER_DEV" ? null : <StaffResetButton member={member} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
