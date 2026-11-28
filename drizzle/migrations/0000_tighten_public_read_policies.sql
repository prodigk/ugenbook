DROP POLICY IF EXISTS "Likes are publicly readable" ON public.likes;
CREATE POLICY "Users can read their own likes" ON public.likes FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Publish records are publicly readable" ON public.publish_records;
CREATE POLICY "Owners and admin can read publish records" ON public.publish_records FOR SELECT TO authenticated USING ((select auth.uid()) = user_id OR (select public.is_admin()));

DROP POLICY IF EXISTS "Revisions are publicly readable" ON public.book_revisions;
CREATE POLICY "Revisions readable for visible books or admin" ON public.book_revisions FOR SELECT USING (
  (select public.is_admin()) OR book_id IN (SELECT id FROM public.books WHERE is_hidden = false)
);

DROP POLICY IF EXISTS "Settings are publicly readable" ON public.app_settings;
CREATE POLICY "Public settings readable, admin reads all" ON public.app_settings FOR SELECT USING (
  key = 'main_sort_mode' OR (select public.is_admin())
);