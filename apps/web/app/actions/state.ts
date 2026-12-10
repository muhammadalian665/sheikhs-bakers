/** Result of a form Server Action, shown by the form via useActionState. */
export interface FormState {
  error?: string;
  success?: string;
  /** Values to put back into the form after an error. */
  values?: Record<string, string>;
}

export const initialFormState: FormState = {};
