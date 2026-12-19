import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Check, X, Pencil } from "lucide-react";
import { Header } from "@/components/Header";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { BlogExportButtons } from "@/components/BlogExportButtons";
import { BookReadingControls } from "@/components/BookReadingControls";
import { ReadingAside } from "@/components/ReadingAside";
import { BookDetailSkeleton } from "@/components/skeletons/BookDetailSkeleton";
import { ReviewExclusionButton } from "@/components/ReviewExclusionButton";
import { FavoriteButton } from "@/components/FavoriteButton";
import { BookActions } from "@/components/BookActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchBookById, updateBookFields } from "@/lib/bookApi";
import { useAuth } from "@/contexts/AuthContext";
import { isAdminEmail } from "@/lib/adminAuth";
import { toast } from "@/hooks/use-toast";
import { shortCodeToBookId } from "@/lib/shareLink";
import type { Book } from "@/types/book";

const BookDetail = () => {
  const { user } = useAuth();
  const { id: routeId, code } = useParams<{ id: string; code: string }>();
  const id = routeId ?? shortCodeToBookId(code ?? "");
  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);

  // Author editing state
  const [editingAuthor, setEditingAuthor] = useState(false);
  const [authorValue, setAuthorValue] = useState("");
  const [savingAuthor, setSavingAuthor] = useState(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setBook(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setBook(null);
    setEditingAuthor(false);
    fetchBookById(id)
      .then((value) => {
        if (!cancelled) setBook(value);
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const startEditingAuthor = () => {
    setAuthorValue(book?.author || "");
    setEditingAuthor(true);
  };

  const handleSaveAuthor = async () => {
    if (!book) return;
    setSavingAuthor(true);
    try {
      await updateBookFields(book.id, { author: authorValue });
      setBook({ ...book, author: authorValue });
      setEditingAuthor(false);
      toast({ title: "작가 정보가 업데이트되었습니다." });
    } catch (e) {
      toast({
        title: "업데이트 실패",
        description: String(e),
        variant: "destructive",
      });
    } finally {
      setSavingAuthor(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <BookDetailSkeleton />
      </div>
    );
  }

  if (!book) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container flex flex-col items-center justify-center py-20">
          <p className="font-serif text-xl text-muted-foreground">
            도서를 찾을 수 없습니다
          </p>
          <Button variant="ghost" asChild className="mt-4">
            <Link to="/">
              <ArrowLeft className="mr-2 h-4 w-4" /> 책장으로 돌아가기
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container detail-main">
        <Button variant="ghost" size="sm" asChild className="detail-back">
          <Link to="/">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> 책장으로 돌아가기
          </Link>
        </Button>

        <div className="detail-hero">
          <div className="detail-cover-panel">
            <div className="detail-cover">
              {book.bookcover ? (
                <img
                  src={book.bookcover}
                  alt={book.title}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-secondary p-4">
                  <span className="text-center font-serif text-lg text-secondary-foreground/70">
                    {book.title}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="detail-information">
            <p className="mono-label">BETWEEN THE PAGES / READING NOTES</p>
            <div className="detail-heading">
              <h1 className="detail-title">{book.title}</h1>
              <div className="detail-heading-actions">
                <ReviewExclusionButton book={book} placement="detail" />
                <FavoriteButton bookId={book.id} title={book.title} subtle />
                <BookActions
                  book={book}
                  onBookChange={setBook}
                  canManage={isAdminEmail(user?.email)}
                />
              </div>
            </div>
            {book.isHidden && (
              <Badge variant="outline" className="mt-1 text-muted-foreground">
                숨김
              </Badge>
            )}
            {isAdminEmail(user?.email) && editingAuthor ? (
              <div className="detail-author flex items-center gap-2">
                <Input
                  aria-label="작가명"
                  value={authorValue}
                  onChange={(e) => setAuthorValue(e.target.value)}
                  placeholder="작가명을 입력하세요"
                  className="h-8 w-48 text-base"
                />
                <Button
                  size="sm"
                  aria-label="작가 정보 저장"
                  onClick={handleSaveAuthor}
                  disabled={savingAuthor}
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="작가 편집 취소"
                  onClick={() => setEditingAuthor(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="detail-author flex items-center gap-2">
                <p className="text-lg text-muted-foreground">{book.author}</p>
                {isAdminEmail(user?.email) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="작가 정보 수정"
                    onClick={startEditingAuthor}
                    className="h-8 w-8 p-0 text-muted-foreground"
                  >
                    <Pencil className="h-3 w-3" />
                  </Button>
                )}
              </div>
            )}

            <BookReadingControls
              key={book.id}
              book={book}
              canEdit={isAdminEmail(user?.email)}
              onChange={(fields) =>
                setBook((current) =>
                  current ? { ...current, ...fields } : current,
                )
              }
            />
            <div className="detail-tools">
              <BlogExportButtons
                key={JSON.stringify([book.id, user?.id])}
                book={book}
              />
            </div>
          </div>
        </div>

        <section
          className="reading-layout"
          id="reading-notes"
          aria-labelledby="notes-heading"
        >
          <ReadingAside
            key={book.id}
            title={book.title}
            cover={book.bookcover}
          />
          <article className="reading-paper">
            <MarkdownRenderer content={book.markdown} />
          </article>
        </section>
      </main>
    </div>
  );
};

export default BookDetail;
