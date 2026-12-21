DROP POLICY "Members create own profile" ON public.profiles;
DROP POLICY "Members update own profile" ON public.profiles;
REVOKE INSERT, UPDATE ON public.profiles FROM authenticated;