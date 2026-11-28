import { z } from "zod";
import { legacyInputLimit } from "./streamWriting";
import { supabase as typedSupabase } from "@/integrations/supabase/client";
// shelf_entries is not in the generated schema types; query it untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const supabase = typedSupabase as any;
import type { Book } from "@/types/book";

export const kinds = ["summary", "blog", "naver", "brunch"] as const;
export type WritingKind = (typeof kinds)[number];
export const kindLabels: Record<WritingKind, string> = {
  summary: "AI요약",
  blog: "AI블로그",
  naver: "네이버 블로그",
  brunch: "브런치",
};
const metaSchema = z.object({
  book_id: z.string(),
  kind: z.enum(kinds),
  title: z.string(),
  author: z.string(),
  created_at: z.string(),
});
const entrySchema = metaSchema.extend({
  content: z.string().min(1),
  full_source: z.boolean().default(false),
});
export type ShelfItem = z.infer<typeof metaSchema>;
export type ShelfEntry = z.infer<typeof entrySchema>;
export type ShelfOwner = string | null;
const prefix = "ugenbook:writing-shelf:v1:";
export const shelfChanged = "ugenbook:writing-shelf-changed";
const localPrefix = (owner: ShelfOwner) =>
  owner ? `ugenbook:pending-writing:v1:${owner}:` : prefix;
const localKey = (owner: ShelfOwner, bookId: string, kind: WritingKind) =>
  localPrefix(owner) + bookId + ":" + kind;

function localEntries(owner: ShelfOwner) {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(localPrefix(owner)))
    .map((key) => entrySchema.parse(JSON.parse(localStorage.getItem(key)!)));
}

function readLocal(owner: ShelfOwner, bookId: string, kind: WritingKind) {
  const raw = localStorage.getItem(localKey(owner, bookId, kind));
  return raw === null ? null : entrySchema.parse(JSON.parse(raw));
}

function saveLocal(owner: ShelfOwner, entry: ShelfEntry) {
  const first = readLocal(owner, entry.book_id, entry.kind);
  if (first && (first.full_source || !entry.full_source)) return first;
  localStorage.setItem(
    localKey(owner, entry.book_id, entry.kind),
    JSON.stringify(entry),
  );
  return entry;
}

export const entryPath = (item: Pick<ShelfItem, "book_id" | "kind">) =>
  `/ai-shelf/${encodeURIComponent(item.book_id)}/${item.kind}`;

async function remoteEntry(owner: string, bookId: string, kind: WritingKind) {
  const { data, error } = await supabase
    .from("shelf_entries")
    .select("*")
    .eq("user_id", owner)
    .eq("book_id", bookId)
    .eq("kind", kind)
    .maybeSingle();
  if (error) throw error;
  return data ? entrySchema.parse(data) : null;
}

async function saveRemote(owner: string, entry: ShelfEntry) {
  const fields = {
    title: entry.title,
    author: entry.author,
    content: entry.content,
    created_at: entry.created_at,
    ...(entry.full_source ? { full_source: true } : {}),
  };
  const { data, error } = await supabase
    .from("shelf_entries")
    .insert({
      ...fields,
      user_id: owner,
      book_id: entry.book_id,
      kind: entry.kind,
    })
    .select("*")
    .single();
  if (error?.code === "23505") {
    if (entry.full_source) {
      const upgraded = await supabase
        .from("shelf_entries")
        .update(fields)
        .eq("user_id", owner)
        .eq("book_id", entry.book_id)
        .eq("kind", entry.kind)
        .eq("full_source", false)
        .select("*")
        .maybeSingle();
      if (upgraded.error) throw upgraded.error;
      if (upgraded.data) return entrySchema.parse(upgraded.data);
    }
    const first = await remoteEntry(owner, entry.book_id, entry.kind);
    if (first && (!entry.full_source || first.full_source)) return first;
  }
  if (error) throw error;
  return entrySchema.parse(data);
}

function missingTable(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "PGRST205"
  );
}

// A frontend deployment can precede either shelf migration.
function pendingMigration(error: unknown) {
  if (missingTable(error)) return true;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "PGRST204" || error.code === "42703") &&
    "message" in error &&
    String(error.message).includes("full_source")
  );
}

export async function listWriting(owner: ShelfOwner) {
  const local = localEntries(owner);
  const deviceList = () => ({
    deviceOnly: true,
    items: local
      .map((item) => metaSchema.parse(item))
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
  });
  if (!owner) return deviceList();
  const items: ShelfItem[] = [];
  const pageSize = 200;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("shelf_entries")
      .select("book_id,kind,title,author,created_at")
      .eq("user_id", owner)
      .order("created_at", { ascending: false })
      .order("book_id")
      .order("kind")
      .range(offset, offset + pageSize - 1);
    if (missingTable(error)) return deviceList();
    if (error) throw error;
    items.push(...metaSchema.array().parse(data));
    if (data.length < pageSize) break;
  }
  const byPath = new Map(items.map((item) => [entryPath(item), item]));
  let pendingSync = false;
  for (const entry of local) {
    const path = entryPath(entry);
    if (!byPath.has(path) || entry.full_source) {
      try {
        byPath.set(path, metaSchema.parse(await saveRemote(owner, entry)));
      } catch (error) {
        if (pendingMigration(error)) {
          byPath.set(path, metaSchema.parse(entry));
          pendingSync = true;
          continue;
        }
        // A book may have been hidden or deleted before its first sync.
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          (error.code === "42501" || error.code === "23503")
        )
          continue;
        throw error;
      }
    }
    localStorage.removeItem(localKey(owner, entry.book_id, entry.kind));
  }
  return {
    deviceOnly: pendingSync,
    items: [...byPath.values()].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    ),
  };
}

export async function readWriting(
  owner: ShelfOwner,
  bookId: string,
  kind: WritingKind,
) {
  const local = readLocal(owner, bookId, kind);
  if (!owner) return local;
  try {
    const remote = await remoteEntry(owner, bookId, kind);
    if (!local) return remote;
    const canonical =
      remote && (remote.full_source || !local.full_source)
        ? remote
        : await saveRemote(owner, local);
    localStorage.removeItem(localKey(owner, bookId, kind));
    return canonical;
  } catch (error) {
    if (pendingMigration(error)) return local;
    throw error;
  }
}

const pending = new Map<string, Promise<ShelfEntry>>();

export function getOrCreateWriting(
  owner: ShelfOwner,
  book: Book,
  kind: WritingKind,
  generate: () => Promise<string>,
) {
  const key = JSON.stringify([owner, book.id, kind]);
  const active = pending.get(key);
  if (active) return active;

  async function run() {
    const saved = await readWriting(owner, book.id, kind);
    const ai = kind === "summary" || kind === "blog";
    if (
      saved &&
      (!ai ||
        saved.full_source ||
        book.markdown.length <= legacyInputLimit[kind])
    )
      return saved;
    const content = await generate();
    if (!content.trim()) throw new Error("완성된 본문이 없습니다.");
    const entry = {
      book_id: book.id,
      kind,
      title: book.title,
      author: book.author,
      content,
      created_at: new Date().toISOString(),
      full_source: ai,
    };
    let result: ShelfEntry;
    if (owner) {
      try {
        result = await saveRemote(owner, entry);
      } catch (error) {
        if (!pendingMigration(error)) throw error;
        result = saveLocal(owner, entry);
      }
    } else {
      result = saveLocal(null, entry);
    }
    window.dispatchEvent(new Event(shelfChanged));
    return result;
  }

  const operation = navigator.locks
    ? navigator.locks.request(prefix + key, run)
    : run();
  const task = operation.finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
