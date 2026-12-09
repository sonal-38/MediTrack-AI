import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  MessageSquare,
  Pill,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  DAYS_OF_WEEK,
  LEAD_TIME_OPTIONS,
} from "../../data/mockData";
import { Button, Input, Modal } from "../ui";
import { cn } from "../../utils/cn";
import {
  addDaysIso,
  formatIsoShortDate,
  formatTime24To12,
  getTodayIsoInTimezone,
} from "../../utils/dateUtils";

const WIZARD_STEPS = [
  { id: 1, label: "Select Medicine" },
  { id: 2, label: "Configure Timings" },
  { id: 3, label: "Reminder Preferences" },
  { id: 4, label: "Review and Confirm" },
];

const FOOD_OPTIONS = ["Before food", "After food", "With food", "Anytime"];

function buildInitialWizardState({
  editingSchedule,
  initialMedicineId,
  preferences,
  todayIso,
}) {
  if (editingSchedule) {
    return {
      medicineId: editingSchedule.medicineId,
      startDate: editingSchedule.startDate || todayIso,
      endDate: editingSchedule.endDate || "",
      durationDays: editingSchedule.durationDays || "",
      dayPreset: editingSchedule.dayPreset || "everyday",
      days: [...(editingSchedule.days || DAYS_OF_WEEK)],
      timings: (editingSchedule.timings || []).map((t) => ({ ...t })),
      notes: editingSchedule.notes || "",
      reminderChannels: editingSchedule.reminderChannels || "website",
      leadTimeMinutes: editingSchedule.leadTimeMinutes ?? preferences.defaultLeadTimeMinutes,
      whatsappConsent: Boolean(editingSchedule.whatsappConsent ?? preferences.whatsappConsent),
    };
  }

  return {
    medicineId: initialMedicineId || "",
    startDate: todayIso,
    endDate: "",
    durationDays: "",
    dayPreset: "everyday",
    days: [...DAYS_OF_WEEK],
    timings: [
      {
        id: `tm-${Date.now()}`,
        time24: "08:00",
        dosage: "",
        foodInstruction: "Anytime",
      },
    ],
    notes: "",
    reminderChannels:
      preferences.websiteReminders && preferences.whatsappReminders
        ? "both"
        : preferences.whatsappReminders
          ? "whatsapp"
          : preferences.websiteReminders
            ? "website"
            : "none",
    leadTimeMinutes: preferences.defaultLeadTimeMinutes ?? 10,
    whatsappConsent: Boolean(preferences.whatsappConsent),
  };
}

