import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { withBookcover } from "../bookcover";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "update_book_metadata",
  title: "Update book metadata",
  description:
    "Update one book's author, status, category, read date, publication date, tags, or visibility. Only supplied fields change. Only the library owner can do this.",
  inputSchema: {
    id: z.string().trim().describe("Book id (uuid)."),
    author: z.string().trim().min(1).optional().describe("New author name."),
    status: z.enum(["작성중", "완료", "대기"]).optional().describe("New writing status."),
    category: z.string().trim().optional().describe("New category name."),
    read_date: z.string().trim().optional().describe("Read date as YYYY-MM-DD."),
    publication_date: z.string().date().nullable().optional().describe("Publication date of this edition as YYYY-MM-DD. Omit if unknown, send null to clear."),
    only_if_missing: z.boolean().optional().describe("For backfills, set true to save only a publication_date and only if it is still missing."),
    tags: z.array(z.string()).optional().describe("Replacement tag list."),
    is_hidden: z.boolean().optional().describe("Hide the book from the public library."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ id, author, status, category, read_date, publication_date, only_if_missing, tags, is_hidden }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const fields: Record<string, unknown> = {};
    if (author !== undefined) fields.author = author.normalize("NFC");
    if (status !== undefined) fields.status = status;
    if (category !== undefined) fields.category = category.normalize("NFC");
    if (read_date !== undefined) fields.read_date = read_date;
    if (publication_date !== undefined) fields.publication_date = publication_date;
    if (tags !== undefined) fields.tags = tags.map((t) => t.normalize("NFC"));
    if (is_hidden !== undefined) fields.is_hidden = is_hidden;

    if (only_if_missing && (!publication_date || Object.keys(fields).length !== 1)) {
      return { content: [{ type: "text", text: "With only_if_missing, provide only id and a non-null publication_date." }], isError: true };
    }
    if (Object.keys(fields).length === 0) {
      return { content: [{ type: "text", text: "No fields to update." }], isError: true };
    }

    const supabase = supabaseForUser(ctx);
    let update = supabase.from("books").update(fields).eq("id", id);
    if (only_if_missing) update = update.is("publication_date", null);
    const { data, error } = await update
      .select("id,title,author,bookcover,category,status,tags,read_date,publication_date,is_hidden");
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data || data.length === 0) {
      const reason = only_if_missing ? "The date may already be set. " : "";
      return { content: [{ type: "text", text: `No book updated. ${reason}Check the id and your permissions.` }], isError: true };
    }
    const book = withBookcover(data[0]);
    return {
      content: [{ type: "text", text: JSON.stringify(book) }],
      structuredContent: { book },
    };
  },
});
