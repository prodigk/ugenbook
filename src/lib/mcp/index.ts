import { auth, defineMcp } from "@lovable.dev/mcp-js";
import searchBooksTool from "./tools/search-books";
import getBookTool from "./tools/get-book";
import listCategoriesTool from "./tools/list-categories";
import updateBookTool from "./tools/update-book";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";
const version = "0.1.2";

export default defineMcp({
  name: "bookreview-sync",
  title: "BookReview Sync",
  version,
  instructions:
    "Use search_books to find UGEN 책장 books by title, author, status, or category. Use get_book for the full markdown reading note. Both return bookcover, the cover image URL or null. Use list_categories for categories and update_book_metadata to change author, status, category, read date, tags, or visibility.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    resourceName: `BookReview Sync v${version}`,
    resourceDocumentation: "https://ugenbook.vercel.app/mcp",
    acceptedAudiences: "authenticated",
  }),
  tools: [searchBooksTool, getBookTool, listCategoriesTool, updateBookTool],
});
