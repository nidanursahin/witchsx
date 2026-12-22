DROP POLICY "Admins read payment requests" ON public.payment_requests;
DROP POLICY "Members read own payment requests" ON public.payment_requests;
CREATE POLICY "Members read own payment requests, admins all" ON public.payment_requests FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Admins read session requests" ON public.session_requests;
DROP POLICY "Members read own session requests" ON public.session_requests;
CREATE POLICY "Members read own session requests, admins all" ON public.session_requests FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Admins read subscriptions" ON public.subscriptions;
DROP POLICY "Members read own subscriptions" ON public.subscriptions;
CREATE POLICY "Members read own subscriptions, admins all" ON public.subscriptions FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Admins read profiles" ON public.profiles;
DROP POLICY "Members read own profile" ON public.profiles;
CREATE POLICY "Members read own profile, admins all" ON public.profiles FOR SELECT TO authenticated
  USING (id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Admins read payment receipts" ON storage.objects;
DROP POLICY "Members read own payment receipts" ON storage.objects;
CREATE POLICY "Members read own payment receipts, admins all" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'payment-receipts' AND ((storage.foldername(name))[1] = (select auth.uid()::text) OR (select public.has_role((select auth.uid()), 'admin'))));