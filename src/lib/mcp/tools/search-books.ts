import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { withBookcover } from "../bookcover";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "search_books",
  title: "Search books",
  description:
    "Search by title or author and filter by status, category or missing publication date. Returns metadata including bookcover (cover URL or null) and publication_date (YYYY-MM-DD or null). Use get_book for the full reading note.",
  inputSchema: {
    query: z.string().trim().optional().describe("Text matched against title and author."),
    status: z.enum(["작성중", "완료", "대기"]).optional().describe("Filter by writing status."),
    category: z.string().trim().optional().describe("Filter by category name."),
    missing_publication_date: z.boolean().optional().describe("If true, return only books without a publication date, ordered by id."),
    after_id: z.string().uuid().optional().describe("With missing_publication_date=true, continue after the previous page's last book id, even if dates were filled in."),
    limit: z.number().int().optional().describe("Max rows to return (default 20, max 100)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ query, status, category, missing_publication_date, after_id, limit }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    if (after_id && !missing_publication_date) {
      return { content: [{ type: "text", text: "after_id requires missing_publication_date=true." }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let q = supabase
      .from("books")
      .select("id,title,author,bookcover,category,status,tags,read_date,publication_date,updated_at,is_hidden")
      .limit(Math.min(Math.max(limit ?? 20, 1), 100));

    if (missing_publication_date) {
      q = q.is("publication_date", null).order("id");
      if (after_id) q = q.gt("id", after_id);
    } else {
      q = q.order("updated_at", { ascending: false });
    }
    if (status) q = q.eq("status", status);
    if (category) q = q.eq("category", category);
    if (query) {
      const term = query.normalize("NFC").replace(/[%,]/g, " ").trim();
      if (term) q = q.or(`title.ilike.%${term}%,author.ilike.%${term}%`);
    }

    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    const books = data.map(withBookcover);
    return {
      content: [{ type: "text", text: JSON.stringify(books) }],
      structuredContent: { books },
    };
  },
});
