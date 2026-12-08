import { addDaysIso, getTodayIsoDate } from "../utils/dateUtils.js";
import { matchMedicationSideEffects } from "./sideEffectService.js";
import {
  extractFollowUpDetails,
  extractStructuredSymptoms,
} from "./symptomExtractionService.js";

/**
 * In-memory conversation & mock chatbot service.
 * Intentionally avoids persisting medical conversations in localStorage.
 * Ready to swap for Flask + Gemini backend APIs in later phases.
 */

function formatNowLabel() {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

function generateTitleFromMessage(text = "") {
  const cleaned = String(text).trim().replace(/\s+/g, " ");
  if (!cleaned) return "New Conversation";
  return cleaned.length > 44 ? `${cleaned.slice(0, 44)}...` : cleaned;
}

const today = getTodayIsoDate();
const yesterday = addDaysIso(today, -1);

let conversationsStore = [
  {
    id: "conv-demo-today",
    title: "Current medications check-in",
    createdAt: `${today}T09:00:00.000Z`,
    updatedAt: `${today}T09:02:00.000Z`,
    messages: [
      {
        id: "msg-seed-1",
        conversationId: "conv-demo-today",
        role: "user",
        content: "Show my current medications.",
        timestamp: `${today}T09:00:00.000Z`,
        timestampLabel: "09:00 AM",
        status: "sent",
      },
      {
        id: "msg-seed-2",
        conversationId: "conv-demo-today",
        role: "assistant",
        content:
          "Here is your active demonstration medication list. Let me know if you would like to review your schedule, adherence, or log how you are feeling.\n\n- **Metformin** (500 mg) — Active\n- **Lisinopril** (10 mg) — Active\n- **Vitamin D3** (1000 IU) — Active\n\n*Simulated Demo Response: Informational support only — not a substitute for professional medical advice.*",
        timestamp: `${today}T09:00:15.000Z`,
        timestampLabel: "09:00 AM",
        status: "sent",
      },
    ],
  },
  {
    id: "conv-demo-yesterday",
    title: "Morning schedule & adherence review",
    createdAt: `${yesterday}T10:15:00.000Z`,
    updatedAt: `${yesterday}T10:18:00.000Z`,
    messages: [
      {
        id: "msg-seed-3",
        conversationId: "conv-demo-yesterday",
        role: "user",
        content: "How is my medication schedule looking?",
        timestamp: `${yesterday}T10:15:00.000Z`,
        timestampLabel: "10:15 AM",
        status: "sent",
      },
      {
        id: "msg-seed-4",
        conversationId: "conv-demo-yesterday",
        role: "assistant",
        content:
          "You can view and edit all daily timings under **Medication Schedule**. Keeping consistent daily timings helps maintain steady tracking.\n\n*Simulated Demo Response.*",
        timestamp: `${yesterday}T10:15:10.000Z`,
        timestampLabel: "10:15 AM",
        status: "sent",
      },
    ],
  },
];

function cancellableDelay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function buildFollowUpPrompt(symptoms) {
  const missingSeverity = symptoms.some((s) => !s.severity);
  const missingTime = symptoms.some((s) => !s.onset && !s.duration);

  if (missingSeverity && missingTime) {
    return "To help keep your symptom log accurate, could you share how severe it feels (**mild**, **moderate**, or **severe**) and roughly **when it started or how long it has lasted**?";
  }
  if (missingSeverity) {
    return "Would you describe the severity as **mild**, **moderate**, or **severe**?";
  }
  if (missingTime) {
    return "Roughly **when did this start** or **how long has it lasted**?";
  }
  return "You can review the extracted summary card below to confirm or edit these details.";
}

function findLatestDraftMessageInConv(conversation) {
  if (!conversation?.messages) return null;
  for (let i = conversation.messages.length - 1; i >= 0; i -= 1) {
    const m = conversation.messages[i];
    if (m.extractedDraft && m.extractedDraft.status !== "discarded") {
      return m;
    }
  }
  return null;
}

function generateMockAssistantResponse(
  userMessage,
  contextData = {},
  conversation = null,
  userMessageId = null
) {
  const text = String(userMessage || "").trim();
  const lower = text.toLowerCase();
  const {
    medicines = [],
    schedules = [],
    todayDoses = [],
    metrics = {},
    symptomReports = [],
  } = contextData;

  const activeMeds = medicines.filter((m) => m.status === "Active");

  // 0. Structured symptom extraction & follow-up handling
  const extraction = extractStructuredSymptoms(text);
  const latestDraftMsg = findLatestDraftMessageInConv(conversation);
  const followUp = extractFollowUpDetails(text);

  if (extraction.symptoms.length > 0) {
    // Check if we are updating an existing draft in the same conversation for overlapping symptoms
    const existingKeys = new Set(
      (latestDraftMsg?.extractedDraft?.symptoms || []).map((s) => s.key)
    );
    const hasOverlap =
      latestDraftMsg &&
      extraction.symptoms.some((s) => existingKeys.has(s.key));

    let draftPayload;
    if (hasOverlap) {
      const mergedSymptoms = latestDraftMsg.extractedDraft.symptoms.map((prevSym) => {
        const incoming = extraction.symptoms.find((s) => s.key === prevSym.key);
        if (!incoming) return prevSym;
        return {
          ...prevSym,
          severity: incoming.severity || prevSym.severity,
          onset: incoming.onset || prevSym.onset,
          duration: incoming.duration || prevSym.duration,
        };
      });
      // Add any newly mentioned symptoms in the same message without duplicating existing ones
      extraction.symptoms.forEach((inc) => {
        if (!existingKeys.has(inc.key)) mergedSymptoms.push(inc);
      });

      draftPayload = {
        ...latestDraftMsg.extractedDraft,
        symptoms: mergedSymptoms,
        updatedFromMessageId: userMessageId,
      };
    } else {
      draftPayload = {
        id: `draft-${Date.now()}`,
        conversationId: conversation?.id,
        sourceMessageId: userMessageId,
        originalDescription: text,
        symptoms: extraction.symptoms,
        status: "draft",
      };
    }

    const symptomNames = draftPayload.symptoms.map((s) => `**${s.name}**`).join(", ");
    const stillNeedsFollowUp = draftPayload.symptoms.some(
      (s) => !s.severity || (!s.onset && !s.duration)
    );

    // Urgent red-flag signs bypass waiting for matching
    const sideEffectMatch = extraction.urgentGuidance
      ? { associations: [], message: null }
      : matchMedicationSideEffects(activeMeds, draftPayload.symptoms);

    const followUpLine = stillNeedsFollowUp
      ? `\n\n${buildFollowUpPrompt(draftPayload.symptoms)}`
      : "\n\nPlease review the structured symptom summary below and click **Confirm Symptoms** or **Edit Details**.";

    return {
      content: extraction.urgentGuidance
        ? `I noticed potentially urgent warning signs in your message (${symptomNames}). Please prioritize seeking immediate medical care.${followUpLine}\n\n*Simulated Demo Response.*`
        : `I have noted ${symptomNames} as a draft symptom entry from your message.${followUpLine}\n\n*Simulated Demo Response: Informational support only — consult a qualified healthcare professional before changing any medication.*`,
      urgentGuidance: extraction.urgentGuidance,
      extractedDraft: draftPayload,
      associations: sideEffectMatch.associations,
      noAssociationMessage: sideEffectMatch.message,
      mergedIntoMessageId: hasOverlap ? latestDraftMsg.id : null,
      suggestDoctorAction: !extraction.urgentGuidance,
    };
  }

  // Handle pure follow-up answers (e.g., "It is moderate and started yesterday")
  if (
    latestDraftMsg &&
    (followUp.severity || followUp.onset || followUp.duration) &&
    !lower.includes("medication") &&
    !lower.includes("schedule") &&
    !lower.includes("adherence")
  ) {
    const updatedSymptoms = latestDraftMsg.extractedDraft.symptoms.map((sym) => ({
      ...sym,
      severity: followUp.severity || sym.severity,
      onset: followUp.onset || sym.onset,
      duration: followUp.duration || sym.duration,
    }));

    const updatedDraft = {
      ...latestDraftMsg.extractedDraft,
      symptoms: updatedSymptoms,
      updatedFromMessageId: userMessageId,
    };

    const stillMissing = updatedSymptoms.some(
      (s) => !s.severity || (!s.onset && !s.duration)
    );

    const sideEffectMatch = matchMedicationSideEffects(activeMeds, updatedSymptoms);

    return {
      content: `Thank you — I updated your existing symptom entry without creating a duplicate.${
        stillMissing
          ? `\n\n${buildFollowUpPrompt(updatedSymptoms)}`
          : "\n\nEverything looks structured below. Click **Confirm Symptoms** when ready."
      }\n\n*Simulated Demo Response.*`,
      extractedDraft: updatedDraft,
      associations: sideEffectMatch.associations,
      noAssociationMessage: sideEffectMatch.message,
      mergedIntoMessageId: latestDraftMsg.id,
      suggestDoctorAction: !latestDraftMsg.urgentGuidance,
    };
  }

  // 1. Current medications inquiry
  if (
    lower.includes("current medication") ||
    lower.includes("my medicine") ||
    lower.includes("my medication") ||
    lower.includes("what am i taking") ||
    lower.includes("show my meds")
  ) {
    if (activeMeds.length === 0) {
      return {
        content:
          "You currently have **no active medicines** recorded in your MedAware collection.\n\nYou can add prescriptions manually or scan a medical bill on the **My Medicines** page.\n\n*Simulated Demo Response.*",
      };
    }

    const lines = activeMeds.map((med) => {
      const medSchedules = schedules.filter(
        (s) => s.medicineId === med.id && s.status === "active"
      );
      const timingStr =
        medSchedules.length > 0
          ? medSchedules.flatMap((s) => s.timings.map((t) => t.timeLabel)).join(", ")
          : "Not scheduled";
      return `- **${med.name}** ${med.strength ? `(${med.strength})` : ""} — ${med.form || "Tablet"} • Schedule: \`${timingStr}\``;
    });

    return {
      content: `Here are your **${activeMeds.length} active medications** from your current profile:\n\n${lines.join("\n")}\n\n*Simulated Demo Response: Verify all medication details against your original prescriptions.*`,
    };
  }

  // 2. Medication schedule inquiry
  if (
    lower.includes("schedule") ||
    lower.includes("next dose") ||
    lower.includes("today's dose") ||
    lower.includes("when should i take") ||
    lower.includes("when do i take")
  ) {
    const activeSchedules = schedules.filter((s) => s.status === "active");
    if (activeSchedules.length === 0 && todayDoses.length === 0) {
      return {
        content:
          "You do not have any active medication schedules configured yet. Visit **Medication Schedule** to set up timings.\n\n*Simulated Demo Response.*",
      };
    }

    const doseLines = todayDoses.slice(0, 6).map(
      (d) =>
        `- **${d.scheduledTime}** — ${d.medicineName} ${d.strength ? `(${d.strength})` : ""} • Status: \`${d.effectiveStatus || d.status}\``
    );

    const nextLine = metrics.nextUpcomingDose
      ? `\n\nNext scheduled dose: **${metrics.nextUpcomingDose.medicineName}** at **${metrics.nextUpcomingDose.scheduledTime}**.`
      : "\n\nAll of today's scheduled doses have already been addressed.";

    return {
      content: `Here is your medication schedule for today (${activeSchedules.length} active schedule(s)):\n\n${doseLines.join("\n")}${nextLine}\n\n*Simulated Demo Response.*`,
    };
  }

  // 3. Adherence inquiry
  if (
    lower.includes("adherence") ||
    lower.includes("missed") ||
    lower.includes("progress") ||
    lower.includes("how am i doing")
  ) {
    return {
      content: `Here is your current medication tracking summary:\n\n- **Today's scheduled doses:** ${metrics.scheduledTodayCount ?? todayDoses.length}\n- **Taken today:** ${metrics.takenTodayCount ?? 0}\n- **Skipped today:** ${metrics.skippedTodayCount ?? 0}\n- **Missed today:** ${metrics.missedTodayCount ?? 0}\n- **Today's completion rate:** **${metrics.adherencePercentage ?? 0}%**\n\nYou can review multi-day trends and correct past entries in **Medication History**.\n\n*Simulated Demo Response.*`,
    };
  }

  // 4. Symptom history inquiry
  if (lower.includes("symptom history") || lower.includes("my symptoms")) {
    if (symptomReports.length === 0) {
      return {
        content:
          "You do not have any symptom reports recorded yet. Describe how you are feeling here anytime to log an episode.\n\n*Simulated Demo Response.*",
      };
    }
    const items = symptomReports.slice(0, 5).map(
      (s) =>
        `- **${s.symptomName || s.symptom}** (${s.severity || "Not specified"}) — ${s.resolutionStatus || "ongoing"}`
    );
    return {
      content: `Here are your recent symptom records:\n\n${items.join("\n")}\n\nVisit **Symptom History** for full filtering and details.\n\n*Simulated Demo Response.*`,
    };
  }

  // 5. Clinical / treatment / diagnostic / medication change questions (unsupported)
  if (
    lower.includes("diagnose") ||
    lower.includes("should i stop") ||
    lower.includes("stop taking") ||
    lower.includes("double my dose") ||
    lower.includes("change my dose") ||
    lower.includes("what disease") ||
    lower.includes("cure") ||
    lower.includes("prescribe")
  ) {
    return {
      content:
        "I cannot diagnose medical conditions, confirm causes, or advise changing or stopping any prescribed medication.\n\nReal AI clinical reasoning and backend integration are **not yet available** in this demonstration preview. Please **consult a qualified healthcare professional** before making any changes to your medication routine.\n\n*Simulated Demo Response.*",
      suggestDoctorAction: true,
    };
  }

  // 6. Doctor / specialist discovery questions
  if (
    lower.includes("doctor") ||
    lower.includes("specialist") ||
    lower.includes("physician") ||
    lower.includes("consult") ||
    lower.includes("appointment") ||
    lower.includes("see someone")
  ) {
    return {
      content:
        "Preparing for a conversation with a healthcare professional can help ensure your medication and symptom records are clear.\n\nYou can browse our **demonstration doctor directory** by specialization below or generate a **Doctor Report** from **Reports & Analytics** beforehand.\n\n*Simulated Demo Response: Informational support only — no live clinical booking is connected.*",
      suggestDoctorAction: true,
    };
  }

  // 6. Greeting / general conversation
  if (
    /^(hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you)\b/i.test(
      lower
    )
  ) {
    return {
      content:
        "Hello! I am your MedAware AI Health Assistant (Demo).\n\nYou can:\n- Describe any symptoms you are experiencing (for example, *\"I feel dizzy since this morning\"*)\n- Ask to view your **current medications**, **schedule**, or **adherence**\n\n*Simulated Demo Response — informational support only, not a replacement for professional medical advice.*",
    };
  }

  // 7. Default fallback for general / unsupported questions
  return {
    content: `I received your message: "${text}".\n\nIn this frontend demonstration, real AI integration (Gemini / Flask backend) is **not yet connected** for open-ended medical Q&A. However, I can help you review your **current medications**, **today's schedule**, **adherence progress**, or help structure common symptom descriptions.\n\nFor clinical questions, please consult a qualified healthcare professional.\n\n*Simulated Demo Response.*`,
  };
}

export async function getConversations() {
  return conversationsStore.map((c) => ({ ...c, messages: [...c.messages] }));
}

export async function getConversationById(id) {
  const found = conversationsStore.find((c) => c.id === id);
  return found ? { ...found, messages: [...found.messages] } : null;
}

export async function createConversation(initialTitle = "New Conversation") {
  const nowIso = new Date().toISOString();
  const newConv = {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: initialTitle,
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [],
  };
  conversationsStore = [newConv, ...conversationsStore];
  return { ...newConv, messages: [] };
}

export async function renameConversation(id, title) {
  const cleaned = String(title || "").trim();
  if (!cleaned) return getConversationById(id);

  let updated = null;
  conversationsStore = conversationsStore.map((c) => {
    if (c.id !== id) return c;
    updated = { ...c, title: cleaned, updatedAt: new Date().toISOString() };
    return updated;
  });
  return updated ? { ...updated, messages: [...updated.messages] } : null;
}

export async function deleteConversation(id) {
  conversationsStore = conversationsStore.filter((c) => c.id !== id);
  return { deletedId: id };
}

export async function getMessages(conversationId) {
  const conv = conversationsStore.find((c) => c.id === conversationId);
  return conv ? [...conv.messages] : [];
}

export async function sendMessage(
  conversationId,
  messageText,
  contextData = {},
  options = {}
) {
  const { signal, customAssistantBuilder } = options;
  const trimmed = String(messageText || "").trim();
  if (!trimmed) throw new Error("Message cannot be empty.");

  let targetConv = conversationsStore.find((c) => c.id === conversationId);
  if (!targetConv) {
    targetConv = await createConversation(generateTitleFromMessage(trimmed));
  }

  const nowIso = new Date().toISOString();
  const userMessage = {
    id: `msg-u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    conversationId: targetConv.id,
    role: "user",
    content: trimmed,
    timestamp: nowIso,
    timestampLabel: formatNowLabel(),
    status: "sent",
  };

  // Auto-generate conversation title from first user message
  const isFirstUserMessage = targetConv.messages.length === 0;
  const nextTitle =
    isFirstUserMessage || targetConv.title === "New Conversation"
      ? generateTitleFromMessage(trimmed)
      : targetConv.title;

  conversationsStore = conversationsStore.map((c) =>
    c.id === targetConv.id
      ? {
          ...c,
          title: nextTitle,
          updatedAt: nowIso,
          messages: [...c.messages, userMessage],
        }
      : c
  );

  try {
    await cancellableDelay(850, signal);
  } catch (err) {
    if (err.name === "AbortError") {
      const stoppedMsg = {
        id: `msg-stop-${Date.now()}`,
        conversationId: targetConv.id,
        role: "assistant",
        content:
          "Response generation was stopped before completion. You can click **Retry** below to generate a response.",
        timestamp: new Date().toISOString(),
        timestampLabel: formatNowLabel(),
        status: "stopped",
      };
      conversationsStore = conversationsStore.map((c) =>
        c.id === targetConv.id
          ? {
              ...c,
              updatedAt: stoppedMsg.timestamp,
              messages: [...c.messages, stoppedMsg],
            }
          : c
      );
      return {
        conversation: await getConversationById(targetConv.id),
        userMessage,
        assistantMessage: stoppedMsg,
        aborted: true,
      };
    }
    throw err;
  }

  const currentConv = conversationsStore.find((c) => c.id === targetConv.id);
  const generated = customAssistantBuilder
    ? await customAssistantBuilder(trimmed, currentConv, userMessage, contextData)
    : generateMockAssistantResponse(
        trimmed,
        contextData,
        currentConv,
        userMessage.id
      );

  if (generated.mergedIntoMessageId && generated.extractedDraft) {
    // Update the previous draft in place so repeated mentions / follow-ups never duplicate
    conversationsStore = conversationsStore.map((c) =>
      c.id === targetConv.id
        ? {
            ...c,
            messages: c.messages.map((m) =>
              m.id === generated.mergedIntoMessageId
                ? {
                    ...m,
                    extractedDraft: generated.extractedDraft,
                    associations: generated.associations || m.associations,
                    noAssociationMessage:
                      generated.noAssociationMessage || m.noAssociationMessage,
                    suggestDoctorAction:
                      typeof generated.suggestDoctorAction === "boolean"
                        ? generated.suggestDoctorAction
                        : m.suggestDoctorAction,
                  }
                : m
            ),
          }
        : c
    );
  }

  const assistantMessage = {
    id: `msg-a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    conversationId: targetConv.id,
    role: "assistant",
    content: generated.content,
    urgentGuidance: generated.urgentGuidance || null,
    extractedDraft: generated.mergedIntoMessageId ? null : generated.extractedDraft || null,
    associations: generated.associations || null,
    noAssociationMessage: generated.noAssociationMessage || null,
    suggestDoctorAction: Boolean(generated.suggestDoctorAction && !generated.urgentGuidance),
    timestamp: new Date().toISOString(),
    timestampLabel: formatNowLabel(),
    status: "sent",
  };

  conversationsStore = conversationsStore.map((c) =>
    c.id === targetConv.id
      ? {
          ...c,
          updatedAt: assistantMessage.timestamp,
          messages: [...c.messages, assistantMessage],
        }
      : c
  );

  return {
    conversation: await getConversationById(targetConv.id),
    userMessage,
    assistantMessage,
    aborted: false,
  };
}

export async function retryMessage(
  conversationId,
  failedMessageId,
  contextData = {},
  options = {}
) {
  const conv = conversationsStore.find((c) => c.id === conversationId);
  if (!conv) throw new Error("Conversation not found.");

  const idx = conv.messages.findIndex((m) => m.id === failedMessageId);
  const precedingUser = [...conv.messages]
    .slice(0, idx >= 0 ? idx : conv.messages.length)
    .reverse()
    .find((m) => m.role === "user");

  if (!precedingUser) {
    throw new Error("No user prompt found to retry.");
  }

  // Remove the stopped/errored assistant message before regenerating
  conversationsStore = conversationsStore.map((c) =>
    c.id === conversationId
      ? {
          ...c,
          messages: c.messages.filter((m) => m.id !== failedMessageId),
        }
      : c
  );

  try {
    await cancellableDelay(800, options.signal);
  } catch (err) {
    if (err.name === "AbortError") {
      const stoppedMsg = {
        id: `msg-stop-${Date.now()}`,
        conversationId,
        role: "assistant",
        content: "Response generation was stopped.",
        timestamp: new Date().toISOString(),
        timestampLabel: formatNowLabel(),
        status: "stopped",
      };
      conversationsStore = conversationsStore.map((c) =>
        c.id === conversationId
          ? { ...c, messages: [...c.messages, stoppedMsg] }
          : c
      );
      return { conversation: await getConversationById(conversationId), aborted: true };
    }
    throw err;
  }

  const latestConv = conversationsStore.find((c) => c.id === conversationId);
  const generated = options.customAssistantBuilder
    ? await options.customAssistantBuilder(
        precedingUser.content,
        latestConv,
        precedingUser,
        contextData
      )
    : generateMockAssistantResponse(
        precedingUser.content,
        contextData,
        latestConv,
        precedingUser.id
      );

  const assistantMessage = {
    id: `msg-a-${Date.now()}`,
    conversationId,
    role: "assistant",
    content: generated.content,
    urgentGuidance: generated.urgentGuidance || null,
    extractedDraft: generated.extractedDraft || null,
    associations: generated.associations || null,
    noAssociationMessage: generated.noAssociationMessage || null,
    suggestDoctorAction: Boolean(generated.suggestDoctorAction && !generated.urgentGuidance),
    timestamp: new Date().toISOString(),
    timestampLabel: formatNowLabel(),
    status: "sent",
  };

  conversationsStore = conversationsStore.map((c) =>
    c.id === conversationId
      ? {
          ...c,
          updatedAt: assistantMessage.timestamp,
          messages: [...c.messages, assistantMessage],
        }
      : c
  );

  return {
    conversation: await getConversationById(conversationId),
    assistantMessage,
    aborted: false,
  };
}

export function updateConversationMessageMetadata(conversationId, messageId, updater) {
  conversationsStore = conversationsStore.map((c) => {
    if (c.id !== conversationId) return c;
    return {
      ...c,
      messages: c.messages.map((m) =>
        m.id === messageId ? updater(m) : m
      ),
    };
  });
}
