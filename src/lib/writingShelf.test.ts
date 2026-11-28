import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getOrCreateWriting,
  kinds,
  listWriting,
  readWriting,
} from "./writingShelf";
import { streamWriting } from "./streamWriting";
import type { Book } from "@/types/book";

const book: Book = {
  id: "one",
  title: "기록하는 마음",
  author: "김서연",
  markdown: "독서 기록",
  bookcover: "",
  category: "문학",
  status: "완료",
  tags: [],
  fileName: "one.md",
  createdAt: "",
  updatedAt: "",
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("saved writing", () => {
  it("keeps one exact snapshot per book and format across subsequent actions", async () => {
    const generate = vi.fn(async () => "  본문\n");
    for (const kind of kinds) {
      const [first, second] = await Promise.all([
        getOrCreateWriting(null, book, kind, generate),
        getOrCreateWriting(null, book, kind, generate),
      ]);
      expect(first).toEqual(second);
      expect(
        await getOrCreateWriting(
          null,
          { ...book, title: "수정본" },
          kind,
          generate,
        ),
      ).toEqual(first);
      expect((await readWriting(null, book.id, kind))?.content).toBe(
        "  본문\n",
      );
    }
    expect(generate).toHaveBeenCalledTimes(4);
    expect((await listWriting(null)).items).toHaveLength(4);
  });

  it("allows a new attempt after a truncated AI stream and never archives the partial", async () => {
    const delta = 'data: {"choices":[{"delta":{"content":"읽는 중"}}]}\r\n';
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(delta))
      .mockResolvedValueOnce(new Response(delta + "data: [DONE]"));
    vi.stubGlobal("fetch", fetch);
    const generate = () => streamWriting(book, "summary", vi.fn());
    await expect(
      getOrCreateWriting(null, book, "summary", generate),
    ).rejects.toThrow("중간에");
    expect((await listWriting(null)).items).toEqual([]);
    expect(
      (await getOrCreateWriting(null, book, "summary", generate)).content,
    ).toBe("읽는 중");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reports a storage failure without claiming success", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("quota");
    });
    await expect(
      getOrCreateWriting(null, book, "brunch", async () => "본문"),
    ).rejects.toThrow("quota");
    expect(await readWriting(null, book.id, "brunch")).toBeNull();
  });
});

it("keeps pending account entries private and syncs the original copy once the table is available", async () => {
  const { supabase } = await import("@/integrations/supabase/client");
  let available = false;
  const rows: Record<string, unknown>[] = [];
  const client = {
    select: () => client,
    eq: () => client,
    order: () => client,
    maybeSingle: async () => ({
      data: null,
      error: available ? null : { code: "PGRST205" },
    }),
    range: async () => ({
      data: rows,
      error: available ? null : { code: "PGRST205" },
    }),
    insert: (entry: Record<string, unknown>) => ({
      select: () => ({
        single: async () => {
          if (!available) return { data: null, error: { code: "PGRST205" } };
          rows.push(entry);
          return { data: entry, error: null };
        },
      }),
    }),
  };
  vi.spyOn(supabase, "from").mockReturnValue(
    client as unknown as ReturnType<typeof supabase.from>,
  );
  const generate = vi.fn(async () => "기존 본문");
  const saved = await getOrCreateWriting("alice", book, "blog", generate);
  expect(await getOrCreateWriting("alice", book, "blog", generate)).toEqual(
    saved,
  );
  expect(generate).toHaveBeenCalledTimes(1);
  expect((await listWriting("alice")).deviceOnly).toBe(true);
  expect((await listWriting("bob")).items).toHaveLength(0);
  expect((await listWriting(null)).items).toHaveLength(0);
  available = true;
  expect((await listWriting("alice")).deviceOnly).toBe(false);
  expect((await listWriting("alice")).items).toHaveLength(1);
  expect(rows).toEqual([{ ...saved, user_id: "alice" }]);
  expect(localStorage.length).toBe(0);
});

it.each(["summary", "blog"] as const)(
  "upgrades a legacy %s only after a complete replacement is ready",
  async (kind) => {
    const old = {
      book_id: book.id,
      kind,
      title: book.title,
      author: book.author,
      content: "이전 저장본",
      created_at: "2026-10-01",
    };
    localStorage.setItem(
      `ugenbook:writing-shelf:v1:${book.id}:${kind}`,
      JSON.stringify(old),
    );
    const source = { ...book, markdown: "긴".repeat(8001) };
    const generate = vi
      .fn()
      .mockRejectedValueOnce(new Error("중단"))
      .mockResolvedValue("전체 원문 결과");
    await expect(
      getOrCreateWriting(null, source, kind, generate),
    ).rejects.toThrow("중단");
    expect((await readWriting(null, book.id, kind))?.content).toBe(old.content);
    const updated = await getOrCreateWriting(null, source, kind, generate);
    expect(updated.content).toBe("전체 원문 결과");
    expect(await getOrCreateWriting(null, source, kind, generate)).toEqual(
      updated,
    );
    expect(generate).toHaveBeenCalledTimes(2);
    expect((await listWriting(null)).items).toHaveLength(1);
  },
);
