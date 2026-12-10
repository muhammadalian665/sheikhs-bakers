"use client";

import Link from "next/link";
import { useActionState } from "react";
import { forgotPasswordAction } from "@/app/actions/auth";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";

export function ForgotForm() {
  const [state, formAction] = useActionState(forgotPasswordAction, initialFormState);

  if (state.success) {
    return (
      <div className="stack">
        <p className="notice success" role="status">
          {state.success} It may take a minute to arrive; please check your spam folder too.
        </p>
        <Link href="/login" className="text-link">
          Back to log in
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="stack auth-form-plain">
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required maxLength={120} defaultValue={state.values?.email} />
      </label>
      <FormMessage state={state} />
      <SubmitButton pendingText="Sending…">Email me a reset link</SubmitButton>
      <Link href="/login" className="text-link small">
        Back to log in
      </Link>
    </form>
  );
}
