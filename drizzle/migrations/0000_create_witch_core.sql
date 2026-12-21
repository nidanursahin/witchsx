CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name text,
  last_name text,
  birth_place text,
  birth_date date,
  birth_time time,
  birth_lat double precision,
  birth_lon double precision,
  birth_tz text,
  details_confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "Members create own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (select auth.uid()));
CREATE POLICY "Members update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  meta jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  bdate date;
  btime time;
BEGIN
  BEGIN
    bdate := NULLIF(meta->>'birth_date', '')::date;
  EXCEPTION WHEN OTHERS THEN
    bdate := NULL;
  END;
  BEGIN
    btime := NULLIF(meta->>'birth_time', '')::time;
  EXCEPTION WHEN OTHERS THEN
    btime := NULL;
  END;
  INSERT INTO public.profiles (id, first_name, last_name, birth_place, birth_date, birth_time)
  VALUES (
    NEW.id,
    NULLIF(left(meta->>'first_name', 80), ''),
    NULLIF(left(meta->>'last_name', 80), ''),
    NULLIF(left(meta->>'birth_place', 120), ''),
    bdate,
    btime
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.subscriptions (
  user_id uuid NOT NULL,
  plan text NOT NULL CHECK (plan IN ('fal', 'harita')),
  active_until timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan)
);
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own subscriptions" ON public.subscriptions FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL,
  question text,
  content text NOT NULL,
  tier text NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX readings_user_created_idx ON public.readings (user_id, created_at DESC);
CREATE INDEX readings_user_kind_idx ON public.readings (user_id, kind);
GRANT SELECT, INSERT ON public.readings TO authenticated;
GRANT ALL ON public.readings TO service_role;
ALTER TABLE public.readings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own readings" ON public.readings FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Members add own readings" ON public.readings FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.session_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL,
  note text,
  preferred_time text,
  status text NOT NULL DEFAULT 'bekliyor',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_requests_user_created_idx ON public.session_requests (user_id, created_at DESC);
GRANT SELECT, INSERT ON public.session_requests TO authenticated;
GRANT ALL ON public.session_requests TO service_role;
ALTER TABLE public.session_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own session requests" ON public.session_requests FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Members add own session requests" ON public.session_requests FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.daily_horoscopes (
  sign text NOT NULL,
  day date NOT NULL,
  summary text NOT NULL,
  advice text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sign, day)
);
GRANT SELECT ON public.daily_horoscopes TO authenticated;
GRANT ALL ON public.daily_horoscopes TO service_role;
ALTER TABLE public.daily_horoscopes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read daily horoscopes" ON public.daily_horoscopes FOR SELECT TO authenticated USING (true);