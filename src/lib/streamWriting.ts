import type { Book } from "@/types/book";

export async function streamWriting(
  book: Book,
  kind: "summary" | "blog",
  onText: (text: string) => void,
) {
  const endpoint = kind === "summary" ? "summarize-book" : "generate-blog";
  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${endpoint}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
      },
      body: JSON.stringify({
        title: book.title,
        author: book.author,
        markdown: book.markdown,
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
        const delta = event.choices?.[0]?.delta?.content;
        if (typeof delta === "string" && delta) {
          content += delta;
          onText(content);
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
