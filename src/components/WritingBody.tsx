import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { createElement, type PropsWithChildren } from "react";
import type { WritingKind } from "@/lib/writingShelf";

const articleTags = [
  "div",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "p",
  "br",
  "hr",
  "b",
  "i",
  "strong",
  "em",
  "mark",
  "blockquote",
  "li",
  "ul",
  "ol",
  "pre",
  "code",
  "table",
  "thead",
  "tbody",
  "tr",
  "td",
  "th",
  "a",
];

// Render only the text structure, without attributes from the exported HTML.
const previewComponents = Object.fromEntries(
  articleTags.map((tag) => [
    tag,
    ({ children }: PropsWithChildren) =>
      createElement(tag === "a" ? "span" : tag, null, children),
  ]),
);

export function WritingBody({
  kind,
  content,
}: {
  kind: WritingKind;
  content: string;
}) {
  return (
    <div className="prose prose-sm sm:prose-base dark:prose-invert max-w-none break-words">
      {kind === "brunch" ? (
        <div className="whitespace-pre-wrap">{content}</div>
      ) : kind === "naver" ? (
        <ReactMarkdown
          rehypePlugins={[rehypeRaw]}
          components={previewComponents}
          allowedElements={articleTags}
        >
          {content}
        </ReactMarkdown>
      ) : (
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
      )}
    </div>
  );
}
