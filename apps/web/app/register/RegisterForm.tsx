"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/app/actions/auth";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";

/** CU-04: name, phone, email and password. */
export function RegisterForm({ next }: { next: string }) {
  const [state, formAction] = useActionState(registerAction, initialFormState);

  return (
    <form action={formAction} className="stack auth-form-plain">
      <input type="hidden" name="next" value={next} />

      <label className="field">
        <span>Full name</span>
        <input name="name" autoComplete="name" required minLength={2} maxLength={80} defaultValue={state.values?.name} />
      </label>

      <label className="field">
        <span>Mobile number</span>
        <input
          name="phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="03XX XXXXXXX"
          required
          pattern="(\+92|0)3[0-9 \-]{9,12}"
          title="A Pakistani mobile number, e.g. 0300 1234567"
          defaultValue={state.values?.phone}
        />
      </label>

      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required maxLength={120} defaultValue={state.values?.email} />
      </label>

      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
        <small className="muted">At least 8 characters.</small>
      </label>

      <label className="field">
        <span>Confirm password</span>
        <input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
      </label>

      <FormMessage state={state} />
      <SubmitButton pendingText="Creating account…">Create account</SubmitButton>

      <p className="muted small">
        Already have an account?{" "}
        <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-link">
          Log in
        </Link>
      </p>
    </form>
  );
}
