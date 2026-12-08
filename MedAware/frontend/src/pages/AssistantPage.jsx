import React, { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  Bot,
  PanelRightOpen,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ChatComposer } from "../components/assistant/ChatComposer";
import { ChatMessageBubble } from "../components/assistant/ChatMessageBubble";
import { ConversationSidebar } from "../components/assistant/ConversationSidebar";
import { MedicationContextPanel } from "../components/assistant/MedicationContextPanel";
import { Badge, Button, ConfirmDialog } from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { getTodayIsoDate } from "../utils/dateUtils";

const STARTER_PROMPTS = [
  "I am experiencing a headache.",
  "I feel dizzy after taking my medicine.",
  "I have been feeling nauseous.",
  "Show my current medications.",
  "Show my medication adherence.",
];

function createDemoReply(userText, { medicines, metrics }) {
  const lower = userText.toLowerCase();
  if (lower.includes("current medication") || lower.includes("medicines")) {
    const active = medicines.filter((m) => m.status === "Active");
    const list = active
      .map((m) => `- **${m.name}** (${m.strength || "strength not set"}) — ${m.isScheduled ? "Scheduled" : "Not scheduled"}`)
      .join("\n");
    return `Here are your active medicines in this demo workspace:\n\n${list || "- No active medicines found."}\n\n*Simulated demo response — consult a healthcare professional for clinical guidance.*`;
  }
  if (lower.includes("adherence")) {
    return `Today's medication progress in this demo workspace:\n\n- **Taken:** ${metrics.takenTodayCount} of ${metrics.scheduledTodayCount} scheduled doses\n- **Completion rate:** ${metrics.adherencePercentage}%\n\n*Simulated demo response.*`;
  }
  return `Thank you for sharing: "${userText}"\n\nThis is a **simulated demo response** for the Step 4.1 AI Health Assistant interface. Structured symptom extraction and medication association matching will be connected in the next steps.\n\nPlease remember that MedAware provides informational support only and is not a replacement for professional medical advice.`;
}

