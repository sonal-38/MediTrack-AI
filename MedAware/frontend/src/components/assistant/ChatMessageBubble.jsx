import React from "react";
import toast from "react-hot-toast";
import { Bot, Check, Copy, RefreshCw, ShieldAlert, User } from "lucide-react";
import { Badge, Button } from "../ui";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { cn } from "../../utils/cn";

export function ChatMessageBubble({
  message,
  onCopy,
  onRetry,
  extraContent = null,
}) {
  const [copied, setCopied] = React.useState(false);
  const isUser = message.role === "user";
  const isError = message.status === "error";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || "");
      setCopied(true);
      onCopy?.();
      toast.success("Response copied to clipboard.");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Unable to copy message.");
    }
  };

  return (
    <div
      className={cn(
        "flex items-start gap-3",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      {!isUser && (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-sm">
          <Bot className="h-5 w-5" aria-hidden="true" />
        </div>
      )}

      <div
        className={cn(
          "max-w-[85%] sm:max-w-[78%] space-y-2.5",
          isUser && "flex flex-col items-end"
        )}
      >
        <div
          className={cn(
            "rounded-2xl px-4 py-3 shadow-soft",
            isUser
              ? "bg-[#0D9488] text-white rounded-tr-sm"
              : isError
                ? "bg-red-50 border border-red-200 text-[#0F172A] rounded-tl-sm"
                : "bg-white border border-slate-200/90 text-[#0F172A] rounded-tl-sm"
          )}
        >
          {!isUser && (
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="text-xs font-bold text-[#0D9488]">
                MedAware Assistant
              </span>
              <Badge variant="primary" className="text-[10px] py-0 px-2">
                Demo Response
              </Badge>
              {message.status === "stopped" && (
                <Badge variant="neutral" className="text-[10px] py-0 px-2">
                  Stopped
                </Badge>
              )}
            </div>
          )}

          {isUser ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
              {message.content}
            </p>
          ) : (
            <MarkdownRenderer content={message.content} />
          )}

          {message.urgentGuidance && (
            <div className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 flex items-start gap-2.5 text-xs text-red-900">
              <ShieldAlert className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Urgent Medical Guidance</p>
                <p className="mt-0.5 leading-relaxed">
                  {message.urgentGuidance}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Structured symptom / association cards rendered beneath assistant text */}
        {!isUser && extraContent}

        {/* Metadata & Actions */}
        <div className="flex flex-wrap items-center gap-3 px-1 text-[11px] text-[#64748B]">
          <span>{message.timestampLabel}</span>
          {!isUser && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 hover:text-[#0D9488] transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-[#10B981]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>

              {(isError || message.status === "stopped") && onRetry && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  leftIcon={<RefreshCw className="h-3 w-3" />}
                  onClick={() => onRetry(message)}
                >
                  Retry
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {isUser && (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-[#0F172A]">
          <User className="h-4 w-4" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
