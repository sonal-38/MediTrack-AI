import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ShieldCheck } from "lucide-react";
import {
  AuthMedicalIllustration,
  BrandLogo,
} from "../../assets/HealthcareIllustrations";

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand / Healthcare Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0D9488] p-10 text-white relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#10B981]/30 blur-2xl"
        />

        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="rounded-xl bg-white p-0.5 shadow-sm">
              <BrandLogo className="h-9 w-9" />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-white">
              MedAware
            </span>
          </Link>

          <div className="mt-12 max-w-md">
            <h2 className="text-3xl font-bold leading-tight">
              Stay consistent with every dose, safely and clearly.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-teal-50/90">
              Organize active prescriptions, receive timely reminders, and keep structured symptom notes ready for your healthcare professional.
            </p>
          </div>
        </div>

        <div className="relative z-10 my-8 flex justify-center">
          <AuthMedicalIllustration />
        </div>

        <div className="relative z-10 flex items-start gap-3 rounded-2xl bg-white/10 p-4 backdrop-blur-sm border border-white/15">
          <ShieldCheck className="h-5 w-5 text-teal-100 shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed text-teal-50">
            Demo Authentication Mode: Passwords are validated in memory only and never stored in browser storage.
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <BrandLogo className="h-9 w-9" />
              <span className="text-lg font-extrabold text-[#0F172A]">
                MedAware
              </span>
            </Link>
            <Link
              to="/"
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Back to Home
            </Link>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-card"
          >
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-[#0F172A]">{title}</h1>
              {subtitle && (
                <p className="mt-1.5 text-sm text-[#64748B]">{subtitle}</p>
              )}
            </div>
            {children}
          </motion.div>

          <p className="mt-6 text-center text-xs text-[#64748B]">
            MedAware provides medication tracking support and does not replace clinical care.
          </p>
        </div>
      </div>
    </div>
  );
}
