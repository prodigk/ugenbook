import { supabase } from "@/integrations/supabase/client";

export async function fetchReviewExclusions() {
  const ids = new Set<string>();
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("book_review_exclusions")
      .select("book_id")
      .order("book_id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    for (const row of data) ids.add(row.book_id);
    if (data.length < pageSize) return ids;
  }
}

export async function setReviewExclusion(bookId: string, excluded: boolean) {
  const table = supabase.from("book_review_exclusions");
  const change = excluded
    ? table.insert({ book_id: bookId })
    : table.delete().eq("book_id", bookId);
  const { error } = await change.select("book_id").single();
  if (error) throw error;
}
