import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock } from "lucide-react";
import { AuthLayout } from "../components/layout/AuthLayout";
import { Button, Input } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";

export default function ResetPasswordPage() {
  usePageTitle("Set New Password");
  const navigate = useNavigate();
  const { isAuthenticated, isInitializing, isSubmitting, resetPassword } = useAuth();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [completed, setCompleted] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!password || password.length < 8) {
      nextErrors.password = "New password must be at least 8 characters.";
    }
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      await resetPassword({ password });
      setCompleted(true);
      toast.success("Password updated successfully.");
    } catch (err) {
      toast.error(err?.message || "Unable to update password. Request a new link.");
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password for your MedAware account."
    >
      {completed ? (
        <div className="space-y-5 text-center py-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Password updated</h2>
            <p className="mt-2 text-sm text-[#64748B]">
              Your account credentials have been updated securely.
            </p>
          </div>
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => navigate("/dashboard", { replace: true })}
          >
            Continue to Dashboard
          </Button>
        </div>
      ) : !isInitializing && !isAuthenticated ? (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-[#F59E0B]">
            <AlertCircle className="h-6 w-6" />
          </div>
          <p className="text-sm text-[#64748B]">
            This recovery link is missing an active recovery session or has expired.
          </p>
          <Link to="/forgot-password" className="block">
            <Button variant="primary" size="lg" className="w-full">
              Request New Reset Link
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="New password"
            type={showPassword ? "text" : "password"}
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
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
                className="text-[#64748B] hover:text-[#0F172A] rounded p-1"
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
            label="Confirm new password"
            type={showPassword ? "text" : "password"}
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (errors.confirmPassword) {
                setErrors((prev) => ({ ...prev, confirmPassword: "" }));
              }
            }}
            error={errors.confirmPassword}
            leftIcon={<Lock className="h-4 w-4" />}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting || isInitializing}
            className="w-full"
          >
            Update Password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
