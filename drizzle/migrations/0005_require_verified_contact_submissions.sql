REVOKE INSERT ON public.contact_submissions FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, nome, cognome, email, cellulare, provincia, messaggio, created_at) ON public.contact_submissions FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "Anyone can insert valid contact submissions" ON public.contact_submissions;
GRANT INSERT ON public.contact_submissions TO service_role;