export default function AssistantPage() {
  usePageTitle("AI Health Assistant");
  const { medicines, schedules, symptomReports, metrics } = useMedication();

  const [conversations, setConversations] = useState([
    {
      id: "conv-welcome-1",
      title: "Morning check-in (Demo)",
      createdAt: `${getTodayIsoDate()}T09:00:00`,
      updatedAt: `${getTodayIsoDate()}T09:05:00`,
      messages: [
        {
          id: "msg-demo-1",
          conversationId: "conv-welcome-1",
          role: "user",
          content: "Show my current medications.",
          timestampLabel: "09:00 AM",
          status: "sent",
        },
        {
          id: "msg-demo-2",
          conversationId: "conv-welcome-1",
          role: "assistant",
          content:
            "Here is a summary of your active demonstration medicines. You can also ask about your adherence or tell me how you are feeling.\n\n- **Metformin** (500 mg)\n- **Lisinopril** (10 mg)\n- **Vitamin D3** (1000 IU)\n\n*Informational support only — not a substitute for professional medical advice.*",
          timestampLabel: "09:00 AM",
          status: "sent",
        },
      ],
    },
  ]);

  const [activeConversationId, setActiveConversationId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [contextOpen, setContextOpen] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const generationTimerRef = useRef(null);
  const messagesEndRef = useRef(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConversation?.messages?.length, isGenerating]);

  useEffect(() => {
    return () => {
      if (generationTimerRef.current) {
        clearTimeout(generationTimerRef.current);
      }
    };
  }, []);

  const handleNewConversation = () => {
    if (isGenerating) return;
    setActiveConversationId(null);
  };

  const handleRenameConversation = (convId, newTitle) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, title: newTitle } : c))
    );
    toast.success("Conversation renamed.");
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setConversations((prev) => prev.filter((c) => c.id !== deleteTarget.id));
    if (activeConversationId === deleteTarget.id) {
      setActiveConversationId(null);
    }
    toast.success("Conversation deleted.");
    setDeleteTarget(null);
  };

  const handleSend = (text) => {
    const nowTime = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
    const nowIso = new Date().toISOString();

    let targetId = activeConversationId;
    const userMsg = {
      id: `msg-u-${Date.now()}`,
      conversationId: targetId || "",
      role: "user",
      content: text,
      timestampLabel: nowTime,
      status: "sent",
    };

    if (!targetId) {
      targetId = `conv-${Date.now()}`;
      userMsg.conversationId = targetId;
      const newConv = {
        id: targetId,
        title: text.length > 42 ? `${text.slice(0, 42)}...` : text,
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [userMsg],
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(targetId);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? {
                ...c,
                updatedAt: nowIso,
                messages: [...c.messages, userMsg],
              }
            : c
        )
      );
    }

    setIsGenerating(true);
    generationTimerRef.current = setTimeout(() => {
      const replyContent = createDemoReply(text, { medicines, metrics });
      const assistantMsg = {
        id: `msg-a-${Date.now()}`,
        conversationId: targetId,
        role: "assistant",
        content: replyContent,
        timestampLabel: new Intl.DateTimeFormat("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date()),
        status: "sent",
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? {
                ...c,
                updatedAt: new Date().toISOString(),
                messages: [...c.messages, assistantMsg],
              }
            : c
        )
      );
      setIsGenerating(false);
    }, 900);
  };

  const handleStopGenerating = () => {
    if (generationTimerRef.current) {
      clearTimeout(generationTimerRef.current);
      generationTimerRef.current = null;
    }
    setIsGenerating(false);
    if (activeConversationId) {
      const stoppedMsg = {
        id: `msg-stop-${Date.now()}`,
        conversationId: activeConversationId,
        role: "assistant",
        content: "Response generation stopped by user.",
        timestampLabel: new Intl.DateTimeFormat("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date()),
        status: "stopped",
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversationId
            ? { ...c, messages: [...c.messages, stoppedMsg] }
            : c
        )
      );
    }
  };

  const handleRetryMessage = (failedMsg) => {
    if (!activeConversation) return;
    const msgIdx = activeConversation.messages.findIndex(
      (m) => m.id === failedMsg.id
    );
    const precedingUser = [...activeConversation.messages]
      .slice(0, msgIdx)
      .reverse()
      .find((m) => m.role === "user");
    if (precedingUser) {
      handleSend(precedingUser.content);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="h-[calc(100vh-8.5rem)] min-h-[540px] rounded-2xl border border-slate-200/90 bg-[#F8FAFC] shadow-card overflow-hidden flex flex-col lg:flex-row"
    >
      {/* Left: Conversation History */}
      <ConversationSidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((p) => !p)}
        onSelectConversation={(id) => setActiveConversationId(id)}
        onNewConversation={handleNewConversation}
        onRenameConversation={handleRenameConversation}
        onRequestDeleteConversation={(conv) => setDeleteTarget(conv)}
      />

      {/* Centre: Chat Interface */}
      <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#F8FAFC]">
        {/* Top Chat Header */}
        <div className="h-14 border-b border-slate-200/80 bg-white px-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
              <Bot className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#0F172A] truncate">
                  {activeConversation ? activeConversation.title : "AI Health Assistant"}
                </h2>
                <Badge variant="primary" className="hidden sm:inline-flex">
                  Demo Mode
                </Badge>
              </div>
              <p className="text-[11px] text-[#64748B] truncate">
                Informational support only — not a replacement for professional medical advice
              </p>
            </div>
          </div>

          {!contextOpen && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<PanelRightOpen className="h-4 w-4" />}
              onClick={() => setContextOpen(true)}
            >
              Context
            </Button>
          )}
        </div>

        {/* Messages or Welcome Screen */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-6">
          {!activeConversation ? (
            <div className="h-full flex flex-col items-center justify-center max-w-2xl mx-auto text-center py-6">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0D9488] text-white shadow-sm">
                <Sparkles className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                How are you feeling today?
              </h3>
              <p className="mt-2 text-sm text-[#64748B] max-w-lg">
                Tell me about any symptoms you are noticing, or ask about your active medications, schedules, and adherence.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-[#0F172A] hover:border-[#0D9488] hover:bg-teal-50/50 hover:text-[#0F766E] transition-all shadow-soft"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <div className="mt-8 rounded-xl border border-teal-100 bg-teal-50/60 p-3.5 flex items-start gap-2.5 text-left max-w-lg">
                <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed text-[#0F766E]">
                  MedAware AI Health Assistant provides informational support only and is not a replacement for professional medical advice, diagnosis, or treatment.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5 max-w-3xl mx-auto">
              {activeConversation.messages.map((msg) => (
                <ChatMessageBubble
                  key={msg.id}
                  message={msg}
                  onRetry={handleRetryMessage}
                />
              ))}

              {isGenerating && (
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3 shadow-soft">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#0D9488] animate-bounce [animation-delay:-0.3s]" />
                      <span className="h-2 w-2 rounded-full bg-[#0D9488] animate-bounce [animation-delay:-0.15s]" />
                      <span className="h-2 w-2 rounded-full bg-[#0D9488] animate-bounce" />
                      <span className="ml-2 text-xs font-medium text-[#64748B]">
                        Preparing simulated response...
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Composer */}
        <ChatComposer
          onSend={handleSend}
          isGenerating={isGenerating}
          onStopGenerating={handleStopGenerating}
        />
      </section>

      {/* Right: Medication Context */}
      <MedicationContextPanel
        medicines={medicines}
        schedules={schedules}
        symptomReports={symptomReports}
        isOpen={contextOpen}
        onClose={() => setContextOpen(false)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete conversation?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.title}"?`
            : ""
        }
        confirmLabel="Delete Conversation"
      />
    </motion.div>
  );
}
