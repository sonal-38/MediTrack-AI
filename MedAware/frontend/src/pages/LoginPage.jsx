import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Eye, EyeOff, Lock, Mail, Sparkles } from "lucide-react";
import { AuthLayout } from "../components/layout/AuthLayout";
import { Button, Input } from "../components/ui";
import { DEMO_USER } from "../data/mockData";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";

export default function LoginPage() {
  usePageTitle("Sign In");
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isSubmitting } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});

  const redirectTo = location.state?.from?.pathname || "/dashboard";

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

    try {
      await login({ email, rememberMe });
      toast.success("Signed in to MedAware demo workspace.");
      navigate(redirectTo, { replace: true });
    } catch {
      toast.error("Unable to sign in. Please try again.");
    }
  };

  const handleFillDemo = () => {
    setEmail(DEMO_USER.email);
    setPassword("DemoCare#2026");
    setErrors({});
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to view your medication schedule and health insights."
    >
      <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-teal-200/80 bg-teal-50/70 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs text-[#0F766E]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#0D9488]" />
          <span>Explore with pre-filled demo credentials</span>
        </div>
        <button
          type="button"
          onClick={handleFillDemo}
          className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] underline underline-offset-2 shrink-0"
        >
          Use Demo
        </button>
      </div>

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

        <div className="flex items-center justify-between pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-[#64748B] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
            />
            Remember me
          </label>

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
          Create one
        </Link>
      </p>
    </AuthLayout>
  );
}
