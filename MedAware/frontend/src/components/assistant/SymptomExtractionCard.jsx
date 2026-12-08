import React, { useState } from "react";
import {
  Activity,
  Check,
  Edit3,
  Save,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, Input } from "../ui";

const SEVERITY_OPTIONS = ["Not specified", "Mild", "Moderate", "Severe"];

export function SymptomExtractionCard({
  draft,
  onConfirm,
  onDiscard,
  onUpdateSymptom,
}) {
  const [editingIndex, setEditingIndex] = useState(null);
  const [editValues, setEditValues] = useState({
    name: "",
    severity: "Not specified",
    onset: "",
    duration: "",
  });

  if (!draft || !draft.symptoms || draft.symptoms.length === 0) {
    return null;
  }

  const isConfirmed = draft.status === "confirmed";
  const isDiscarded = draft.status === "discarded";

  const startEdit = (idx, sym) => {
    setEditingIndex(idx);
    setEditValues({
      name: sym.name || "",
      severity: sym.severity || "Not specified",
      onset: sym.onset || "",
      duration: sym.duration || "",
    });
  };

  const saveEdit = (idx) => {
    if (!editValues.name.trim()) return;
    onUpdateSymptom(draft.id, idx, {
      name: editValues.name.trim(),
      severity:
        editValues.severity === "Not specified" ? null : editValues.severity,
      onset: editValues.onset.trim() || null,
      duration: editValues.duration.trim() || null,
    });
    setEditingIndex(null);
  };

  if (isDiscarded) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-[#64748B]">
        Symptom draft discarded and excluded from your symptom history.
      </div>
    );
  }

  return (
    <Card
      padding="p-4"
      className={
        isConfirmed
          ? "border-emerald-200 bg-emerald-50/30"
          : "border-teal-200 bg-white"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#0F172A]">
              Extracted Symptom Summary
            </p>
            <p className="text-[11px] text-[#64748B]">
              Simulated structured extraction • Verify details below
            </p>
          </div>
        </div>

        <Badge variant={isConfirmed ? "success" : "warning"} dot>
          {isConfirmed ? "Confirmed" : "Draft — Review"}
        </Badge>
      </div>

      <div className="mt-3 space-y-2.5">
        {draft.symptoms.map((sym, idx) => {
          const isEditing = editingIndex === idx;
          return (
            <div
              key={`${sym.key || sym.name}-${idx}`}
              className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3"
            >
              {isEditing ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      label="Symptom name"
                      value={editValues.name}
                      onChange={(e) =>
                        setEditValues((p) => ({ ...p, name: e.target.value }))
                      }
                    />
                    <div>
                      <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                        Severity
                      </label>
                      <select
                        value={editValues.severity}
                        onChange={(e) =>
                          setEditValues((p) => ({
                            ...p,
                            severity: e.target.value,
                          }))
                        }
                        className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488]"
                      >
                        {SEVERITY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      label="Onset"
                      placeholder="e.g., yesterday"
                      value={editValues.onset}
                      onChange={(e) =>
                        setEditValues((p) => ({ ...p, onset: e.target.value }))
                      }
                    />
                    <Input
                      label="Duration"
                      placeholder="e.g., 3 hours"
                      value={editValues.duration}
                      onChange={(e) =>
                        setEditValues((p) => ({ ...p, duration: e.target.value }))
                      }
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingIndex(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Save className="h-3.5 w-3.5" />}
                      onClick={() => saveEdit(idx)}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A]">
                        {sym.name}
                      </span>
                      <Badge
                        variant={
                          sym.severity === "Severe"
                            ? "error"
                            : sym.severity === "Moderate"
                              ? "warning"
                              : sym.severity === "Mild"
                                ? "info"
                                : "neutral"
                        }
                      >
                        Severity: {sym.severity || "Not specified"}
                      </Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#64748B]">
                      <span>
                        Onset:{" "}
                        <strong className="text-[#0F172A]">
                          {sym.onset || "Not specified"}
                        </strong>
                      </span>
                      <span>
                        Duration:{" "}
                        <strong className="text-[#0F172A]">
                          {sym.duration || "Not specified"}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={() => startEdit(idx, sym)}
                  >
                    Edit Details
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!isConfirmed && (
        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={() => onDiscard(draft.id)}
          >
            Discard
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Check className="h-3.5 w-3.5" />}
            onClick={() => onConfirm(draft.id)}
          >
            Confirm Symptoms
          </Button>
        </div>
      )}
    </Card>
  );
}