function ScheduleWizardBody({
  medicines,
  preferences,
  todayIso,
  editingSchedule,
  queuedMedicineIds,
  onClose,
  onSaveSchedule,
  onCompleteAll,
}) {
  const isEdit = Boolean(editingSchedule);
  const [queueIndex, setQueueIndex] = useState(0);
  const activeQueuedId = queuedMedicineIds[queueIndex] || "";

  const [step, setStep] = useState(isEdit ? 2 : activeQueuedId ? 1 : 1);
  const [form, setForm] = useState(() =>
    buildInitialWizardState({
      editingSchedule,
      initialMedicineId: activeQueuedId || medicines[0]?.id || "",
      preferences,
      todayIso,
    })
  );
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const selectedMedicine = useMemo(
    () => medicines.find((m) => m.id === form.medicineId) || null,
    [medicines, form.medicineId]
  );

  const queuedMedicines = useMemo(
    () => medicines.filter((m) => queuedMedicineIds.includes(m.id)),
    [medicines, queuedMedicineIds]
  );

  const updateDayPreset = (preset) => {
    let nextDays = [...form.days];
    if (preset === "everyday") nextDays = [...DAYS_OF_WEEK];
    if (preset === "weekdays") nextDays = ["Mon", "Tue", "Wed", "Thu", "Fri"];
    if (preset === "weekends") nextDays = ["Sat", "Sun"];
    setForm((prev) => ({ ...prev, dayPreset: preset, days: nextDays }));
    if (errors.days) setErrors((e) => ({ ...e, days: "" }));
  };

  const toggleDay = (dayCode) => {
    const exists = form.days.includes(dayCode);
    const nextDays = exists
      ? form.days.filter((d) => d !== dayCode)
      : [...form.days, dayCode];
    setForm((prev) => ({
      ...prev,
      dayPreset: "custom",
      days: nextDays,
    }));
    if (errors.days) setErrors((e) => ({ ...e, days: "" }));
  };

  const addTimingRow = () => {
    setForm((prev) => ({
      ...prev,
      timings: [
        ...prev.timings,
        {
          id: `tm-${Date.now()}-${prev.timings.length}`,
          time24: "20:00",
          dosage: "",
          foodInstruction: "Anytime",
        },
      ],
    }));
  };

  const removeTimingRow = (timingId) => {
    if (form.timings.length <= 1) return;
    setForm((prev) => ({
      ...prev,
      timings: prev.timings.filter((t) => t.id !== timingId),
    }));
    if (errors.timings) setErrors((e) => ({ ...e, timings: "" }));
  };

  const updateTimingRow = (timingId, field, value) => {
    setForm((prev) => ({
      ...prev,
      timings: prev.timings.map((t) =>
        t.id === timingId ? { ...t, [field]: value } : t
      ),
    }));
    if (errors.timings) setErrors((e) => ({ ...e, timings: "" }));
  };

  const handleDurationChange = (val) => {
    const cleaned = val.replace(/\D/g, "");
    let nextEndDate = form.endDate;
    if (cleaned && Number(cleaned) > 0 && form.startDate) {
      nextEndDate = addDaysIso(form.startDate, Number(cleaned) - 1);
    }
    setForm((prev) => ({
      ...prev,
      durationDays: cleaned,
      endDate: cleaned ? nextEndDate : prev.endDate,
    }));
  };

  const validateStep = (targetStep) => {
    const nextErrors = {};
    if (targetStep === 1) {
      if (!form.medicineId) {
        nextErrors.medicineId = "Please select a confirmed medicine.";
      }
    }

    if (targetStep === 2) {
      if (!form.medicineId) {
        nextErrors.medicineId = "Please select a medicine.";
      }
      if (!form.startDate) {
        nextErrors.startDate = "Start date is required.";
      }
      if (form.endDate && form.startDate && form.endDate < form.startDate) {
        nextErrors.endDate = "End date cannot be earlier than start date.";
      }
      if (form.days.length === 0) {
        nextErrors.days = "Select at least one day of the week.";
      }
      if (form.timings.length === 0) {
        nextErrors.timings = "Add at least one medication time.";
      } else {
        const seenTimes = new Set();
        for (const t of form.timings) {
          if (!t.time24) {
            nextErrors.timings = "Every timing row must have a valid time.";
            break;
          }
          if (seenTimes.has(t.time24)) {
            nextErrors.timings = `Duplicate time detected (${formatTime24To12(
              t.time24
            )}). Please choose distinct timings.`;
            break;
          }
          seenTimes.add(t.time24);
        }
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(4, s + 1));
  };

  const handleConfirmAndActivate = async () => {
    if (!validateStep(2)) {
      setStep(2);
      return;
    }

    setIsSaving(true);
    try {
      try {
        await onSaveSchedule(form);
      } catch (err) {
        if (err?.code === "OVERLAPPING_SCHEDULE_CONFLICT") {
          const proceed = window.confirm(
            `${err.message}\n\nDo you want to create this overlapping schedule anyway?`
          );
          if (!proceed) {
            return;
          }
          await onSaveSchedule({ ...form, confirmOverlap: true });
        } else {
          throw err;
        }
      }
      const medLabel = selectedMedicine?.name || "Medicine";
      toast.success(
        isEdit
          ? `Updated schedule for ${medLabel}.`
          : `Schedule activated for ${medLabel}!`
      );

      // Sequential multi-medicine queue support
      if (!isEdit && queueIndex + 1 < queuedMedicineIds.length) {
        const nextIdx = queueIndex + 1;
        const nextMedId = queuedMedicineIds[nextIdx];
        setQueueIndex(nextIdx);
        setForm(
          buildInitialWizardState({
            editingSchedule: null,
            initialMedicineId: nextMedId,
            preferences,
            todayIso,
          })
        );
        setErrors({});
        setStep(2);
        toast(`Now configuring next confirmed medicine (${nextIdx + 1} of ${queuedMedicineIds.length}).`);
      } else {
        onCompleteAll?.();
        onClose();
      }
    } catch (err) {
      toast.error(err?.message || "Unable to save medication schedule.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={
        isEdit
          ? `Edit Schedule — ${editingSchedule.medicineName}`
          : "Create Medication Schedule"
      }
      description="Configure timings, days, and reminder preferences. Schedules are activated only after you confirm."
      maxWidth="max-w-3xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>

          <div className="flex flex-wrap items-center gap-2.5">
            {step > 1 && !isEdit && step < 4 && (
              <Button
                variant="outline"
                onClick={() => setStep((s) => s - 1)}
                disabled={isSaving}
              >
                Back
              </Button>
            )}
            {step === 4 && (
              <Button
                variant="outline"
                onClick={() => setStep(2)}
                disabled={isSaving}
              >
                Edit Details
              </Button>
            )}
            {step < 4 ? (
              <Button variant="primary" onClick={handleNext}>
                Continue
              </Button>
            ) : (
              <Button
                variant="primary"
                isLoading={isSaving}
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                onClick={handleConfirmAndActivate}
              >
                {isEdit ? "Confirm Schedule Changes" : "Confirm and Activate Schedule"}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Sequential Queue Banner if arrived with multiple confirmed medicines */}
        {!isEdit && queuedMedicines.length > 1 && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5">
            <p className="text-xs font-semibold text-[#0F766E] mb-2">
              Sequential Scheduling Queue ({queueIndex + 1} of {queuedMedicines.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {queuedMedicines.map((qm, idx) => (
                <span
                  key={qm.id}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
                    idx < queueIndex
                      ? "bg-emerald-100 text-emerald-700"
                      : idx === queueIndex
                        ? "bg-[#0D9488] text-white"
                        : "bg-white text-[#64748B] border border-slate-200"
                  )}
                >
                  {idx < queueIndex && <Check className="h-3 w-3" />}
                  {qm.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Stepper */}
        <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {WIZARD_STEPS.map((s) => {
            const isCurrent = step === s.id;
            const isDone = step > s.id;
            return (
              <li
                key={s.id}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs",
                  isCurrent
                    ? "border-[#0D9488] bg-teal-50/70 font-semibold text-[#0F172A]"
                    : isDone
                      ? "border-emerald-200 bg-emerald-50/50 text-emerald-800"
                      : "border-slate-200 bg-slate-50/60 text-[#64748B]"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                    isCurrent
                      ? "bg-[#0D9488] text-white"
                      : isDone
                        ? "bg-[#10B981] text-white"
                        : "bg-slate-200 text-[#64748B]"
                  )}
                >
                  {isDone ? <Check className="h-3 w-3" /> : s.id}
                </span>
                <span className="truncate">{s.label}</span>
              </li>
            );
          })}
        </ol>

        {/* STEP 1: Select Medicine */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Choose a confirmed medicine to schedule
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Only confirmed medicines in your collection can be scheduled.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto scrollbar-thin pr-1">
              {medicines.map((med) => {
                const isSelected = form.medicineId === med.id;
                return (
                  <button
                    key={med.id}
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, medicineId: med.id }));
                      if (errors.medicineId) setErrors((e) => ({ ...e, medicineId: "" }));
                    }}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                      isSelected
                        ? "border-[#0D9488] bg-teal-50/60 ring-1 ring-[#0D9488]"
                        : "border-slate-200 bg-white hover:border-teal-200"
                    )}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
                      <Pill className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F172A] truncate">
                        {med.name}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {med.strength || "Strength not set"} • {med.form}
                      </p>
                      <p className="text-[11px] text-[#0D9488] mt-1">
                        {med.isScheduled ? "Has active schedule" : "Not scheduled yet"}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {errors.medicineId && (
              <p role="alert" className="text-xs font-semibold text-[#EF4444]">
                {errors.medicineId}
              </p>
            )}
          </div>
        )}

        {/* STEP 2: Configure Timings */}
        {step === 2 && (
          <div className="space-y-5">
            {selectedMedicine && (
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Pill className="h-4 w-4 text-[#0D9488]" />
                  <span className="text-sm font-bold text-[#0F172A]">
                    {selectedMedicine.name}
                  </span>
                  {selectedMedicine.strength && (
                    <span className="text-xs text-[#64748B]">
                      ({selectedMedicine.strength})
                    </span>
                  )}
                </div>
                {!isEdit && (
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-semibold text-[#0D9488] hover:underline"
                  >
                    Change
                  </button>
                )}
              </div>
            )}

            {/* Dynamic Timings */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="block text-sm font-semibold text-[#0F172A]">
                    Medication Timings <span className="text-[#EF4444]">*</span>
                  </label>
                  <p className="text-xs text-[#64748B]">
                    Add one or more times and optional per-timing dosage instructions.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="subtle"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={addTimingRow}
                >
                  Add Another Time
                </Button>
              </div>

              <div className="space-y-2.5">
                {form.timings.map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-xl border border-slate-200 bg-[#F8FAFC] p-3"
                  >
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`time-${row.id}`}
                        className="block text-xs font-medium text-[#64748B] mb-1"
                      >
                        Time #{idx + 1}
                      </label>
                      <input
                        id={`time-${row.id}`}
                        type="time"
                        value={row.time24}
                        onChange={(e) =>
                          updateTimingRow(row.id, "time24", e.target.value)
                        }
                        className="w-full h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label
                        htmlFor={`dosage-${row.id}`}
                        className="block text-xs font-medium text-[#64748B] mb-1"
                      >
                        Prescribed dosage (optional)
                      </label>
                      <input
                        id={`dosage-${row.id}`}
                        type="text"
                        placeholder="e.g., 1 tablet"
                        value={row.dosage}
                        onChange={(e) =>
                          updateTimingRow(row.id, "dosage", e.target.value)
                        }
                        className="w-full h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label
                        htmlFor={`food-${row.id}`}
                        className="block text-xs font-medium text-[#64748B] mb-1"
                      >
                        Food instruction
                      </label>
                      <select
                        id={`food-${row.id}`}
                        value={row.foodInstruction}
                        onChange={(e) =>
                          updateTimingRow(row.id, "foodInstruction", e.target.value)
                        }
                        className="w-full h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                      >
                        {FOOD_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeTimingRow(row.id)}
                        disabled={form.timings.length <= 1}
                        aria-label="Remove Time"
                        title="Remove Time"
                        className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[#EF4444] hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {errors.timings && (
                <p role="alert" className="text-xs font-semibold text-[#EF4444]">
                  {errors.timings}
                </p>
              )}
            </div>

            {/* Days Selection */}
            <div className="space-y-2.5">
              <label className="block text-sm font-semibold text-[#0F172A]">
                Days of the Week <span className="text-[#EF4444]">*</span>
              </label>

              <div className="flex flex-wrap gap-2">
                {[
                  { id: "everyday", label: "Every day" },
                  { id: "weekdays", label: "Weekdays" },
                  { id: "weekends", label: "Weekends" },
                  { id: "custom", label: "Custom days" },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => updateDayPreset(preset.id)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                      form.dayPreset === preset.id
                        ? "border-[#0D9488] bg-[#0D9488] text-white"
                        : "border-slate-200 bg-white text-[#64748B] hover:border-teal-200"
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5 pt-1">
                {DAYS_OF_WEEK.map((day) => {
                  const active = form.days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      aria-pressed={active}
                      className={cn(
                        "h-9 rounded-lg border text-xs font-semibold transition-colors",
                        active
                          ? "border-[#0D9488] bg-teal-50 text-[#0D9488]"
                          : "border-slate-200 bg-white text-[#64748B] hover:bg-slate-50"
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              {errors.days && (
                <p role="alert" className="text-xs font-semibold text-[#EF4444]">
                  {errors.days}
                </p>
              )}
            </div>

            {/* Dates & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Start date"
                type="date"
                value={form.startDate}
                onChange={(e) => {
                  setForm((p) => ({ ...p, startDate: e.target.value }));
                  if (errors.startDate) setErrors((er) => ({ ...er, startDate: "" }));
                }}
                error={errors.startDate}
                required
              />
              <Input
                label="Duration (days, optional)"
                placeholder="e.g., 14"
                value={form.durationDays}
                onChange={(e) => handleDurationChange(e.target.value)}
              />
              <Input
                label="End date (optional)"
                type="date"
                value={form.endDate}
                onChange={(e) => {
                  setForm((p) => ({ ...p, endDate: e.target.value, durationDays: "" }));
                  if (errors.endDate) setErrors((er) => ({ ...er, endDate: "" }));
                }}
                error={errors.endDate}
              />
            </div>

            <div>
              <label
                htmlFor="schedule-notes"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Additional notes (optional)
              </label>
              <textarea
                id="schedule-notes"
                rows={2}
                placeholder="Notes transcribed from your prescription..."
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
              />
            </div>
          </div>
        )}

        {/* STEP 3: Reminder Preferences */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Choose Reminder Channels
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Reminders are simulated in this frontend preview until backend integration is completed.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  id: "website",
                  title: "Website reminders",
                  desc: "Simulated alerts in the MedAware notification centre.",
                  icon: Bell,
                },
                {
                  id: "whatsapp",
                  title: "WhatsApp reminders",
                  desc: "Simulated WhatsApp prompt preview (no real messages sent).",
                  icon: MessageSquare,
                },
                {
                  id: "both",
                  title: "Both reminder channels",
                  desc: "Simulated website and WhatsApp reminder preferences.",
                  icon: CalendarClock,
                },
                {
                  id: "none",
                  title: "No reminders",
                  desc: "Track doses manually on your schedule timeline.",
                  icon: ShieldAlert,
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = form.reminderChannels === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setForm((p) => ({ ...p, reminderChannels: opt.id }))
                    }
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-4 text-left transition-all",
                      active
                        ? "border-[#0D9488] bg-teal-50/60 ring-1 ring-[#0D9488]"
                        : "border-slate-200 bg-white hover:border-teal-200"
                    )}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">
                        {opt.title}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {form.reminderChannels !== "none" && (
              <div>
                <label
                  htmlFor="wizard-lead-time"
                  className="block text-sm font-medium text-[#0F172A] mb-1.5"
                >
                  Reminder timing preference
                </label>
                <select
                  id="wizard-lead-time"
                  value={form.leadTimeMinutes}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      leadTimeMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                >
                  {LEAD_TIME_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(form.reminderChannels === "whatsapp" ||
              form.reminderChannels === "both") && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    WhatsApp Phone Number:{" "}
                    <span className="text-[#0D9488]">
                      {preferences.phoneNumber || "Not set"}
                    </span>
                  </p>
                  <span className="text-[11px] font-medium text-[#0F766E]">
                    Simulated Delivery Only
                  </span>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.whatsappConsent}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, whatsappConsent: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                  />
                  <span>
                    I consent to simulated WhatsApp medication reminder preferences (no real WhatsApp messages are sent until backend integration).
                  </span>
                </label>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: Review and Confirm */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Medicine</p>
                  <h4 className="text-base font-bold text-[#0F172A]">
                    {selectedMedicine?.name}{" "}
                    {selectedMedicine?.strength && `(${selectedMedicine.strength})`}
                  </h4>
                </div>
                <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#0D9488]">
                  Ready to Activate
                </span>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#64748B] mb-2">
                  Daily Timings &amp; Instructions
                </p>
                <div className="space-y-1.5">
                  {form.timings.map((t) => (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-slate-200/80 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-[#0F172A]">
                        {formatTime24To12(t.time24)}
                      </span>
                      <span className="text-[#64748B]">
                        {t.dosage || "As prescribed"} • {t.foodInstruction}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-white border border-slate-200/80 p-3">
                  <p className="text-[#64748B]">Selected Days</p>
                  <p className="font-semibold text-[#0F172A] mt-0.5">
                    {form.days.length === 7 ? "Every day" : form.days.join(", ")}
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200/80 p-3">
                  <p className="text-[#64748B]">Dates</p>
                  <p className="font-semibold text-[#0F172A] mt-0.5">
                    {formatIsoShortDate(form.startDate)}
                    {form.endDate ? ` → ${formatIsoShortDate(form.endDate)}` : " (Ongoing)"}
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-white border border-slate-200/80 p-3 text-xs">
                <p className="text-[#64748B]">Reminder Channel</p>
                <p className="font-semibold text-[#0F172A] mt-0.5">
                  {form.reminderChannels === "none"
                    ? "No reminders"
                    : `${form.reminderChannels} (Simulated) • ${
                        form.leadTimeMinutes === 0
                          ? "At scheduled time"
                          : `${form.leadTimeMinutes} minutes before`
                      }`}
                </p>
                {form.notes && (
                  <p className="text-[#64748B] mt-2 pt-2 border-t border-slate-100">
                    Notes: {form.notes}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
              <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <span>
                Please verify these timings against your prescription label before activating your schedule.
              </span>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function ScheduleWizardModal({
  isOpen,
  onClose,
  medicines,
  preferences,
  editingSchedule = null,
  queuedMedicineIds = [],
  onSaveSchedule,
  onCompleteAll,
}) {
  if (!isOpen) return null;
  const todayIso = getTodayIsoInTimezone(preferences?.timezone || "Asia/Kolkata");

  return (
    <ScheduleWizardBody
      key={`${editingSchedule?.id || "new"}-${queuedMedicineIds.join(",")}`}
      medicines={medicines}
      preferences={preferences}
      todayIso={todayIso}
      editingSchedule={editingSchedule}
      queuedMedicineIds={queuedMedicineIds}
      onClose={onClose}
      onSaveSchedule={onSaveSchedule}
      onCompleteAll={onCompleteAll}
    />
  );
}
