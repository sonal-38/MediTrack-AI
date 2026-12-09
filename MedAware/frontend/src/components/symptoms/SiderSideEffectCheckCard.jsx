import React, { useState } from "react";
import toast from "react-hot-toast";
import { Activity, AlertTriangle, Search, ShieldAlert, Sparkles } from "lucide-react";
import { matchSideEffects } from "../../services/sideEffectService";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui";

export function SiderSideEffectCheckCard() {
  const [symptomInput, setSymptomInput] = useState("");
  const [isMatching, setIsMatching] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const handleRunMatch = async (e) => {
    e.preventDefault();
    const rawList = symptomInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawList.length === 0) {
      toast.error("Enter one or more symptoms separated by commas (e.g., headache, nausea).");
      return;
    }

    setIsMatching(true);
    setErrorMsg("");
    try {
      const data = await matchSideEffects(rawList);
      setResult(data);
    } catch (err) {
      const msg = err?.message || "Unable to run SIDER 4.1 side-effect check right now.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsMatching(false);
    }
  };

  const symptomResults = Array.isArray(result?.symptoms) ? result.symptoms : [];
  const matches = symptomResults.flatMap((sym) =>
    (Array.isArray(sym.associated_medicines) ? sym.associated_medicines : []).map((med) => ({
      ...med,
      reported_symptom: sym.input,
      side_effect_name: sym.name,
      frequency_summary:
        Array.isArray(med.frequency_evidence) && med.frequency_evidence.length > 0
          ? med.frequency_evidence[0].frequency_category ||
            med.frequency_evidence[0].frequency_display ||
            "Reported"
          : null,
    }))
  );
  const unresolvedSymptoms = Array.isArray(result?.unmatched_symptoms)
    ? result.unmatched_symptoms
    : [];
  const unmappedMedicines = Array.isArray(result?.unresolved_medicines)
    ? result.unresolved_medicines
    : [];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>SIDER 4.1 Reference Side-Effect Check</CardTitle>
                <Badge variant="info">Informational Reference</Badge>
              </div>
              <CardDescription>
                Check whether symptoms appear in SIDER 4.1 documentation for your active medicines.
              </CardDescription>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleRunMatch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={symptomInput}
              onChange={(e) => setSymptomInput(e.target.value)}
              placeholder="Enter symptoms separated by commas (e.g., headache, dizziness, nausea)"
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
            />
          </div>
          <Button type="submit" variant="primary" isLoading={isMatching} leftIcon={<Activity className="h-4 w-4" />}>
            Check SIDER Reference
          </Button>
        </form>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#EF4444]">
            {errorMsg}
          </div>
        )}

        {result && (
          <div className="space-y-3">
            {matches.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
                No documented SIDER 4.1 matches were found between the entered symptoms and your mapped active medicines.
              </div>
            ) : (
              <div className="space-y-2">
                {matches.map((item, idx) => (
                  <div
                    key={`${item.medicine_id}-${item.side_effect_id || idx}`}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {item.medicine_name}{" "}
                        <span className="font-normal text-[#64748B]">
                          ({item.catalog_drug_name})
                        </span>
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Reported: <span className="text-[#0F172A]">{item.reported_symptom}</span>{" "}
                        → MedDRA PT: <strong className="text-[#0D9488]">{item.side_effect_name}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="warning">Possible Association</Badge>
                      {item.frequency_summary ? (
                        <Badge variant="info">{item.frequency_summary}</Badge>
                      ) : (
                        <Badge variant="neutral">Frequency not reported</Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(unresolvedSymptoms.length > 0 || unmappedMedicines.length > 0) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-1 text-xs text-[#64748B]">
                {unresolvedSymptoms.length > 0 && (
                  <p className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
                    Unresolved symptoms (no exact SIDER MedDRA match):{" "}
                    <strong className="text-[#0F172A]">{unresolvedSymptoms.join(", ")}</strong>
                  </p>
                )}
                {unmappedMedicines.length > 0 && (
                  <p className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
                    Unmapped active medicines (confirm mapping in Medicine Details):{" "}
                    <strong className="text-[#0F172A]">
                      {unmappedMedicines.map((m) => m.medicine_name).join(", ")}
                    </strong>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <p className="text-xs text-[#64748B]">
            {result?.disclaimer ||
              "Possible documented associations from SIDER 4.1 are informational only and do not establish causation. Never stop or change prescribed medicines without consulting a healthcare professional."}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
