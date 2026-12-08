import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  Edit3,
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
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState({
    name: item.name || "",
    genericName: item.genericName || "",
    strength: item.strength || "",
    quantity: item.quantity || "",
    form: item.form || "Tablet",
  });
  const [nameError, setNameError] = useState("");

  const needsReview =
    item.reviewRequired || !item.strength?.trim() || !item.genericName?.trim();

  const handleOpenEdit = () => {
    setDraft({
      name: item.name || "",
      genericName: item.genericName || "",
      strength: item.strength || "",
      quantity: item.quantity || "",
      form: item.form || "Tablet",
    });
    setNameError("");
    setIsEditing(true);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      setNameError("Medicine name is required.");
      return;
    }
    onUpdate(item.tempId, {
      ...draft,
      name: draft.name.trim(),
      genericName: draft.genericName.trim(),
      strength: draft.strength.trim(),
      quantity: draft.quantity.trim(),
      reviewRequired: !draft.strength.trim(),
    });
    setIsEditing(false);
  };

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
              value={draft.name}
              onChange={(e) => {
                setDraft((p) => ({ ...p, name: e.target.value }));
                if (nameError) setNameError("");
              }}
              error={nameError}
              required
            />
            <Input
              label="Generic name"
              placeholder="Optional"
              value={draft.genericName}
              onChange={(e) =>
                setDraft((p) => ({ ...p, genericName: e.target.value }))
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Strength"
              placeholder="e.g., 40 mg"
              value={draft.strength}
              onChange={(e) =>
                setDraft((p) => ({ ...p, strength: e.target.value }))
              }
            />
            <Input
              label="Quantity"
              placeholder="e.g., 30 tablets"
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
                value={draft.form}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, form: e.target.value }))
                }
                className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
              >
                {MEDICINE_FORMS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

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
                    {item.name}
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
                </div>

                <p className="mt-1 text-xs text-[#64748B]">
                  {item.genericName
                    ? `Generic: ${item.genericName}`
                    : "Generic name not found on bill"}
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

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-[#0F172A]">
              Strength: {item.strength || "Missing — please verify"}
            </span>
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-[#64748B]">
              Form: {item.form || "Tablet"}
            </span>
            {item.quantity && (
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-[#64748B]">
                Qty: {item.quantity}
              </span>
            )}
          </div>

          {needsReview && item.decision !== "rejected" && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 flex items-center gap-2 text-xs text-amber-800">
              <AlertCircle className="h-4 w-4 text-[#F59E0B] shrink-0" />
              <span>
                Incomplete details detected. Please review and edit against your original prescription before accepting.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              variant={item.decision === "rejected" ? "danger" : "outline"}
              size="sm"
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={() => onReject(item.tempId)}
            >
              Reject
            </Button>
            <Button
              variant={item.decision === "accepted" ? "secondary" : "primary"}
              size="sm"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => onAccept(item.tempId)}
            >
              {item.decision === "accepted" ? "Accepted" : "Accept"}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
