import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { WritingBody } from "./WritingBody";

afterEach(cleanup);
it("shows the saved Naver article while keeping active HTML and supplied attributes out of the preview", () => {
  const { container } = render(
    <WritingBody
      kind="naver"
      content={
        '<div style="display:none"><h2>독서 기록</h2><br/><a href="https://example.com">본문</a><hr/><iframe></iframe></div>'
      }
    />,
  );
  expect(screen.getByRole("heading", { name: "독서 기록" })).toBeVisible();
  expect(screen.getByText("본문")).toBeVisible();
  expect(container.querySelector("iframe, a, [style]")).toBeNull();
});
