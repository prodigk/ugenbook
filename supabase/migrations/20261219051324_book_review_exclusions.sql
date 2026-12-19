create table public.book_review_exclusions (
  book_id uuid primary key references public.books(id) on delete cascade
);

alter table public.book_review_exclusions enable row level security;
revoke all on public.book_review_exclusions from anon, authenticated;
grant select, insert, delete on public.book_review_exclusions to authenticated;

-- Only the signed-in library admin can change the list, never a delegated client.
create policy "Admin manages review exclusions"
on public.book_review_exclusions for all to authenticated
using (
  (select public.is_admin())
  and (select coalesce(auth.jwt()->>'client_id', auth.jwt()->>'azp')) is null
)
with check (
  (select public.is_admin())
  and (select coalesce(auth.jwt()->>'client_id', auth.jwt()->>'azp')) is null
);

-- The MCP server forwards the user's OAuth token, including for admin accounts.
create policy "OAuth reads review exclusions"
on public.book_review_exclusions for select to authenticated
using ((select coalesce(auth.jwt()->>'client_id', auth.jwt()->>'azp')) is not null);

create policy "Exclude flagged books from external review"
on public.books as restrictive for select to authenticated
using (
  (select coalesce(auth.jwt()->>'client_id', auth.jwt()->>'azp')) is null
  or id not in (select book_id from public.book_review_exclusions)
);
