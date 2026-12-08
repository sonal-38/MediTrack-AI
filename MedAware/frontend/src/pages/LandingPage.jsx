import React, { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileScan,
  Lock,
  Menu,
  MessageSquareHeart,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  X,
} from "lucide-react";
import { BrandLogo, HealthcareTrustIllustration } from "../assets/HealthcareIllustrations";
import { Badge, Button, Card } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";
import { CURRENT_YEAR } from "../utils/dateUtils";

const FEATURES = [
  {
    icon: FileScan,
    title: "Smart Medicine Extraction",
    description:
      "Capture prescriptions or pharmacy bills to organize medicine names, strengths, and instructions without tedious manual entry.",
    accent: "bg-teal-50 text-[#0D9488]",
  },
  {
    icon: CalendarClock,
    title: "Personalized Scheduling",
    description:
      "Build daily morning, afternoon, evening, and bedtime routines tailored to meal timing and specific dosing intervals.",
    accent: "bg-emerald-50 text-[#10B981]",
  },
  {
    icon: ClipboardCheck,
    title: "Daily Medication Tracking",
    description:
      "Log taken or skipped doses in one tap so you and your caregivers always have an accurate record of daily adherence.",
    accent: "bg-sky-50 text-sky-600",
  },
  {
    icon: BellRing,
    title: "WhatsApp Reminders",
    description:
      "Receive timely dose prompts on a messaging channel you already check every day, reducing the chance of forgotten doses.",
    accent: "bg-amber-50 text-[#F59E0B]",
  },
  {
    icon: Activity,
    title: "AI-Powered Symptom Monitoring",
    description:
      "Record how you feel, spot possible medication associations, and prepare clear notes before speaking with a clinician.",
    accent: "bg-teal-50 text-[#0D9488]",
  },
  {
    icon: BarChart3,
    title: "Medication Reports & Analytics",
    description:
      "Visualize weekly consistency trends and export structured timelines to make follow-up appointments more productive.",
    accent: "bg-indigo-50 text-indigo-600",
  },
  {
    icon: Stethoscope,
    title: "Doctor Consultation",
    description:
      "Share organized medication lists and symptom logs with healthcare professionals for informed, collaborative care.",
    accent: "bg-emerald-50 text-[#10B981]",
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Add your medicines",
    description:
      "Enter your current prescriptions and supplements or prepare them from a pharmacy bill.",
  },
  {
    step: "02",
    title: "Set your medication schedule",
    description:
      "Choose clear daily times and instructions such as before breakfast or at bedtime.",
  },
  {
    step: "03",
    title: "Receive reminders and track doses",
    description:
      "Stay consistent with timely prompts and mark each dose taken or skipped in seconds.",
  },
  {
    step: "04",
    title: "Monitor symptoms and review health insights",
    description:
      "Log symptoms with severity and timing to review patterns and discuss them with your doctor.",
  },
];

const BENEFITS = [
  {
    title: "Calm, clutter-free daily clarity",
    description:
      "See exactly what is due now and what comes next without sifting through paper labels or scattered notes.",
  },
  {
    title: "Thoughtful symptom context",
    description:
      "Connect symptom timing alongside your active medication schedule so conversations with clinicians are grounded in real logs.",
  },
  {
    title: "Designed for patients and caregivers",
    description:
      "Readable typography, accessible forms, and clear status badges make daily tracking comfortable across desktop and mobile.",
  },
];

