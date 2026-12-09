import React from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, Info, Pill, ShieldAlert } from "lucide-react";
import { Badge, Button, Card } from "../ui";

export function MedicationAssociationCards({
  associations = [],
  noAssociationMessage = null,
}) {
  const navigate = useNavigate();

  if ((!associations || associations.length === 0) && !noAssociationMessage) {
    return null;
  }

  return (
    <Card padding="p-4" className="border-slate-200 bg-white space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-[#F59E0B]">
            <Info className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#0F172A]">
              Possible Medication Associations
            </p>
            <p className="text-[11px] text-[#64748B]">
              Informational comparison with active medicines (Data source: SIDER 4.1)
            </p>
          </div>
        </div>
        <Badge variant="neutral">Not a diagnosis</Badge>
      </div>

      {associations && associations.length > 0 ? (
        <div className="space-y-2.5">
          {associations.map((assoc) => (
            <div
              key={assoc.medicineId}
              className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-2"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
                    <Pill className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h5 className="text-sm font-bold text-[#0F172A]">
                        {assoc.medicineName}{" "}
                        {assoc.strength && (
                          <span className="font-normal text-[#64748B]">
                            ({assoc.strength})
                          </span>
                        )}
                      </h5>
                      <Badge variant="warning">{assoc.associationStatus}</Badge>
                    </div>
                    {assoc.genericName && (
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Generic: {assoc.genericName}
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
                  onClick={() => navigate(`/medicines/${assoc.medicineId}`)}
                >
                  View Medicine Details
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[#64748B] font-medium">
                  Matching symptoms:
                </span>
                {(assoc.matchingSymptoms || []).map((symName) => (
                  <Badge key={symName} variant="primary">
                    {symName}
                  </Badge>
                ))}
                <Badge variant="neutral">
                  {assoc.frequency || "Frequency unknown"}
                </Badge>
                <span className="text-[11px] text-[#94A3B8] ml-auto">
                  Data source: {assoc.dataSource || "SIDER 4.1"}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#64748B]">
          {noAssociationMessage}
        </div>
      )}

      <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
        <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <span>
          A possible association does not mean a medicine caused your symptom, and symptom severity is evaluated separately from medication lists. Do not stop prescribed medication on your own — consult a qualified healthcare professional before making any changes.
        </span>
      </div>
    </Card>
  );
}
