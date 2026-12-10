"use client";

import { chooseBranchAction } from "@/app/actions/shop";
import type { Branch } from "@/lib/types";

/** CU-03: choose the branch whose stock and prices are shown. */
export function BranchPicker({
  branches,
  selectedId,
}: {
  branches: Pick<Branch, "id" | "name">[];
  selectedId: number | null;
}) {
  return (
    // Keyed so it remounts with the saved branch: React resets uncontrolled
    // fields after a form action, which would otherwise show the placeholder.
    <form key={selectedId ?? "none"} action={chooseBranchAction} className="branch-picker">
      <label htmlFor="branchId">Ordering from</label>
      <select
        id="branchId"
        name="branchId"
        defaultValue={selectedId ?? ""}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        <option value="" disabled>
          Choose a branch
        </option>
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="button small">
          Apply
        </button>
      </noscript>
    </form>
  );
}
