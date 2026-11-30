import { afterEach, expect, it, vi } from "vitest";
import type { Book } from "@/types/book";
import { streamWriting } from "./streamWriting";
import { toBrunchText, toNaverHtml } from "./blogExport";

const book: Book = {
  id: "whole-book",
  title: "독서 기록",
  author: "저자",
  bookcover: "",
  category: "문학",
  status: "완료",
  tags: [],
  markdown: "",
  fileName: "test.md",
  createdAt: "",
  updatedAt: "",
};
afterEach(() => vi.unstubAllGlobals());

function response(text: string, finish = "stop") {
  const event = {
    choices: [{ delta: { content: text }, finish_reason: finish }],
  };
  return new Response(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`);
}

it.each(["summary", "blog"] as const)(
  "reads every section and reduces all notes in order for %s",
  async (kind) => {
    const markers = Array.from({ length: 16 }, (_, i) => `【${i}】`);
    const blocks = markers.map((marker) => marker.padStart(6000, "원"));
    const markdown = blocks.join("");
    const firstPass: string[] = [];
    let final = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body));
        const input = body.markdown as string;
        const found = input.match(/【\d+】/g) ?? [];
        if (body.stage === "notes") {
          expect(url.endsWith("/summarize-book")).toBe(true);
          expect(input.length).toBeLessThanOrEqual(6000);
          if (input.includes("원")) {
            firstPass.push(input);
            return response(found.join(" ").padEnd(670, "메"));
          }
          return response(found.join(" "));
        }
        expect(
          url.endsWith(
            kind === "summary" ? "/summarize-book" : "/generate-blog",
          ),
        ).toBe(true);
        final = input;
        return response("완성된 글");
      }),
    );
    const onText = vi.fn();
    const progress = vi.fn();
    expect(
      await streamWriting({ ...book, markdown }, kind, onText, progress),
    ).toBe("완성된 글");
    expect(firstPass.join("")).toBe(markdown);
    expect(
      progress.mock.calls.some(([message]) => message.includes("메모 종합")),
    ).toBe(true);
    expect(final.match(/【\d+】/g)).toEqual(markers);
    expect(onText.mock.calls).toEqual([["완성된 글"]]);
  },
);

it("retains the full final paragraph and Unicode characters at chunk boundaries", async () => {
  const markdown =
    "가".repeat(5999) + "🌿\n\n마지막 장에서 앞의 주장을 수정한다.";
  const received: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      const { stage, markdown: input } = JSON.parse(init.body);
      if (stage === "notes") received.push(input);
      return response("메모");
    }),
  );
  await streamWriting({ ...book, markdown }, "summary", vi.fn());
  expect(received.join("")).toBe(markdown);
  expect(received[1].startsWith("🌿")).toBe(true);
  expect(toNaverHtml({ ...book, markdown })).toContain(
    "마지막 장에서 앞의 주장을 수정한다.",
  );
  expect(toBrunchText({ ...book, markdown })).toContain(
    "마지막 장에서 앞의 주장을 수정한다.",
  );
});

it("never synthesizes a final article after an incomplete section", async () => {
  const stages: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      const { stage, markdown } = JSON.parse(init.body);
      stages.push(stage);
      return response("메모", markdown.includes("끝") ? "length" : "stop");
    }),
  );
  const onText = vi.fn();
  await expect(
    streamWriting(
      { ...book, markdown: "가".repeat(9000) + "끝" },
      "blog",
      onText,
    ),
  ).rejects.toThrow("끝까지");
  expect(stages).toEqual(["notes", "notes"]);
  expect(onText).not.toHaveBeenCalled();
});

it("reserves room for the blog length brief without losing the end of an 8,000-character note", async () => {
  const markdown = "원".repeat(7998) + "결론";
  const sections: string[] = [];
  let final = "";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body);
      if (body.stage === "notes") {
        sections.push(body.markdown);
        return response(body.markdown.includes("결론") ? "결론" : "도입");
      }
      final = body.markdown;
      return response("완성된 글");
    }),
  );
  await streamWriting({ ...book, markdown }, "blog", vi.fn());
  expect(sections.join("")).toBe(markdown);
  expect(final).toContain("2,500자");
  expect(final).toContain("결론");
  expect(final.length).toBeLessThanOrEqual(8000);
});
