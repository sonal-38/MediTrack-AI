import React, { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { AuthLayout } from "../components/layout/AuthLayout";
import { Button, Input } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";

export default function ForgotPasswordPage() {
  usePageTitle("Forgot Password");
  const { forgotPassword, isSubmitting, isSupabaseConfigured } = useAuth();

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    setError("");
    try {
      const res = await forgotPassword({ email });
      setSubmittedEmail(res.email);
      toast.success("Password reset instructions requested.");
    } catch (err) {
      toast.error(err?.message || "Unable to process password reset request.");
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the email associated with your MedAware account."
    >
      {submittedEmail ? (
        <div className="space-y-5 text-center py-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">
              Check your inbox
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              If an account exists for{" "}
              <span className="font-semibold text-[#0F172A]">
                {submittedEmail}
              </span>
              , a password recovery link has been sent to complete your reset.
            </p>
          </div>
          <Link to="/login" className="block">
            <Button variant="primary" size="lg" className="w-full">
              Return to Login
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError("");
            }}
            error={error}
            leftIcon={<Mail className="h-4 w-4" />}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            disabled={!isSupabaseConfigured}
            className="w-full"
          >
            Send Reset Link
          </Button>
        </form>
      )}

      <div className="mt-6 text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D9488] hover:text-[#0F766E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to login
        </Link>
      </div>
    </AuthLayout>
  );
}
