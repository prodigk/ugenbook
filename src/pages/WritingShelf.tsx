import { useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Copy,
  Library,
  Search,
} from "lucide-react";
import { Header } from "@/components/Header";
import { WritingBody } from "@/components/WritingBody";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { copyToClipboard } from "@/lib/blogExport";
import {
  entryPath,
  kinds,
  kindLabels,
  listWriting,
  readWriting,
  shelfChanged,
} from "@/lib/writingShelf";

const dates = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "short",
  day: "numeric",
});
const formatDate = (value: string) => dates.format(new Date(value));
const normalize = (value: string) =>
  value.normalize("NFC").trim().toLowerCase();

function ShelfList() {
  const { user, loading } = useAuth();
  const owner = user?.id ?? null;
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const kind = params.get("kind") ?? "";
  const list = useQuery({
    queryKey: ["writing-shelf", owner],
    queryFn: () => listWriting(owner),
    enabled: !loading,
    retry: false,
  });
  const { refetch } = list;
  useEffect(() => {
    if (loading) return;
    const refresh = () => {
      void refetch();
    };
    window.addEventListener(shelfChanged, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(shelfChanged, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [owner, loading, refetch]);

  function filter(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }
  const items = list.data?.items ?? [];
  const filtered = items.filter(
    (item) =>
      (!kind || item.kind === kind) &&
      normalize(`${item.title} ${item.author}`).includes(normalize(query)),
  );
  const search = params.size ? "?" + params.toString() : "";
  return (
    <>
      <div className="favorites-heading">
        <div>
          <h1>AI 요약 책장</h1>
          <p>
            {!loading && list.isSuccess && (
              <>
                저장한 글 <strong>{items.length}</strong>편 ·{" "}
              </>
            )}
            {user
              ? list.data?.deviceOnly
                ? "이 브라우저에 임시 저장 · 계정 동기화 대기"
                : "내 계정에 저장"
              : "이 브라우저에 저장"}
          </p>
        </div>
        <Library size={38} strokeWidth={1.2} />
      </div>
      {loading || list.isPending ? (
        <p role="status" className="py-12 text-center">
          저장한 글을 불러오는 중…
        </p>
      ) : list.isError ? (
        <ShelfError retry={() => void refetch()} />
      ) : items.length === 0 ? (
        <div className="favorites-empty">
          <h2>아직 저장한 글이 없습니다.</h2>
          <p>
            도서 상세에서 AI 글을 만들거나 블로그용 글을 복사하면 여기에
            모입니다.
          </p>
          <Button asChild>
            <Link to="/">책장 둘러보기</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-5">
            <div className="catalog-search">
              <Search size={18} />
              <Input
                aria-label="저장한 글 검색"
                placeholder="책 제목 또는 저자 검색"
                value={query}
                onChange={(e) => filter("q", e.target.value)}
              />
            </div>
            <select
              aria-label="글 종류"
              value={kind}
              onChange={(e) => filter("kind", e.target.value)}
              className="h-10 rounded-md border bg-background pl-3 text-sm"
            >
              <option value="">모든 글 종류</option>
              {kinds.map((value) => (
                <option key={value} value={value}>
                  {kindLabels[value]}
                </option>
              ))}
            </select>
          </div>
          {filtered.length ? (
            <ul className="divide-y border-b">
              {filtered.map((item) => (
                <li key={entryPath(item)}>
                  <Link
                    to={entryPath(item) + search}
                    className="shelf-row group"
                  >
                    <span className="shelf-kind">{kindLabels[item.kind]}</span>
                    <div className="min-w-0">
                      <h2 className="break-words font-serif text-lg font-medium group-hover:underline">
                        {item.title}
                      </h2>
                      <span className="text-sm text-muted-foreground">
                        {item.author}
                      </span>
                    </div>
                    <time className="shelf-date" dateTime={item.created_at}>
                      {formatDate(item.created_at)}
                    </time>
                    <ArrowRight className="shelf-arrow" size={17} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="favorites-empty">
              <h2>조건에 맞는 글이 없습니다.</h2>
              <Button
                variant="outline"
                onClick={() => setParams({}, { replace: true })}
              >
                필터 초기화
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function ShelfError({ retry }: { retry: () => void }) {
  return (
    <div className="favorites-empty" role="alert">
      <p>저장한 글을 불러오지 못했습니다.</p>
      <Button variant="outline" onClick={retry}>
        다시 시도
      </Button>
    </div>
  );
}

function ShelfReader({ bookId, kind }: { bookId: string; kind: string }) {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const owner = user?.id ?? null;
  const validKind = kinds.find((value) => value === kind);
  const entry = useQuery({
    queryKey: ["writing-entry", owner, bookId, kind],
    queryFn: () => (validKind ? readWriting(owner, bookId, validKind) : null),
    enabled: !loading,
    retry: false,
  });
  const item = entry.data;
  return (
    <div className="mx-auto max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-6">
        <Link to={{ pathname: "/ai-shelf", search: params.toString() }}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          AI 요약 책장
        </Link>
      </Button>
      {loading || entry.isPending ? (
        <p role="status">글을 불러오는 중…</p>
      ) : entry.isError ? (
        <ShelfError retry={() => void entry.refetch()} />
      ) : !item ? (
        <h1 className="py-12 text-center">
          이 책장에서 글을 찾을 수 없습니다.
        </h1>
      ) : (
        <article className="reading-paper">
          <header className="mb-8 border-b pb-6">
            <span className="shelf-kind">{kindLabels[item.kind]}</span>
            <h1 className="my-4 break-words font-serif text-3xl leading-tight sm:text-4xl">
              {item.title}
            </h1>
            <p className="text-sm text-muted-foreground">
              {item.author} ·{" "}
              <time dateTime={item.created_at}>
                {formatDate(item.created_at)} 저장
              </time>
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={async () => {
                  const ok = await copyToClipboard(item.content);
                  toast({
                    title: ok
                      ? "본문을 복사했습니다."
                      : "클립보드 권한을 확인해 주세요.",
                  });
                }}
              >
                <Copy className="mr-2 h-4 w-4" />
                {item.kind === "naver" ? "HTML 복사" : "본문 복사"}
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to={`/book/${item.book_id}`}>
                  <BookOpen className="mr-2 h-4 w-4" />
                  도서 상세
                </Link>
              </Button>
            </div>
          </header>
          <WritingBody kind={item.kind} content={item.content} />
        </article>
      )}
    </div>
  );
}

export default function WritingShelf() {
  const { bookId, kind } = useParams();
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container likes-main">
        {bookId && kind ? (
          <ShelfReader bookId={bookId} kind={kind} />
        ) : (
          <ShelfList />
        )}
      </main>
    </div>
  );
}
