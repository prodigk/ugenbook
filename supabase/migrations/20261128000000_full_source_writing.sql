alter table public.shelf_entries
  add column full_source boolean not null default false;

-- Replace a legacy partial AI article only after the new full-source article is complete.
grant update (title, author, content, created_at, full_source) on public.shelf_entries to authenticated;
create policy "Upgrade own partial AI writing" on public.shelf_entries
for update to authenticated
using (user_id = (select auth.uid()) and kind in ('summary', 'blog') and not full_source
       and exists (select 1 from public.books where id = book_id))
with check (user_id = (select auth.uid()) and kind in ('summary', 'blog') and full_source
            and exists (select 1 from public.books where id = book_id));
