interface HighlightChunkProps {
  sentence: string;
  chunk: string;
}

function escapeRegExp(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function HighlightChunk({ sentence, chunk }: HighlightChunkProps) {
  // Strip trailing question mark from chunk for flexible matching inside questions
  const baseChunk = chunk.replace(/\?$/, "").trim();
  if (!baseChunk) {
    return <span>{sentence}</span>;
  }

  const regex = new RegExp(`(${escapeRegExp(baseChunk)})`, "i");
  const parts = sentence.split(regex);

  if (parts.length === 1) {
    return <span>{sentence}</span>;
  }

  return (
    <span>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark
            key={idx}
            className="bg-[#0284C7]/12 text-[#0369A1] font-semibold px-1 py-0.5 rounded"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </span>
  );
}
