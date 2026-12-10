"use client";

import { useActionState } from "react";
import { resetPasswordAction } from "@/app/actions/auth";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";

export function ResetForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(resetPasswordAction, initialFormState);

  return (
    <form action={formAction} className="stack auth-form-plain">
      <input type="hidden" name="token" value={token} />
      <label className="field">
        <span>New password</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
        <small className="muted">At least 8 characters.</small>
      </label>
      <label className="field">
        <span>Confirm new password</span>
        <input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
      </label>
      <FormMessage state={state} />
      <SubmitButton pendingText="Saving…">Set new password</SubmitButton>
    </form>
  );
}
