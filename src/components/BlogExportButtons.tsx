import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, ExternalLink, Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { toNaverHtml, toBrunchText, copyToClipboard } from "@/lib/blogExport";
import {
  entryPath,
  getOrCreateWriting,
  kindLabels,
  type ShelfEntry,
  type WritingKind,
} from "@/lib/writingShelf";
import { streamWriting } from "@/lib/streamWriting";
import { WritingBody } from "./WritingBody";
import { useAuth } from "@/contexts/AuthContext";
import type { Book } from "@/types/book";

// Only the book-detail actions are limited. All four formats remain readable on the shelf.
const detailActions: readonly WritingKind[] = ["summary", "blog"];

// Start the clipboard write inside the click gesture, including when an account read is pending.
async function copyEntry(task: Promise<ShelfEntry>) {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      const blob = task.then(
        ({ content }) => new Blob([content], { type: "text/plain" }),
      );
      void blob.catch(() => {}); // A denied write may never consume this promise.
      await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": blob }),
      ]);
      return true;
    }
    return copyToClipboard((await task).content);
  } catch {
    return false;
  }
}

export function BlogExportButtons({ book }: { book: Book }) {
  const { user, loading } = useAuth();
  const [busy, setBusy] = useState<WritingKind | null>(null);
  const [preview, setPreview] = useState<WritingKind | null>(null);
  const [content, setContent] = useState("");
  const [saved, setSaved] = useState<ShelfEntry | null>(null);
  const [progress, setProgress] = useState("");
  const [failure, setFailure] = useState("");
  const drafts = useRef<Partial<Record<WritingKind, string>>>({});
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function run(kind: WritingKind) {
    if (busy || loading) return;
    const copying = kind === "naver" || kind === "brunch";
    setBusy(kind);
    setFailure("");
    setProgress("");
    setSaved(null);
    setContent("");
    setPreview(copying ? null : kind);
    try {
      const task = getOrCreateWriting(
        user?.id ?? null,
        book,
        kind,
        async () => {
          const draft = drafts.current[kind];
          if (draft) return draft;
          let text: string;
          if (kind === "naver") text = toNaverHtml(book);
          else if (kind === "brunch") text = toBrunchText(book);
          else
            text = await streamWriting(
              book,
              kind,
              (partial) => {
                if (mounted.current) setContent(partial);
              },
              (message) => {
                if (mounted.current) setProgress(message);
              },
            );
          drafts.current[kind] = text;
          return text;
        },
      );
      const [entry, copied] = await Promise.all([
        task,
        copying ? copyEntry(task) : false,
      ]);
      if (!mounted.current) return;
      delete drafts.current[kind];
      setContent(entry.content);
      setSaved(entry);
      if (copying) {
        if (copied) {
          toast({
            title: `${kindLabels[kind]}용 글을 복사했습니다.`,
            description: "AI 요약 책장에서 다시 열 수 있습니다.",
          });
        } else {
          setPreview(kind);
          toast({
            title: "글은 책장에 저장했습니다.",
            description: "클립보드 권한을 확인한 뒤 다시 복사해 주세요.",
          });
        }
      }
    } catch (error) {
      if (!mounted.current) return;
      const message =
        error instanceof Error
          ? error.message
          : "저장 공간과 연결 상태를 확인해 주세요.";
      setContent(drafts.current[kind] ?? "");
      setFailure(message);
      setPreview(kind);
    } finally {
      if (mounted.current) setBusy(null);
    }
  }

  return (
    <>
      {detailActions.map((kind) => {
        const Icon = kind === "naver" || kind === "brunch" ? Copy : Sparkles;
        return (
          <Button
            key={kind}
            variant="outline"
            size="sm"
            onClick={() => void run(kind)}
            disabled={loading || !!busy}
          >
            {busy === kind ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Icon className="mr-1.5 h-4 w-4" />
            )}
            {kindLabels[kind]}
          </Button>
        );
      })}
      <Dialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      >
        <DialogContent className="flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl flex-col">
          <DialogHeader>
            <DialogTitle>{preview && kindLabels[preview]}</DialogTitle>
            <DialogDescription>{book.title}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto py-3">
            {preview && content && (
              <WritingBody kind={preview} content={content} />
            )}
            {busy && (
              <p
                className="flex items-center gap-2 py-4 text-sm text-muted-foreground"
                role="status"
              >
                <Loader2 className="h-4 w-4 animate-spin" />{" "}
                {progress || "글을 준비하고 있습니다…"}
              </p>
            )}
            {failure && (
              <p role="alert" className="py-3 text-sm text-destructive">
                글을 불러오거나 저장하지 못했습니다. {failure}
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            {failure && preview && (
              <Button variant="outline" onClick={() => void run(preview)}>
                다시 시도
              </Button>
            )}
            {saved && (
              <Button variant="outline" asChild>
                <Link to={entryPath(saved)}>
                  책장에서 열기 <ExternalLink className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            )}
            {!busy && content && (
              <Button
                onClick={async () => {
                  const ok = await copyToClipboard(content);
                  toast({
                    title: ok
                      ? "본문을 복사했습니다."
                      : "클립보드 권한을 확인해 주세요.",
                  });
                }}
              >
                <Copy className="mr-2 h-4 w-4" />
                본문 복사
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
