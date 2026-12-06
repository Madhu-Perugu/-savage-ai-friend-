import React from "react";

interface MessageContentProps {
  content: string;
  isStreaming?: boolean;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Tokenize **bold**, *italic*, and `code` safely into React elements
  const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F4F1EC]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#24211E] px-1.5 py-0.5 font-mono text-[0.875em] text-[#F2AE44]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#E2DDD5]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MessageContent({ content, isStreaming }: MessageContentProps) {
  const blocks = content.split(/\n{2,}/);

  return (
    <div className="space-y-3 text-[15px] leading-[1.65] text-[#EDE9E2]">
      {blocks.map((rawBlock, blockIndex) => {
        const block = rawBlock.trim();
        if (!block) return null;

        const isLastBlock = blockIndex === blocks.length - 1;
        const lines = block.split("\n").map((l) => l.trimEnd());
        const isBulletList =
          lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l.trim()));
        const isNumberedList =
          lines.length > 0 && lines.every((l) => /^\d+[.)]\s+/.test(l.trim()));

        if (isBulletList) {
          return (
            <ul key={blockIndex} className="space-y-1.5 pl-5 list-disc marker:text-[#A39B91]">
              {lines.map((line, lineIdx) => {
                const text = line.trim().replace(/^[-*•]\s+/, "");
                const showCaret = isStreaming && isLastBlock && lineIdx === lines.length - 1;
                return (
                  <li key={lineIdx}>
                    {renderInlineFormatting(text)}
                    {showCaret && <span className="streaming-caret" aria-hidden="true" />}
                  </li>
                );
              })}
            </ul>
          );
        }

        if (isNumberedList) {
          return (
            <ol
              key={blockIndex}
              className="space-y-1.5 pl-5 list-decimal marker:font-mono marker:text-xs marker:text-[#A39B91]"
            >
              {lines.map((line, lineIdx) => {
                const text = line.trim().replace(/^\d+[.)]\s+/, "");
                const showCaret = isStreaming && isLastBlock && lineIdx === lines.length - 1;
                return (
                  <li key={lineIdx}>
                    {renderInlineFormatting(text)}
                    {showCaret && <span className="streaming-caret" aria-hidden="true" />}
                  </li>
                );
              })}
            </ol>
          );
        }

        return (
          <p key={blockIndex} className="whitespace-pre-wrap break-words">
            {lines.map((line, lineIdx) => (
              <React.Fragment key={lineIdx}>
                {renderInlineFormatting(line)}
                {lineIdx < lines.length - 1 && <br />}
              </React.Fragment>
            ))}
            {isStreaming && isLastBlock && (
              <span className="streaming-caret" aria-hidden="true" />
            )}
          </p>
        );
      })}
    </div>
  );
}
