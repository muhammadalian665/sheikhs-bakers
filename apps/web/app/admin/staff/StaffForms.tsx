"use client";

import { useActionState, useState } from "react";
import { createStaffAction, sendStaffResetAction, updateStaffAction } from "@/app/actions/admin";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import { roleLabel } from "@/lib/format";
import type { Role, StaffMember } from "@/lib/types";

type BranchOption = { id: number; name: string };

const ROLES: { value: Role; label: string }[] = (["BRANCH_STAFF", "BRANCH_MANAGER", "ADMIN"] as const).map(
  (value) => ({ value, label: roleLabel(value) }),
);

/** Add a staff member. Branch is required for staff and managers. */
export function InviteStaffForm({ branches }: { branches: BranchOption[] }) {
  const [state, formAction] = useActionState(createStaffAction, initialFormState);
  const [role, setRole] = useState<Role>((state.values?.role as Role) || "BRANCH_STAFF");
  const v = state.values ?? {};

  return (
    <form action={formAction} className="stack">
      <div className="row">
        <label className="field grow">
          <span>Full name</span>
          <input name="name" required minLength={2} maxLength={80} defaultValue={v.name} />
        </label>
        <label className="field grow">
          <span>Email</span>
          <input name="email" type="email" required maxLength={120} defaultValue={v.email} />
        </label>
      </div>
      <div className="row">
        <label className="field grow">
          <span>Mobile (optional)</span>
          <input name="phone" type="tel" placeholder="03XX XXXXXXX" defaultValue={v.phone} />
        </label>
        <label className="field grow">
          <span>Role</span>
          <select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        {role !== "ADMIN" && (
          <label className="field grow">
            <span>Branch</span>
            <select name="branchId" required defaultValue={v.branchId ?? ""}>
              <option value="" disabled>
                Choose a branch
              </option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Sending invitation…">Add and send invitation</SubmitButton>
    </form>
  );
}

/** Role and branch for one person, saved together. */
export function StaffRoleForm({ member, branches }: { member: StaffMember; branches: BranchOption[] }) {
  const [state, formAction] = useActionState(updateStaffAction, initialFormState);
  const [role, setRole] = useState<Role>(member.role);

  return (
    <form action={formAction} className="row compact">
      <input type="hidden" name="userId" value={member.id} />
      <label className="visually-hidden" htmlFor={`role-${member.id}`}>
        Role of {member.name}
      </label>
      <select id={`role-${member.id}`} name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
        {ROLES.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
      {role !== "ADMIN" && (
        <>
          <label className="visually-hidden" htmlFor={`branch-${member.id}`}>
            Branch of {member.name}
          </label>
          <select id={`branch-${member.id}`} name="branchId" defaultValue={member.branch?.id ?? ""} required>
            <option value="" disabled>
              Branch
            </option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </>
      )}
      <SubmitButton className="button small secondary" pendingText="…">
        Save
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function StaffStatusButton({ member, isSelf }: { member: StaffMember; isSelf: boolean }) {
  const [state, formAction] = useActionState(updateStaffAction, initialFormState);
  if (isSelf) return <span className="muted small">This is you</span>;
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (member.isActive && !window.confirm(`Deactivate ${member.name}? They will be signed out straight away.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="userId" value={member.id} />
      <input type="hidden" name="isActive" value={String(!member.isActive)} />
      <SubmitButton className={`button small ${member.isActive ? "danger" : ""}`} pendingText="…">
        {member.isActive ? "Deactivate" : "Reactivate"}
      </SubmitButton>
      {state.error && <FormMessage state={state} />}
    </form>
  );
}

export function StaffResetButton({ member }: { member: StaffMember }) {
  const [state, formAction] = useActionState(sendStaffResetAction, initialFormState);
  if (!member.isActive) return null;
  return (
    <form action={formAction} className="stack start">
      <input type="hidden" name="userId" value={member.id} />
      <SubmitButton className="link-button" pendingText="Sending…">
        Send password reset
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
