CREATE TABLE public.payment_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  account_holder text NOT NULL,
  iban text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.payment_settings TO service_role;

CREATE TABLE public.payment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL CHECK (plan IN ('fal', 'harita')),
  receipt_path text NOT NULL,
  status text NOT NULL DEFAULT 'bekliyor'
    CHECK (status IN ('bekliyor', 'onaylandi', 'iptal')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_requests_user_created_idx ON public.payment_requests (user_id, created_at DESC);
ALTER TABLE public.payment_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.payment_requests TO authenticated;
GRANT ALL ON public.payment_requests TO service_role;

CREATE POLICY "Members read own payment requests"
  ON public.payment_requests FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "Members create own payment requests"
  ON public.payment_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-receipts', 'payment-receipts', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Members upload own payment receipts"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'payment-receipts'
    AND (storage.foldername(name))[1] = (select auth.uid()::text)
  );

CREATE POLICY "Members read own payment receipts"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-receipts'
    AND (storage.foldername(name))[1] = (select auth.uid()::text)
  );
