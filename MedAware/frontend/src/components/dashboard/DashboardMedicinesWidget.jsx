import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Pill,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Badge, Button, Card, CardSkeleton } from "../ui";

const STATUS_BADGE = {
  active: { label: "Active", variant: "success" },
  completed: { label: "Completed", variant: "info" },
  archived: { label: "Archived", variant: "neutral" },
};

export function DashboardMedicinesWidget({
  summary,
  isLoading,
  error,
  onRetry,
  onAddMedicine,
}) {
  const navigate = useNavigate();
  const recent = summary?.recentMedicines || [];

  return (
    <Card padding="p-5" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
            <Pill className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#0F172A]">My Medicines</h3>
              <Badge variant="success">Live</Badge>
            </div>
            <p className="text-[11px] text-[#64748B]">
              {summary?.totalMedicines ?? 0} total ·{" "}
              {summary?.activeMedicines ?? 0} active ·{" "}
              {summary?.archivedMedicines ?? 0} archived
            </p>
          </div>
        </div>

        <Link
          to="/medicines"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] transition-colors"
        >
          Manage
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {isLoading ? (
        <CardSkeleton className="h-28" />
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 space-y-2">
          <div className="flex items-start gap-2 text-xs text-[#EF4444]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={onRetry}
          >
            Retry
          </Button>
        </div>
      ) : recent.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-center space-y-2.5">
          <p className="text-xs font-semibold text-[#0F172A]">
            No medicines recorded yet
          </p>
          <p className="text-[11px] text-[#64748B]">
            Add a medication to store it in your authenticated Supabase account.
          </p>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onAddMedicine}
          >
            Add Medicine
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Recently Added
          </p>
          {recent.slice(0, 3).map((med) => {
            const badge =
              STATUS_BADGE[String(med.status || "active").toLowerCase()] ||
              STATUS_BADGE.active;
            return (
              <div
                key={med.id}
                onClick={() => navigate(`/medicines/${med.id}`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate(`/medicines/${med.id}`);
                  }
                }}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2.5 hover:border-teal-200 hover:bg-teal-50/30 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F172A] truncate">
                    {med.name}
                  </p>
                  <p className="text-[11px] text-[#64748B] truncate">
                    {[med.strength, med.form].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Badge variant={badge.variant}>{badge.label}</Badge>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
