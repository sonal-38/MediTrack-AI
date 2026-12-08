import React from "react";
import {
  Archive,
  CalendarClock,
  CalendarPlus,
  Edit3,
  Eye,
  Pill,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card } from "../ui";
import { formatShortDate } from "../../utils/dateUtils";

function formatAddedDate(dateValue) {
  if (!dateValue) return "Recently added";
  const parsed = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateValue;
  return formatShortDate(parsed);
}

const STATUS_BADGE_MAP = {
  active: { label: "Active", variant: "success" },
  completed: { label: "Completed", variant: "info" },
  archived: { label: "Archived", variant: "neutral" },
};

export function MedicineCard({
  medicine,
  viewMode = "grid",
  onViewDetails,
  onEdit,
  onSchedule,
  onArchive,
  onRestore,
  onDelete,
}) {
  const normalizedStatus = String(medicine.status || "active").toLowerCase();
  const isArchived = normalizedStatus === "archived";
  const statusBadge = STATUS_BADGE_MAP[normalizedStatus] || {
    label: medicine.statusLabel || "Active",
    variant: "success",
  };
  const sourceLabel =
    medicine.sourceLabel ||
    (medicine.source === "ocr_confirmed" ? "OCR Confirmed" : "Manual Entry");

  if (viewMode === "list") {
    return (
      <Card
        hoverable
        padding="p-4 sm:p-5"
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
            <Pill className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#0F172A]">
                {medicine.name}
              </h3>
              {medicine.strength && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-[#0F172A]">
                  {medicine.strength}
                </span>
              )}
              <span className="rounded-md bg-slate-50 border border-slate-200/80 px-2 py-0.5 text-xs font-medium text-[#64748B]">
                {medicine.form || "Tablet"}
              </span>
              <Badge variant={statusBadge.variant} dot>
                {statusBadge.label}
              </Badge>
              <Badge variant="primary">{sourceLabel}</Badge>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
              {medicine.genericName && (
                <span>Generic: {medicine.genericName}</span>
              )}
              <span>Added: {formatAddedDate(medicine.dateAdded)}</span>
              {medicine.purpose && <span>Purpose: {medicine.purpose}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => onViewDetails(medicine)}
          >
            View Details
          </Button>
          {!isArchived && (
            <>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={() => onEdit(medicine)}
              >
                Edit
              </Button>
              {onSchedule && (
                <Button
                  variant="subtle"
                  size="sm"
                  leftIcon={<CalendarClock className="h-3.5 w-3.5" />}
                  onClick={() => onSchedule(medicine)}
                >
                  Schedule
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Archive className="h-3.5 w-3.5" />}
                onClick={() => onArchive(medicine)}
              >
                Archive
              </Button>
            </>
          )}
          {isArchived && onRestore && (
            <Button
              variant="subtle"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => onRestore(medicine)}
            >
              Restore
            </Button>
          )}
          {onDelete && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Delete ${medicine.name}`}
              className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => onDelete(medicine)}
            >
              Delete
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card hoverable padding="p-5" className="flex flex-col justify-between h-full">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
              <Pill className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F172A] truncate">
                {medicine.name}
              </h3>
              <p className="text-xs text-[#64748B] truncate mt-0.5">
                {medicine.genericName || "Generic name not specified"}
              </p>
            </div>
          </div>

          <Badge variant={statusBadge.variant} dot>
            {statusBadge.label}
          </Badge>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-[#0F172A]">
            {medicine.strength || "Strength not set"}
          </span>
          <span className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#64748B]">
            {medicine.form || "Tablet"}
          </span>
          <Badge variant="primary">{sourceLabel}</Badge>
        </div>

        <div className="mt-4 space-y-1.5 text-xs text-[#64748B]">
          <div className="flex items-center gap-1.5">
            <CalendarPlus className="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
            <span>Added {formatAddedDate(medicine.dateAdded)}</span>
          </div>
          {medicine.prescribedDosage && (
            <p className="text-[#0F172A] line-clamp-1">
              Dosage note: {medicine.prescribedDosage}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => onViewDetails(medicine)}
          >
            View Details
          </Button>
          {isArchived && onRestore ? (
            <Button
              variant="subtle"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => onRestore(medicine)}
            >
              Restore
            </Button>
          ) : (
            <Button
              variant="subtle"
              size="sm"
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              onClick={() => onEdit(medicine)}
            >
              Edit
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {!isArchived ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Archive className="h-3.5 w-3.5" />}
              onClick={() => onArchive(medicine)}
            >
              Archive
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<CalendarClock className="h-3.5 w-3.5" />}
              disabled
            >
              Archived
            </Button>
          )}

          {onDelete && (
            <Button
              variant="ghost"
              size="sm"
              className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => onDelete(medicine)}
            >
              Delete
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
