import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Edit3,
  FileText,
  Pill,
  Save,
  X,
} from "lucide-react";
import { MEDICINE_FORMS } from "../../data/mockData";
import { Badge, Button, Card, Input } from "../ui";
import { cn } from "../../utils/cn";

export function ExtractedMedicineCard({
  item,
  onAccept,
  onReject,
  onUpdate,
}) {
  const itemKey = item.itemId || item.tempId;
  const currentName = item.medicineName ?? item.name ?? "";
  const currentForm = item.medicineForm || item.form || "tablet";

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState({
    medicineName: currentName,
    genericName: item.genericName || "",
    strength: item.strength || "",
    medicineForm: currentForm,
    prescribedDosage: item.prescribedDosage || "",
    frequencyText: item.frequencyText || "",
    durationText: item.durationText || "",
    quantity: item.quantity ?? "",
    foodInstruction: item.foodInstruction || "",
    instructions: item.instructions || "",
  });
  const [nameError, setNameError] = useState("");

  const uncertainSet = new Set(item.uncertainFields || []);
  const hasMissingName = !currentName.trim();
  const needsReview =
    hasMissingName ||
    item.needsReview ||
    uncertainSet.size > 0 ||
    !item.strength?.trim();

  const handleOpenEdit = () => {
    setDraft({
      medicineName: currentName,
      genericName: item.genericName || "",
      strength: item.strength || "",
      medicineForm: currentForm,
      prescribedDosage: item.prescribedDosage || "",
      frequencyText: item.frequencyText || "",
      durationText: item.durationText || "",
      quantity: item.quantity ?? "",
      foodInstruction: item.foodInstruction || "",
      instructions: item.instructions || "",
    });
    setNameError("");
    setIsEditing(true);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!draft.medicineName.trim()) {
      setNameError("Medicine name is required before accepting.");
      return;
    }
    onUpdate(itemKey, {
      medicineName: draft.medicineName.trim(),
      genericName: draft.genericName.trim(),
      strength: draft.strength.trim(),
      medicineForm: draft.medicineForm || "tablet",
      prescribedDosage: draft.prescribedDosage.trim(),
      frequencyText: draft.frequencyText.trim(),
      durationText: draft.durationText.trim(),
      quantity: draft.quantity === "" ? "" : Number(draft.quantity),
      foodInstruction: draft.foodInstruction.trim(),
      instructions: draft.instructions.trim(),
      needsReview: false,
      uncertainFields: [],
    });
    setIsEditing(false);
  };

  const displayOrNotSpecified = (val) =>
    val !== null && val !== undefined && String(val).trim()
      ? String(val)
      : "Not specified";

  return (
    <Card
      padding="p-4 sm:p-5"
      className={cn(
        "transition-all",
        item.decision === "accepted" &&
          "border-emerald-300 bg-emerald-50/25",
        item.decision === "rejected" &&
          "border-slate-200 bg-slate-50/80 opacity-70",
        item.decision === "pending" &&
          needsReview &&
          "border-amber-200/90"
      )}
    >
      {isEditing ? (
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Medicine name"
              value={draft.medicineName}
              onChange={(e) => {
                setDraft((p) => ({ ...p, medicineName: e.target.value }));
                if (nameError) setNameError("");
              }}
              error={nameError}
              required
            />
            <Input
              label="Generic name"
              placeholder="Not specified"
              value={draft.genericName}
              onChange={(e) =>
                setDraft((p) => ({ ...p, genericName: e.target.value }))
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Strength"
              placeholder="e.g., 500 mg"
              value={draft.strength}
              onChange={(e) =>
                setDraft((p) => ({ ...p, strength: e.target.value }))
              }
            />
            <Input
              label="Quantity"
              type="number"
              min="0"
              placeholder="e.g., 10"
              value={draft.quantity}
              onChange={(e) =>
                setDraft((p) => ({ ...p, quantity: e.target.value }))
              }
            />
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                Form
              </label>
              <select
                value={draft.medicineForm}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, medicineForm: e.target.value }))
                }
                className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
              >
                {MEDICINE_FORMS.map((opt) => (
                  <option key={opt} value={opt.toLowerCase()}>
                    {opt}
                  </option>
                ))}
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Prescribed dosage"
              placeholder="e.g., 1 tablet"
              value={draft.prescribedDosage}
              onChange={(e) =>
                setDraft((p) => ({ ...p, prescribedDosage: e.target.value }))
              }
            />
            <Input
              label="Frequency (reference only)"
              placeholder="e.g., Twice daily"
              value={draft.frequencyText}
              onChange={(e) =>
                setDraft((p) => ({ ...p, frequencyText: e.target.value }))
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Duration (reference only)"
              placeholder="e.g., 5 days"
              value={draft.durationText}
              onChange={(e) =>
                setDraft((p) => ({ ...p, durationText: e.target.value }))
              }
            />
            <Input
              label="Food instructions"
              placeholder="e.g., After food"
              value={draft.foodInstruction}
              onChange={(e) =>
                setDraft((p) => ({ ...p, foodInstruction: e.target.value }))
              }
            />
          </div>

          <Input
            label="Additional instructions"
            placeholder="Optional notes from prescription"
            value={draft.instructions}
            onChange={(e) =>
              setDraft((p) => ({ ...p, instructions: e.target.value }))
            }
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsEditing(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              leftIcon={<Save className="h-3.5 w-3.5" />}
            >
              Save Changes
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
                <Pill className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-base font-bold text-[#0F172A]">
                    {hasMissingName ? "Unreadable Medicine Name" : currentName}
                  </h4>
                  {item.decision === "accepted" && (
                    <Badge variant="success" dot>
                      Accepted
                    </Badge>
                  )}
                  {item.decision === "rejected" && (
                    <Badge variant="error">Rejected</Badge>
                  )}
                  {item.decision === "pending" && (
                    <Badge variant="neutral">Pending Review</Badge>
                  )}
                  {needsReview && (
                    <Badge variant="warning">Review Required</Badge>
                  )}
                  {item.possibleDuplicate && (
                    <Badge variant="warning">Possible Duplicate</Badge>
                  )}
                  <Badge variant="neutral">Page {item.pageNumber || 1}</Badge>
                </div>

                <p className="mt-1 text-xs text-[#64748B]">
                  Generic: {displayOrNotSpecified(item.genericName)}
                </p>
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              onClick={handleOpenEdit}
              className="self-start shrink-0"
            >
              Edit
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            <div
              className={cn(
                "rounded-lg px-2.5 py-1.5 border",
                uncertainSet.has("strength")
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-slate-50 text-[#0F172A]"
              )}
            >
              <span className="text-[#64748B]">Strength:</span>{" "}
              <strong className="font-semibold">
                {displayOrNotSpecified(item.strength)}
              </strong>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[#0F172A]">
              <span className="text-[#64748B]">Form:</span>{" "}
              <strong className="font-semibold capitalize">
                {displayOrNotSpecified(currentForm)}
              </strong>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[#0F172A]">
              <span className="text-[#64748B]">Quantity:</span>{" "}
              <strong className="font-semibold">
                {displayOrNotSpecified(item.quantity)}
              </strong>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[#0F172A]">
              <span className="text-[#64748B]">Dosage:</span>{" "}
              <strong className="font-semibold">
                {displayOrNotSpecified(item.prescribedDosage)}
              </strong>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[#0F172A]">
              <span className="text-[#64748B]">Frequency:</span>{" "}
              <strong className="font-semibold">
                {displayOrNotSpecified(item.frequencyText)}
              </strong>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[#0F172A]">
              <span className="text-[#64748B]">Duration / Food:</span>{" "}
              <strong className="font-semibold">
                {[item.durationText, item.foodInstruction]
                  .filter(Boolean)
                  .join(" • ") || "Not specified"}
              </strong>
            </div>
          </div>

          {item.sourceText && (
            <div className="rounded-lg border border-slate-200/80 bg-[#F8FAFC] px-3 py-2 flex items-start gap-2 text-xs text-[#64748B]">
              <FileText className="h-3.5 w-3.5 text-[#0D9488] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#0F172A]">Original text:</strong>{" "}
                {item.sourceText}
              </span>
            </div>
          )}

          {uncertainSet.size > 0 && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 flex items-center gap-2 text-xs text-amber-800">
              <AlertTriangle className="h-4 w-4 text-[#F59E0B] shrink-0" />
              <span>
                Uncertain fields flagged by AI:{" "}
                <strong>{Array.from(uncertainSet).join(", ")}</strong>. Please verify before accepting.
              </span>
            </div>
          )}

          {hasMissingName && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 flex items-center gap-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                Medicine name is missing or unreadable. Click <strong>Edit</strong> to enter a verified name before accepting.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              variant={item.decision === "rejected" ? "danger" : "outline"}
              size="sm"
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={() => onReject(itemKey)}
            >
              Reject
            </Button>
            <Button
              variant={item.decision === "accepted" ? "secondary" : "primary"}
              size="sm"
              disabled={hasMissingName}
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => onAccept(itemKey)}
            >
              {item.decision === "accepted" ? "Accepted" : "Accept"}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
