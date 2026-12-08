import React from "react";
import { useNavigate } from "react-router-dom";
import { Bot, MessageSquarePlus, ShieldAlert } from "lucide-react";
import { Badge, Button, Card } from "../ui";

export function AssistantShortcutCard({
  ongoingSymptomsCount = 0,
  onReportSymptom,
}) {
  const navigate = useNavigate();

  return (
    <Card className="bg-[#0F172A] text-white border-slate-800 shadow-card">
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white">
          <Bot className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-white">
              AI Health Assistant
            </h3>
            {ongoingSymptomsCount > 0 && (
              <Badge variant="warning" className="text-[10px]">
                {ongoingSymptomsCount} ongoing
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Report symptoms, review possible medication associations, or ask about your current schedule.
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
          Quick Log
        </Button>
      </div>
    </Card>
  );
}
