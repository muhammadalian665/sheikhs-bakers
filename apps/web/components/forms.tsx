"use client";

import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/actions/state";

/** Disables itself while the form is submitting, so taps can't double-submit. */
export function SubmitButton({
  children,
  pendingText,
  className = "button",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || rest.disabled} {...rest}>
      {pending ? (pendingText ?? "Please wait…") : children}
    </button>
  );
}

/** Error or success message for a form, announced to screen readers. */
export function FormMessage({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p className="form-message error" role="alert">
        {state.error}
      </p>
    );
  }
  if (state.success) {
    return (
      <p className="form-message success" role="status">
        {state.success}
      </p>
    );
  }
  return null;
}
