import React, { useMemo, useState } from "react";
import {
  Check,
  Edit3,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "../ui";
import { cn } from "../../utils/cn";
import { addDaysIso, formatIsoShortDate, getTodayIsoDate } from "../../utils/dateUtils";

function groupConversationsByDate(conversations) {
  const todayIso = getTodayIsoDate();
  const yesterdayIso = addDaysIso(todayIso, -1);

  const groups = {
    Today: [],
    Yesterday: [],
    "Previous Days": [],
  };

  conversations.forEach((conv) => {
    const convDate = (conv.updatedAt || conv.createdAt || "").slice(0, 10);
    if (convDate === todayIso) {
      groups.Today.push(conv);
    } else if (convDate === yesterdayIso) {
      groups.Yesterday.push(conv);
    } else {
      groups["Previous Days"].push(conv);
    }
  });

  return groups;
}

export function ConversationSidebar({
  conversations,
  activeConversationId,
  collapsed,
  onToggleCollapse,
  onSelectConversation,
  onNewConversation,
  onRenameConversation,
  onRequestDeleteConversation,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) =>
      (b.updatedAt || "").localeCompare(a.updatedAt || "")
    );
    if (!q) return sorted;
    return sorted.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const grouped = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations]
  );

  const startRename = (conv, e) => {
    e.stopPropagation();
    setRenamingId(conv.id);
    setRenameDraft(conv.title);
  };

  const commitRename = (convId, e) => {
    e?.stopPropagation();
    const cleaned = renameDraft.trim();
    if (cleaned) {
      onRenameConversation(convId, cleaned);
    }
    setRenamingId(null);
  };

  if (collapsed) {
    return (
      <div className="hidden lg:flex flex-col items-center border-r border-slate-200/80 bg-white py-3 px-2 w-14 shrink-0 gap-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand conversation sidebar"
          title="Expand conversation sidebar"
          className="rounded-xl p-2 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
        >
          <PanelLeftOpen className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onNewConversation}
          aria-label="New conversation"
          title="New conversation"
          className="rounded-xl p-2 bg-[#0D9488] text-white hover:bg-[#0F766E]"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
    );
  }

  return (
    <aside className="flex flex-col w-full lg:w-72 border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-white shrink-0 max-h-80 lg:max-h-none">
      <div className="p-3.5 border-b border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={onNewConversation}
            className="flex-1"
          >
            New Conversation
          </Button>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse conversation sidebar"
            className="hidden lg:inline-flex rounded-xl p-2 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="w-full h-9 rounded-xl border border-slate-200 bg-[#F8FAFC] pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin p-2.5 space-y-4">
        {filteredConversations.length === 0 ? (
          <div className="py-8 px-3 text-center">
            <MessageSquare className="h-7 w-7 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-medium text-[#64748B]">
              {searchQuery
                ? "No matching conversations."
                : "No previous conversations yet."}
            </p>
          </div>
        ) : (
          Object.entries(grouped).map(([groupLabel, items]) => {
            if (items.length === 0) return null;
            return (
              <div key={groupLabel} className="space-y-1">
                <p className="px-2.5 text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  {groupLabel}
                </p>
                {items.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  const isEditing = renamingId === conv.id;

                  return (
                    <div
                      key={conv.id}
                      onClick={() => !isEditing && onSelectConversation(conv.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (!isEditing && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          onSelectConversation(conv.id);
                        }
                      }}
                      className={cn(
                        "group rounded-xl px-2.5 py-2 transition-colors cursor-pointer",
                        isActive
                          ? "bg-teal-50 text-[#0F766E]"
                          : "hover:bg-slate-50 text-[#0F172A]"
                      )}
                    >
                      {isEditing ? (
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename(conv.id, e);
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                            aria-label="Conversation title"
                            className="flex-1 min-w-0 h-7 rounded-lg border border-[#0D9488] bg-white px-2 text-xs text-[#0F172A] focus:outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={(e) => commitRename(conv.id, e)}
                            aria-label="Save title"
                            className="p-1 text-[#10B981] hover:bg-emerald-50 rounded"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenamingId(null);
                            }}
                            aria-label="Cancel rename"
                            className="p-1 text-[#64748B] hover:bg-slate-100 rounded"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">
                              {conv.title}
                            </p>
                            <p className="text-[10px] text-[#64748B] mt-0.5">
                              {formatIsoShortDate(
                                (conv.updatedAt || conv.createdAt || "").slice(0, 10)
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity shrink-0">
                            <button
                              type="button"
                              onClick={(e) => startRename(conv, e)}
                              aria-label={`Rename ${conv.title}`}
                              className="rounded p-1 text-[#64748B] hover:bg-white hover:text-[#0D9488]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRequestDeleteConversation(conv);
                              }}
                              aria-label={`Delete ${conv.title}`}
                              className="rounded p-1 text-[#64748B] hover:bg-red-50 hover:text-[#EF4444]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
