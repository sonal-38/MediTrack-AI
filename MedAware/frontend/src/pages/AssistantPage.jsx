import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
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
import DoctorSuggestionCard from "../components/assistant/DoctorSuggestionCard";
import { MedicationAssociationCards } from "../components/assistant/MedicationAssociationCards";
import { MedicationContextPanel } from "../components/assistant/MedicationContextPanel";
import { SymptomExtractionCard } from "../components/assistant/SymptomExtractionCard";
import { Badge, Button, ConfirmDialog } from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  createConversation,
  deleteConversation,
  getConversationById,
  getConversations,
  renameConversation,
  retryMessage,
  sendMessage,
} from "../services/chatbotService";

const STARTER_PROMPTS = [
  "I am experiencing a headache.",
  "I feel dizzy after taking my medicine.",
  "What side effects are documented for my medicines?",
  "Show my recent symptoms.",
  "I am feeling better today.",
];

export default function AssistantPage() {
  usePageTitle("AI Health Assistant");
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const {
    medicines,
    schedules,
    todayDoses,
    symptomReports,
    metrics,
    syncExtractedSymptoms,
    confirmExtractedSymptomGroup,
    discardExtractedSymptomGroup,
    updateExtractedSymptomDraft,
  } = useMedication();

  const [conversations, setConversations] = useState([]);
  const [activeConversationDetail, setActiveConversationDetail] = useState(null);
  const [activeConversationId, setActiveConversationId] = useState(() => {
    return (
      location.state?.conversationId ||
      searchParams.get("conversationId") ||
      null
    );
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [contextOpen, setContextOpen] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [pendingUserPreview, setPendingUserPreview] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const abortControllerRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    let active = true;
    getConversations()
      .then((list) => {
        if (active) setConversations(list);
      })
      .catch(() => {
        if (active) setConversations([]);
      });
    return () => {
      active = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!activeConversationId) return undefined;
    let active = true;
    getConversationById(activeConversationId)
      .then((detail) => {
        if (active && detail) {
          setActiveConversationDetail(detail);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeConversationId]);

  const activeConversation = useMemo(() => {
    if (!activeConversationId) return null;
    if (activeConversationDetail?.id === activeConversationId) {
      return activeConversationDetail;
    }
    return conversations.find((c) => c.id === activeConversationId) || null;
  }, [conversations, activeConversationDetail, activeConversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConversation?.messages?.length, isGenerating, pendingUserPreview]);

  const contextData = useMemo(
    () => ({
      medicines,
      schedules,
      todayDoses,
      symptomReports,
      metrics,
    }),
    [medicines, schedules, todayDoses, symptomReports, metrics]
  );

  const handleNewConversation = () => {
    if (isGenerating) return;
    setActiveConversationId(null);
    setActiveConversationDetail(null);
  };

  const handleRenameConversation = async (convId, newTitle) => {
    await renameConversation(convId, newTitle);
    setConversations(await getConversations());
    if (activeConversationDetail?.id === convId) {
      setActiveConversationDetail((prev) => (prev ? { ...prev, title: newTitle } : prev));
    }
    toast.success("Conversation renamed.");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteConversation(deleteTarget.id);
    setConversations(await getConversations());
    if (activeConversationId === deleteTarget.id) {
      setActiveConversationId(null);
      setActiveConversationDetail(null);
    }
    toast.success("Conversation deleted. Confirmed symptom history preserved.");
    setDeleteTarget(null);
  };

  const handleSend = async (text) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let targetId = activeConversationId;
    if (!targetId) {
      const created = await createConversation(
        text.length > 44 ? `${text.slice(0, 44)}...` : text
      );
      targetId = created.id;
      setConversations(await getConversations());
      setActiveConversationId(targetId);
      setActiveConversationDetail(created);
    }

    setPendingUserPreview({
      id: `pending-${Date.now()}`,
      role: "user",
      content: text,
      timestampLabel: "Sending...",
      status: "sent",
    });
    setIsGenerating(true);

    try {
      const result = await sendMessage(targetId, text, contextData, {
        signal: controller.signal,
      });
      if (result?.detectedSymptoms?.length > 0) {
        await syncExtractedSymptoms();
      }
      const [updatedList, updatedDetail] = await Promise.all([
        getConversations(),
        getConversationById(targetId),
      ]);
      setConversations(updatedList);
      if (updatedDetail) setActiveConversationDetail(updatedDetail);
    } catch (err) {
      if (err.name !== "AbortError" && err.code !== "ERR_CANCELED") {
        toast.error(err?.message || "Unable to generate AI assistant response.");
      }
    } finally {
      setPendingUserPreview(null);
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  };

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
  };

  const handleRetryMessage = async (failedMsg) => {
    if (!activeConversation || isGenerating) return;
    setIsGenerating(true);

    try {
      const result = await retryMessage(failedMsg.id);
      if (result?.detectedSymptoms?.length > 0) {
        await syncExtractedSymptoms();
      }
      const [updatedList, updatedDetail] = await Promise.all([
        getConversations(),
        getConversationById(activeConversation.id),
      ]);
      setConversations(updatedList);
      if (updatedDetail) setActiveConversationDetail(updatedDetail);
    } catch (err) {
      toast.error(err?.message || "Unable to retry message.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConfirmDraft = async (draftId) => {
    if (!activeConversation) return;
    const msg = activeConversation.messages.find(
      (m) => m.extractedDraft?.id === draftId
    );
    if (!msg) return;
    const symptomIds = (msg.extractedDraft?.symptoms || [])
      .map((s) => s.id)
      .filter(Boolean);
    if (symptomIds.length === 0) return;

    try {
      await confirmExtractedSymptomGroup(symptomIds);
      setActiveConversationDetail((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === msg.id
                  ? {
                      ...m,
                      extractedDraft: { ...m.extractedDraft, status: "confirmed" },
                    }
                  : m
              ),
            }
          : prev
      );
      toast.success("Symptoms confirmed and saved to Symptom History.");
    } catch (err) {
      toast.error(err?.message || "Unable to confirm symptom draft.");
    }
  };

  const handleDiscardDraft = async (draftId) => {
    if (!activeConversation) return;
    const msg = activeConversation.messages.find(
      (m) => m.extractedDraft?.id === draftId
    );
    if (!msg) return;
    const symptomIds = (msg.extractedDraft?.symptoms || [])
      .map((s) => s.id)
      .filter(Boolean);
    if (symptomIds.length === 0) return;

    try {
      await discardExtractedSymptomGroup(symptomIds);
      setActiveConversationDetail((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === msg.id
                  ? {
                      ...m,
                      extractedDraft: { ...m.extractedDraft, status: "discarded" },
                    }
                  : m
              ),
            }
          : prev
      );
      toast("Symptom draft discarded.");
    } catch (err) {
      toast.error(err?.message || "Unable to discard symptom draft.");
    }
  };

  const handleUpdateDraftSymptom = async (draftId, idx, updatedFields) => {
    if (!activeConversation) return;
    const msg = activeConversation.messages.find(
      (m) => m.extractedDraft?.id === draftId
    );
    if (!msg) return;
    const targetSym = msg.extractedDraft.symptoms[idx];
    if (!targetSym?.id) return;

    try {
      await updateExtractedSymptomDraft(
        targetSym.id,
        targetSym.name,
        {
          symptomName: updatedFields.name,
          severity: updatedFields.severity || "unknown",
          onset: updatedFields.onset,
          duration: updatedFields.duration,
        }
      );
      setActiveConversationDetail((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === msg.id
                  ? {
                      ...m,
                      extractedDraft: {
                        ...m.extractedDraft,
                        symptoms: m.extractedDraft.symptoms.map((sym, i) =>
                          i === idx ? { ...sym, ...updatedFields } : sym
                        ),
                      },
                    }
                  : m
              ),
            }
          : prev
      );
      toast.success("Symptom details updated.");
    } catch (err) {
      toast.error(err?.message || "Unable to update symptom details.");
    }
  };

  const displayedMessages = useMemo(() => {
    const base = activeConversation?.messages || [];
    if (
      pendingUserPreview &&
      !base.some((m) => m.role === "user" && m.content === pendingUserPreview.content && m.id === pendingUserPreview.id)
    ) {
      // Only show optimistic user bubble while sendMessage is awaiting delay
      const last = base[base.length - 1];
      if (!last || last.content !== pendingUserPreview.content || last.role !== "user") {
        return [...base, pendingUserPreview];
      }
    }
    return base;
  }, [activeConversation, pendingUserPreview]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="min-h-[640px] lg:h-[calc(100vh-8.5rem)] rounded-2xl border border-slate-200/90 bg-[#F8FAFC] shadow-card overflow-hidden flex flex-col lg:flex-row"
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
      <section className="flex-1 flex flex-col min-w-0 min-h-[420px] lg:min-h-0 bg-[#F8FAFC]">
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

        <div className="flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-6">
          {!activeConversation && !pendingUserPreview ? (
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
              {displayedMessages.map((msg) => (
                <ChatMessageBubble
                  key={msg.id}
                  message={msg}
                  onRetry={handleRetryMessage}
                  extraContent={
                    msg.extractedDraft ||
                    msg.associations ||
                    msg.noAssociationMessage ||
                    (msg.suggestDoctorAction && !msg.urgentGuidance) ? (
                      <div className="space-y-2.5">
                        {msg.extractedDraft && (
                          <SymptomExtractionCard
                            draft={msg.extractedDraft}
                            onConfirm={handleConfirmDraft}
                            onDiscard={handleDiscardDraft}
                            onUpdateSymptom={handleUpdateDraftSymptom}
                          />
                        )}
                        {(msg.associations?.length > 0 ||
                          msg.noAssociationMessage) && (
                          <MedicationAssociationCards
                            associations={msg.associations}
                            noAssociationMessage={msg.noAssociationMessage}
                          />
                        )}
                        {msg.suggestDoctorAction && !msg.urgentGuidance && (
                          <DoctorSuggestionCard />
                        )}
                      </div>
                    ) : null
                  }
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
