ALTER TABLE public.books
  ADD COLUMN publication_date date;

COMMENT ON COLUMN public.books.publication_date
  IS 'Publication date of the edition on the shelf. NULL when unknown.';