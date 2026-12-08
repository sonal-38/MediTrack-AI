import React from "react";
import { useNavigate } from "react-router-dom";
import { Bot, MessageSquarePlus, ShieldAlert } from "lucide-react";
import { Button, Card } from "../ui";

export function AssistantShortcutCard({ onReportSymptom }) {
  const navigate = useNavigate();

  return (
    <Card className="bg-[#0F172A] text-white border-slate-800 shadow-card">
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white">
          <Bot className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-base font-bold text-white">
            AI Health Assistant
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Log how you&apos;re feeling or ask general medication timing questions to prepare notes for your care team.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-white/5 border border-white/10 p-3 flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <p className="text-[11px] leading-relaxed text-slate-300">
          Informational support only — never stop prescribed medicines without consulting a healthcare professional.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2.5">
        <Button
          variant="primary"
          size="sm"
          onClick={() => navigate("/assistant")}
          className="flex-1"
        >
          Open Assistant
        </Button>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<MessageSquarePlus className="h-3.5 w-3.5" />}
          onClick={onReportSymptom}
          className="flex-1 bg-transparent border-slate-600 text-white hover:bg-slate-800 hover:border-slate-500"
        >
          Report Symptom
        </Button>
      </div>
    </Card>
  );
}
