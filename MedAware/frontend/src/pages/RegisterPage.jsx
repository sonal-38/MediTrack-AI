import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
} from "lucide-react";
import { AuthLayout } from "../components/layout/AuthLayout";
import { Button, Input } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";

export default function RegisterPage() {
  usePageTitle("Create Account");
  const navigate = useNavigate();
  const {
    isAuthenticated,
    isInitializing,
    isSubmitting,
    isSupabaseConfigured,
    register,
    resendVerification,
  } = useAuth();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    consent: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [pendingEmailVerification, setPendingEmailVerification] = useState("");

  if (!isInitializing && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      nextErrors.fullName = "Please enter your full name.";
    }
    if (!form.email.trim()) {
      nextErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (form.phone.trim() && form.phone.replace(/\D/g, "").length < 7) {
      nextErrors.phone = "Please enter a valid phone number.";
    }
    if (!form.password) {
      nextErrors.password = "Password is required.";
    } else if (form.password.length < 8) {
      nextErrors.password = "Use at least 8 characters for your password.";
    }
    if (!form.confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }
    if (!form.consent) {
      nextErrors.consent =
        "Please accept the Terms of Use and Privacy Notice to continue.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      const result = await register({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        password: form.password,
      });

      if (result.emailVerificationRequired) {
        setPendingEmailVerification(form.email.trim().toLowerCase());
        toast.success("Account registered! Please verify your email.");
      } else {
        toast.success("Account created! Welcome to MedAware.");
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      toast.error(err?.message || "Unable to create account. Please try again.");
    }
  };

  const handleResend = async () => {
    if (!pendingEmailVerification) return;
    try {
      await resendVerification({ email: pendingEmailVerification });
      toast.success("Verification email resent.");
    } catch (err) {
      toast.error(err?.message || "Unable to resend email.");
    }
  };

  return (
    <AuthLayout
      title="Create your MedAware account"
      subtitle="Set up your authenticated medication profile and security settings."
    >
      {pendingEmailVerification ? (
        <div className="space-y-5 text-center py-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">
              Verify your email address
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              We sent a verification link to{" "}
              <span className="font-semibold text-[#0F172A]">
                {pendingEmailVerification}
              </span>
              . Open the link to confirm your account before signing in.
            </p>
          </div>
          <div className="space-y-2.5">
            <Link to="/login" className="block">
              <Button variant="primary" size="lg" className="w-full">
                Proceed to Sign In
              </Button>
            </Link>
            <Button
              type="button"
              variant="outline"
              size="md"
              isLoading={isSubmitting}
              onClick={handleResend}
              className="w-full"
            >
              Resend verification email
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Full name"
            type="text"
            name="fullName"
            autoComplete="name"
            placeholder="Alex Morgan"
            value={form.fullName}
            onChange={(e) => updateField("fullName", e.target.value)}
            error={errors.fullName}
            leftIcon={<User className="h-4 w-4" />}
            required
          />

          <Input
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            error={errors.email}
            leftIcon={<Mail className="h-4 w-4" />}
            required
          />

          <Input
            label="Phone number (optional)"
            type="tel"
            name="phone"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            value={form.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            error={errors.phone}
            helperText="Stored on your profile for optional reminder preferences."
            leftIcon={<Phone className="h-4 w-4" />}
          />

          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={form.password}
            onChange={(e) => updateField("password", e.target.value)}
            error={errors.password}
            leftIcon={<Lock className="h-4 w-4" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="text-[#64748B] hover:text-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] rounded p-1"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            }
            required
          />

          <Input
            label="Confirm password"
            type={showConfirmPassword ? "text" : "password"}
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={form.confirmPassword}
            onChange={(e) => updateField("confirmPassword", e.target.value)}
            error={errors.confirmPassword}
            leftIcon={<Lock className="h-4 w-4" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                className="text-[#64748B] hover:text-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] rounded p-1"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            }
            required
          />

          <div>
            <label className="flex items-start gap-2.5 text-xs text-[#64748B] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.consent}
                onChange={(e) => updateField("consent", e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
              />
              <span>
                I acknowledge that MedAware provides informational medication
                support only and agree to the Terms of Use and Privacy Notice.
              </span>
            </label>
            {errors.consent && (
              <p className="mt-1 text-xs font-medium text-[#EF4444]">
                {errors.consent}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            disabled={!isSupabaseConfigured}
            className="w-full mt-2"
          >
            Create Account
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-[#64748B]">
        Already have an account?{" "}
        <Link
          to="/login"
          className="font-semibold text-[#0D9488] hover:text-[#0F766E]"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
