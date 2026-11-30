import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { BlogExportButtons } from "./BlogExportButtons";
import { kinds } from "@/lib/writingShelf";
import type { Book } from "@/types/book";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: null, loading: false }),
}));

it("only shows the two AI actions on book detail while retaining saved export formats", () => {
  const book: Book = {
    id: "book",
    title: "독서 기록",
    author: "저자",
    bookcover: "",
    category: "문학",
    status: "완료",
    tags: [],
    markdown: "본문",
    fileName: "book.md",
    createdAt: "",
    updatedAt: "",
  };
  render(
    <MemoryRouter>
      <BlogExportButtons book={book} />
    </MemoryRouter>,
  );
  expect(
    screen.getAllByRole("button").map((button) => button.textContent),
  ).toEqual(["AI요약", "AI블로그"]);
  expect(kinds).toContain("naver");
  expect(kinds).toContain("brunch");
});
