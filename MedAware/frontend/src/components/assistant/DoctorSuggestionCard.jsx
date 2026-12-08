import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Stethoscope, ArrowRight } from "lucide-react";
import { Button } from "../ui";
import { DOCTOR_SPECIALIZATIONS } from "../../data/mockDoctors";

/**
 * Informational card displayed inside AI Assistant messages when non-urgent
 * symptoms are extracted or when the user asks about finding a specialist.
 */
export default function DoctorSuggestionCard({
  defaultSpecialization = "General Physician",
}) {
  const navigate = useNavigate();
  const [specialization, setSpecialization] = useState(
    DOCTOR_SPECIALIZATIONS.includes(defaultSpecialization)
      ? defaultSpecialization
      : "General Physician",
  );

  const handleFindDoctor = () => {
    const query = new URLSearchParams({ specialization }).toString();
    navigate(`/doctors?${query}`);
  };

  return (
    <div className="mt-3 rounded-xl border border-teal-200/80 bg-teal-50/60 p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D9488] text-white">
          <Stethoscope className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            Next Step · Consult a Professional
          </p>
          <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
            Informational support only. If you would like to prepare for a medical discussion, browse demonstration doctor profiles by specialty.
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
        <label className="sr-only" htmlFor="assistant-doctor-specialization">
          Select specialization
        </label>
        <select
          id="assistant-doctor-specialization"
          value={specialization}
          onChange={(e) => setSpecialization(e.target.value)}
          className="flex-1 rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
        >
          {DOCTOR_SPECIALIZATIONS.map((spec) => (
            <option key={spec} value={spec}>
              {spec}
            </option>
          ))}
        </select>

        <Button
          type="button"
          variant="primary"
          size="sm"
          rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
          onClick={handleFindDoctor}
        >
          Find a Doctor
        </Button>
      </div>
    </div>
  );
}
