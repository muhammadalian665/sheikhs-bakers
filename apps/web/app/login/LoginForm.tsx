"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";

export function LoginForm({ next, expired }: { next: string; expired: boolean }) {
  const [state, formAction] = useActionState(loginAction, initialFormState);

  return (
    <form action={formAction} className="stack auth-form-plain">
      {expired && !state.error && (
        <p className="notice">Your session has ended. Please log in again.</p>
      )}
      <input type="hidden" name="next" value={next} />

      <label className="field">
        <span>Email</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
        />
      </label>

      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>

      <FormMessage state={state} />
      <SubmitButton pendingText="Logging in…">Log in</SubmitButton>

      <p className="muted small">
        New to Sheikh&apos;s Bakers?{" "}
        <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-link">
          Create an account
        </Link>
      </p>
    </form>
  );
}
