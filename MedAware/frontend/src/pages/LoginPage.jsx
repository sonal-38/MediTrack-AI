import React, { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertCircle, Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { AuthLayout } from "../components/layout/AuthLayout";
import { Button, Input } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";

export default function LoginPage() {
  usePageTitle("Sign In");
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isAuthenticated,
    isInitializing,
    isSubmitting,
    isSupabaseConfigured,
    login,
    resendVerification,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [needsVerification, setNeedsVerification] = useState(false);

  const redirectTo = location.state?.from?.pathname || "/dashboard";

  if (!isInitializing && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const validate = () => {
    const nextErrors = {};
    if (!email.trim()) {
      nextErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      nextErrors.password = "Password is required.";
    } else if (password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setNeedsVerification(false);

    try {
      await login({ email, password });
      toast.success("Signed in successfully.");
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const msg = String(err?.message || "Unable to sign in.");
      if (msg.toLowerCase().includes("email not confirmed")) {
        setNeedsVerification(true);
        toast.error("Please verify your email address before signing in.");
      } else {
        toast.error(msg);
      }
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim()) return;
    try {
      await resendVerification({ email });
      toast.success("Verification email resent. Please check your inbox.");
    } catch (err) {
      toast.error(err?.message || "Unable to resend verification email.");
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access your verified medication profile and health workspace."
    >
      {!isSupabaseConfigured ? (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#F59E0B]" />
          <span>
            Supabase authentication is not configured. Set{" "}
            <code>VITE_SUPABASE_URL</code> and{" "}
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in your frontend{" "}
            <code>.env</code> file.
          </span>
        </div>
      ) : (
        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-teal-200/80 bg-teal-50/70 px-3.5 py-2.5 text-xs text-[#0F766E]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#0D9488]" />
          <span>Protected by Supabase Auth with encrypted session tokens.</span>
        </div>
      )}

      {needsVerification && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2">
          <p className="font-semibold">Email verification required</p>
          <p>
            Please click the confirmation link sent to{" "}
            <span className="font-semibold">{email}</span> before logging in.
          </p>
          <button
            type="button"
            onClick={handleResendVerification}
            disabled={isSubmitting}
            className="font-semibold text-[#0D9488] hover:text-[#0F766E] underline underline-offset-2"
          >
            Resend verification email
          </button>
        </div>
      )}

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
            if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
          }}
          error={errors.email}
          leftIcon={<Mail className="h-4 w-4" />}
          required
        />

        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((prev) => ({ ...prev, password: "" }));
          }}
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

        <div className="flex items-center justify-end pt-1">
          <Link
            to="/forgot-password"
            className="text-sm font-semibold text-[#0D9488] hover:text-[#0F766E]"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={isSubmitting}
          disabled={!isSupabaseConfigured}
          className="w-full mt-2"
        >
          Login
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-[#64748B]">
        Don&apos;t have an account?{" "}
        <Link
          to="/register"
          className="font-semibold text-[#0D9488] hover:text-[#0F766E]"
        >
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
