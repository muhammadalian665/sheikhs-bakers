import type { Metadata } from "next";
import { AuthLayout } from "@/components/AuthLayout";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Forgot your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      eyebrow="Forgot your password?"
      title="Reset your password"
      intro="Enter the email you signed up with and we'll send you a link to choose a new password."
    >
      <ForgotForm />
    </AuthLayout>
  );
}
