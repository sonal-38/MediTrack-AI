import React from "react";

function renderInlineMarkdown(text) {
  // Parse **bold**, *italic*, and `code` safely into React elements (no innerHTML).
  const tokens = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match;
  let keyCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    keyCounter += 1;

    if (token.startsWith("**") && token.endsWith("**")) {
      tokens.push(
        <strong key={`b-${keyCounter}`} className="font-semibold text-[#0F172A]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      tokens.push(
        <code
          key={`c-${keyCounter}`}
          className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-[#0F766E]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      tokens.push(
        <em key={`i-${keyCounter}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function MarkdownRenderer({ content = "" }) {
  const lines = String(content).split("\n");
  const blocks = [];
  let currentList = null;

  const flushList = () => {
    if (!currentList) return;
    const ListTag = currentList.ordered ? "ol" : "ul";
    blocks.push(
      <ListTag
        key={`list-${blocks.length}`}
        className={
          currentList.ordered
            ? "list-decimal pl-5 space-y-1 my-2"
            : "list-disc pl-5 space-y-1 my-2"
        }
      >
        {currentList.items.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineMarkdown(item)}
          </li>
        ))}
      </ListTag>
    );
    currentList = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();
    const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
    const orderedMatch = line.match(/^\s*\d+\.\s+(.+)$/);

    if (bulletMatch) {
      if (!currentList || currentList.ordered) {
        flushList();
        currentList = { ordered: false, items: [] };
      }
      currentList.items.push(bulletMatch[1]);
    } else if (orderedMatch) {
      if (!currentList || !currentList.ordered) {
        flushList();
        currentList = { ordered: true, items: [] };
      }
      currentList.items.push(orderedMatch[1]);
    } else {
      flushList();
      if (!line.trim()) {
        blocks.push(<div key={`sp-${idx}`} className="h-2" />);
      } else if (line.startsWith("### ")) {
        blocks.push(
          <h4
            key={`h4-${idx}`}
            className="text-sm font-bold text-[#0F172A] mt-2 mb-1"
          >
            {renderInlineMarkdown(line.slice(4))}
          </h4>
        );
      } else {
        blocks.push(
          <p key={`p-${idx}`} className="leading-relaxed">
            {renderInlineMarkdown(line)}
          </p>
        );
      }
    }
  });

  flushList();

  return <div className="text-sm space-y-1 break-words">{blocks}</div>;
}
