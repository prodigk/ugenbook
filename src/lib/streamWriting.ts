import { blogLengthGuidance } from "../../supabase/functions/_shared/blogWriting";
import type { Book } from "@/types/book";

async function requestWriting(
  book: Book,
  kind: "summary" | "blog",
  markdown: string,
  stage: "notes" | "final",
  signal: AbortSignal,
  onText?: (text: string) => void,
) {
  const endpoint = kind === "summary" ? "summarize-book" : "generate-blog";
  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${endpoint}`,
    {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
      },
      body: JSON.stringify({
        title: book.title,
        author: book.author,
        markdown,
        stage,
      }),
    },
  );
  if (!response.ok || !response.body) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.error || "글을 생성하지 못했습니다.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]" && content.trim()) return content;
        if (payload === "[DONE]") throw new Error("완성된 본문이 없습니다.");
        const event = JSON.parse(payload);
        if (event.error)
          throw new Error(event.error.message || "글 생성이 중단되었습니다.");
        const finish = event.choices?.[0]?.finish_reason;
        if (finish && finish !== "stop")
          throw new Error(
            "AI가 글을 끝까지 작성하지 못했습니다. 다시 시도해 주세요.",
          );
        const delta = event.choices?.[0]?.delta?.content;
        if (typeof delta === "string" && delta) {
          content += delta;
          onText?.(content);
        }
      }
      if (done)
        throw new Error("응답이 중간에 끊겼습니다. 다시 시도해 주세요.");
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Each request also fits the older deployed functions during a rolling update.
export const legacyInputLimit = { summary: 6000, blog: 8000 } as const;

function splitNote(text: string, limit: number) {
  const sections: string[] = [];
  for (let start = 0; start < text.length; ) {
    let end = Math.min(start + limit, text.length);
    if (end < text.length) {
      const window = text.slice(start, end);
      const lastBreak = Math.max(
        window.lastIndexOf("\n"),
        window.lastIndexOf(" "),
      );
      if (lastBreak >= limit / 2) end = start + lastBreak + 1;
      else if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    }
    sections.push(text.slice(start, end));
    start = end;
  }
  return sections;
}

export async function streamWriting(
  book: Book,
  kind: "summary" | "blog",
  onText: (text: string) => void,
  onProgress?: (message: string) => void,
) {
  const controller = new AbortController();
  let source = book.markdown;
  if (!source.trim()) throw new Error("읽을 본문이 없습니다.");
  // Older blog functions read only the markdown field and truncate it at 8,000 characters.
  const brief = kind === "blog" ? `작성 요청: ${blogLengthGuidance}\n\n독서 노트:\n` : "";
  const finalInputLimit = legacyInputLimit[kind] - brief.length;
  let pass = 0;
  try {
    while (source.length > finalInputLimit) {
      const sections = splitNote(source, legacyInputLimit.summary).filter(
        (section) => section.trim(),
      );
      const notes: string[] = [];
      const label = pass === 0 ? "원문 읽는 중" : "구간별 메모 종합 중";
      onProgress?.(`${label} (0/${sections.length})`);
      // Bound simultaneous model calls and retain document order even if a later call finishes first.
      for (let i = 0; i < sections.length; i += 2) {
        const batch = await Promise.all(
          sections
            .slice(i, i + 2)
            .map((section) =>
              requestWriting(
                book,
                "summary",
                section,
                "notes",
                controller.signal,
              ),
            ),
        );
        notes.push(...batch);
        onProgress?.(`${label} (${notes.length}/${sections.length})`);
      }
      const combined = notes.join("\n\n");
      if (!combined.trim() || combined.length >= source.length)
        throw new Error(
          "구간별 메모를 종합하지 못했습니다. 다시 시도해 주세요.",
        );
      source = combined;
      pass++;
    }
    onProgress?.(
      kind === "summary"
        ? "전체 원문 요약 작성 중"
        : "전체 원문으로 블로그 작성 중",
    );
    return await requestWriting(
      book,
      kind,
      brief + source,
      "final",
      controller.signal,
      onText,
    );
  } finally {
    controller.abort();
  }
}
