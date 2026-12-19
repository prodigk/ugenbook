// Markdown imports may store a missing cover as an empty string.
export function withBookcover<T extends { bookcover: string | null }>(book: T) {
  return { ...book, bookcover: book.bookcover?.trim() || null };
}
