import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleMinus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { isAdminEmail } from "@/lib/adminAuth";
import { fetchReviewExclusions, setReviewExclusion } from "@/lib/reviewExclusions";
import type { Book } from "@/types/book";

type Props = {
  book: Pick<Book, "id" | "title">;
  placement: "cover" | "detail" | "admin";
};

export function ReviewExclusionButton(props: Props) {
  const { user } = useAuth();
  if (!user || !isAdminEmail(user.email)) return null;
  return <AdminToggle {...props} key={props.book.id} userId={user.id} />;
}

function AdminToggle({ book, placement, userId }: Props & { userId: string }) {
  const client = useQueryClient();
  const queryKey = ["review-exclusions", userId];
  const { data: excluded, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: fetchReviewExclusions,
    staleTime: 30_000,
    select: (ids) => ids.has(book.id),
  });
  const change = useMutation({
    mutationFn: (next: boolean) => setReviewExclusion(book.id, next),
    onSuccess: async (_, next) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData<Set<string>>(queryKey, (old) => {
        const ids = new Set(old);
        if (next) ids.add(book.id);
        else ids.delete(book.id);
        return ids;
      });
      toast({
        title: next ? "외부 검토에서 제외했습니다" : "외부 검토에 다시 포함했습니다",
        description: book.title.normalize("NFC"),
      });
    },
    onError: () => {
      toast({ title: "검토 설정을 저장하지 못했습니다", variant: "destructive" });
      void client.invalidateQueries({ queryKey });
    },
  });
  const busy = isPending || change.isPending;
  const cover = placement === "cover";
  const action = isError
    ? "검토 설정 다시 불러오기"
    : excluded
      ? "외부 검토 제외 해제"
      : "외부 검토 제외";
  const Icon = isError ? CircleAlert : CircleMinus;
  return (
    <Button
      type="button"
      variant={cover ? "outline" : "ghost"}
      size="icon"
      className={`review-toggle review-toggle-${placement}`}
      aria-label={`${book.title.normalize("NFC")} ${action}`}
      aria-pressed={excluded}
      title={action}
      disabled={busy}
      onClick={() => {
        if (isError) void refetch();
        else change.mutate(!excluded);
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Icon />}
      {(placement === "detail" || excluded) && (
        <span>{isError ? "다시 시도" : excluded ? "검토 제외됨" : "검토 제외"}</span>
      )}
    </Button>
  );
}
