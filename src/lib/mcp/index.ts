import { auth, defineMcp } from "@lovable.dev/mcp-js";
import searchBooksTool from "./tools/search-books";
import getBookTool from "./tools/get-book";
import listCategoriesTool from "./tools/list-categories";
import updateBookTool from "./tools/update-book";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";
const version = "0.1.3";

export default defineMcp({
  name: "bookreview-sync",
  title: "BookReview Sync",
  version,
  instructions:
    "Use search_books to find UGEN 책장 books and get_book for the full markdown reading note. Both return bookcover and publication_date. Use list_categories for categories and update_book_metadata for metadata edits. To fill missing dates, search with missing_publication_date=true, then update by id with only_if_missing=true and the verified edition's publication_date (YYYY-MM-DD). Skip uncertain dates. Continue with after_id set to the last id returned, including skipped books. Keep read_date separate.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    resourceName: `BookReview Sync v${version}`,
    resourceDocumentation: "https://ugenbook.vercel.app/mcp",
    acceptedAudiences: "authenticated",
  }),
  tools: [searchBooksTool, getBookTool, listCategoriesTool, updateBookTool],
});
