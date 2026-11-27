create table public.shelf_entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  kind text not null check (kind in ('summary', 'blog', 'naver', 'brunch')),
  title text not null,
  author text not null,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, book_id, kind)
);

create index shelf_entries_user_created_idx on public.shelf_entries (user_id, created_at desc);
alter table public.shelf_entries enable row level security;
revoke all on public.shelf_entries from anon, authenticated;
grant select, insert on public.shelf_entries to authenticated;
create policy "Read own saved writing" on public.shelf_entries for select to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.books where id = book_id));
create policy "Save own writing" on public.shelf_entries for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.books where id = book_id));