export default function LandingPage() {
  usePageTitle("Take Control of Your Medication");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { label: "Home", href: "#home" },
    { label: "Features", href: "#features" },
    { label: "How It Works", href: "#how-it-works" },
    { label: "About", href: "#about" },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Sticky Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] rounded-lg"
          >
            <BrandLogo className="h-9 w-9" />
            <div className="flex flex-col">
              <span className="text-lg font-extrabold tracking-tight text-[#0F172A] leading-none">
                MedAware
              </span>
              <span className="text-[10px] font-medium text-[#64748B] tracking-wide mt-0.5">
                Medication & Care Companion
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-[#64748B] hover:text-[#0D9488] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="md">
                Login
              </Button>
            </Link>
            <Link to="/register">
              <Button variant="primary" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Get Started
              </Button>
            </Link>
          </div>

          <button
            type="button"
            className="md:hidden inline-flex items-center justify-center rounded-xl p-2 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <nav className="flex flex-col space-y-1">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-slate-50"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="outline" className="w-full">
                  Login
                </Button>
              </Link>
              <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="primary" className="w-full">
                  Get Started
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="home" className="relative overflow-hidden pt-12 pb-20 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
        {/* Soft decorative background elements */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-grid-subtle opacity-70"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-[#CCFBF1]/50 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 -left-24 h-80 w-80 rounded-full bg-[#D1FAE5]/40 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-6"
            >
              <Badge variant="primary" dot className="mb-5 px-3 py-1">
                AI-Powered Medication Management & Side Effect Monitoring
              </Badge>

              <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-5xl lg:leading-[1.12]">
                Take Control of Your Medication, With Confidence.
              </h1>

              <p className="mt-5 text-base sm:text-lg leading-relaxed text-[#64748B] max-w-xl">
                Manage your medicines, never lose track of a dose, monitor possible side
                effects and stay informed about your health with MedAware.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link to="/register">
                  <Button
                    variant="primary"
                    size="lg"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Get Started
                  </Button>
                </Link>
                <a href="#features">
                  <Button variant="outline" size="lg">
                    Explore Features
                  </Button>
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                  Clear daily dose schedules
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                  Safety-first symptom logging
                </span>
              </div>
            </motion.div>

            {/* Healthcare Dashboard Preview Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="lg:col-span-6"
            >
              <div className="relative rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-elevated">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-teal-50 flex items-center justify-center text-[#0D9488]">
                      <CalendarClock className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">
                        Today&apos;s Medication Plan
                      </p>
                      <p className="text-xs text-[#64748B]">
                        Interactive preview • Demo schedule
                      </p>
                    </div>
                  </div>
                  <Badge variant="success" dot>
                    On Track
                  </Badge>
                </div>

                {/* Mini summary pills */}
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-100 p-3">
                    <p className="text-[11px] font-medium text-[#64748B]">Active</p>
                    <p className="mt-1 text-lg font-bold text-[#0F172A]">5 Meds</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-100 p-3">
                    <p className="text-[11px] font-medium text-[#64748B]">Doses</p>
                    <p className="mt-1 text-lg font-bold text-[#0F172A]">3 / 6</p>
                  </div>
                  <div className="rounded-xl bg-teal-50/70 border border-teal-100 p-3">
                    <p className="text-[11px] font-medium text-[#0F766E]">Next Due</p>
                    <p className="mt-1 text-lg font-bold text-[#0D9488]">01:00 PM</p>
                  </div>
                </div>

                {/* Preview timeline items */}
                <div className="mt-4 space-y-2.5">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-white p-3">
                    <div className="flex items-center gap-3">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          Lisinopril <span className="font-normal text-[#64748B]">10 mg</span>
                        </p>
                        <p className="text-xs text-[#64748B]">08:00 AM • 1 tablet with water</p>
                      </div>
                    </div>
                    <Badge variant="success">Taken</Badge>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50/40 p-3">
                    <div className="flex items-center gap-3">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          Vitamin D3 <span className="font-normal text-[#64748B]">1000 IU</span>
                        </p>
                        <p className="text-xs text-[#64748B]">01:00 PM • 1 softgel with lunch</p>
                      </div>
                    </div>
                    <Badge variant="primary">Upcoming</Badge>
                  </div>
                </div>

                {/* Symptom safety card */}
                <div className="mt-4 rounded-xl border border-amber-200/70 bg-amber-50/50 p-3.5 flex items-start gap-3">
                  <Sparkles className="h-4 w-4 text-[#F59E0B] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Symptom Note • Mild stomach fullness
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Possible medication association noted for discussion with your healthcare professional.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 bg-white border-y border-slate-200/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="primary" className="mb-3">
              Platform Capabilities
            </Badge>
            <h2 className="text-2xl sm:text-4xl font-bold text-[#0F172A]">
              Everything needed for organized daily care
            </h2>
            <p className="mt-3 text-base text-[#64748B]">
              Built to simplify complex routines, surface helpful symptom context, and keep you prepared for every clinician visit.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, idx) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.3, delay: idx * 0.04 }}
                  className={idx === FEATURES.length - 1 ? "sm:col-span-2 lg:col-span-1" : ""}
                >
                  <Card hoverable className="h-full flex flex-col">
                    <div
                      className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl ${feature.accent}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-lg font-bold text-[#0F172A]">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                      {feature.description}
                    </p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="py-20 bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="success" className="mb-3">
              Simple 4-Step Routine
            </Badge>
            <h2 className="text-2xl sm:text-4xl font-bold text-[#0F172A]">
              How MedAware works
            </h2>
            <p className="mt-3 text-base text-[#64748B]">
              Move from scattered prescription slips to an actionable daily care timeline in minutes.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => (
              <Card key={item.step} className="relative h-full">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D9488] text-xs font-bold text-white">
                  {item.step}
                </span>
                <h3 className="mt-4 text-base font-bold text-[#0F172A]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                  {item.description}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits & Healthcare Privacy / Safety Section */}
      <section id="about" className="py-20 bg-white border-t border-slate-200/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-20">
          {/* Benefits */}
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <Badge variant="primary" className="mb-3">
                Why MedAware
              </Badge>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
                Built for everyday peace of mind
              </h2>
              <p className="mt-3 text-base text-[#64748B]">
                Managing multiple prescriptions should feel calm and predictable. MedAware brings your schedules, reminders, and observations into one structured workspace.
              </p>

              <div className="mt-8 space-y-5">
                {BENEFITS.map((benefit) => (
                  <div key={benefit.title} className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        {benefit.title}
                      </h3>
                      <p className="mt-1 text-sm text-[#64748B]">
                        {benefit.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <HealthcareTrustIllustration className="w-full max-w-lg mx-auto" />
            </div>
          </div>

          {/* Privacy & Clinical Safety */}
          <div className="rounded-3xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-10">
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A]">
                    Privacy-Conscious Design
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    Your medication schedules and symptom logs are personal. MedAware is architected with clear separation between user sessions and health records, avoiding unnecessary data exposure.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#10B981]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A]">
                    Healthcare Safety Notice
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    MedAware is an informational tracking tool and does not diagnose conditions or confirm medication side effects. Any insights highlight only a{" "}
                    <span className="font-medium text-[#0F172A]">
                      possible medication association
                    </span>
                    . Always{" "}
                    <span className="font-medium text-[#0F172A]">
                      consult a healthcare professional
                    </span>{" "}
                    before making changes to prescribed medicines.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-16 sm:py-20 bg-[#F8FAFC]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#0F172A] px-6 py-12 sm:px-12 text-center shadow-elevated">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0D9488] text-white">
              <MessageSquareHeart className="h-6 w-6" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Ready to bring clarity to your daily routine?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm sm:text-base text-slate-300">
              Create your account to explore the MedAware dashboard, track today&apos;s doses, and organize symptom notes in one place.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link to="/register">
                <Button
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Create Free Account
                </Button>
              </Link>
              <Link to="/login">
                <Button
                  variant="outline"
                  size="lg"
                  className="bg-transparent border-slate-600 text-white hover:bg-slate-800 hover:border-slate-500"
                >
                  Sign In to Demo
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <BrandLogo className="h-8 w-8" />
                <span className="text-base font-extrabold text-[#0F172A]">
                  MedAware
                </span>
              </Link>
              <p className="mt-3 max-w-sm text-sm text-[#64748B]">
                AI-Powered Medication Management & Side Effect Monitoring System. Built for clear tracking and informed conversations with healthcare professionals.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                Navigation
              </h4>
              <ul className="mt-3 space-y-2 text-sm text-[#64748B]">
                <li>
                  <a href="#home" className="hover:text-[#0D9488]">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#features" className="hover:text-[#0D9488]">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-[#0D9488]">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#about" className="hover:text-[#0D9488]">
                    Privacy & Safety
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                Account
              </h4>
              <ul className="mt-3 space-y-2 text-sm text-[#64748B]">
                <li>
                  <Link to="/login" className="hover:text-[#0D9488]">
                    Login
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-[#0D9488]">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link to="/forgot-password" className="hover:text-[#0D9488]">
                    Reset Password
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-100 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
            <p>© {CURRENT_YEAR} MedAware. Demonstration frontend preview.</p>
            <p>Informational use only — always consult a healthcare professional.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
