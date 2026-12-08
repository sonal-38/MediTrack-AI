import React, { useState } from "react";
import { Send, Square } from "lucide-react";
import { Button } from "../ui";

export function ChatComposer({
  onSend,
  isGenerating,
  onStopGenerating,
  placeholder = "Describe how you are feeling or ask about your medications...",
}) {
  const [text, setText] = useState("");

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed || isGenerating) return;
    setText("");
    onSend(trimmed);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="border-t border-slate-200/80 bg-white p-3 sm:p-4">
      <div className="flex items-end gap-2.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-2 focus-within:border-[#0D9488] focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-100 transition-all">
        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Message input"
          className="flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none max-h-36 overflow-y-auto scrollbar-thin"
        />

        {isGenerating ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            leftIcon={<Square className="h-3.5 w-3.5 fill-current" />}
            onClick={onStopGenerating}
          >
            Stop
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!text.trim()}
            leftIcon={<Send className="h-3.5 w-3.5" />}
            onClick={handleSubmit}
          >
            Send
          </Button>
        )}
      </div>
      <p className="mt-1.5 px-1 text-[11px] text-[#64748B]">
        Press <kbd className="font-semibold">Enter</kbd> to send,{" "}
        <kbd className="font-semibold">Shift + Enter</kbd> for a new line. Simulated demo AI only — not medical advice.
      </p>
    </div>
  );
}
