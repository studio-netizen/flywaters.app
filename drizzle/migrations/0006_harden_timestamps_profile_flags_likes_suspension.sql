-- 1. Server-owned timestamps and counters: column-level write grants
REVOKE INSERT, UPDATE ON public.messages, public.posts, public.reviews, public.comments FROM anon, authenticated;
GRANT INSERT (sender_id, receiver_id, content) ON public.messages TO authenticated;
GRANT UPDATE (read) ON public.messages TO authenticated;
GRANT INSERT (user_id, image_url, caption, location_tag, fish_species, gear_used, spot_id, fishing_technique, hatch_activity, conditions) ON public.posts TO authenticated;
GRANT UPDATE (image_url, caption, location_tag, fish_species, gear_used, spot_id, fishing_technique, hatch_activity) ON public.posts TO authenticated;
GRANT INSERT (user_id, spot_id, rating, content, photo_url) ON public.reviews TO authenticated;
GRANT UPDATE (rating, content, photo_url) ON public.reviews TO authenticated;
GRANT INSERT (user_id, post_id, content) ON public.comments TO authenticated;

-- 2. Review totals stay correct even if a review's spot changes
CREATE OR REPLACE FUNCTION public.update_spot_rating()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND (TG_OP = 'DELETE' OR OLD.spot_id IS DISTINCT FROM NEW.spot_id) THEN
    UPDATE public.spots SET
      avg_rating = COALESCE((SELECT AVG(rating)::NUMERIC(2,1) FROM public.reviews WHERE spot_id = OLD.spot_id), 0),
      review_count = (SELECT COUNT(*) FROM public.reviews WHERE spot_id = OLD.spot_id)
    WHERE id = OLD.spot_id;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  UPDATE public.spots SET
    avg_rating = COALESCE((SELECT AVG(rating)::NUMERIC(2,1) FROM public.reviews WHERE spot_id = NEW.spot_id), 0),
    review_count = (SELECT COUNT(*) FROM public.reviews WHERE spot_id = NEW.spot_id)
  WHERE id = NEW.spot_id;
  RETURN NEW;
END;
$function$;

-- 3. Private per-member flags, readable only by their owner
CREATE TABLE public.profile_private (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  onboarding_completed boolean NOT NULL DEFAULT false,
  age_confirmed boolean NOT NULL DEFAULT false,
  referred_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profile_private TO authenticated;
GRANT INSERT (user_id, onboarding_completed, age_confirmed, referred_by) ON public.profile_private TO authenticated;
GRANT UPDATE (user_id, onboarding_completed, age_confirmed, referred_by) ON public.profile_private TO authenticated;
GRANT ALL ON public.profile_private TO service_role;
ALTER TABLE public.profile_private ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own private flags" ON public.profile_private FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner inserts own private flags" ON public.profile_private FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner updates own private flags" ON public.profile_private FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE TRIGGER update_profile_private_updated_at BEFORE UPDATE ON public.profile_private FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.profile_private (user_id, onboarding_completed, age_confirmed, referred_by)
SELECT user_id, onboarding_completed, age_confirmed, referred_by FROM public.profiles;

COMMENT ON COLUMN public.profiles.onboarding_completed IS 'DEPRECATED: replaced by profile_private.onboarding_completed';
COMMENT ON COLUMN public.profiles.age_confirmed IS 'DEPRECATED: replaced by profile_private.age_confirmed';
COMMENT ON COLUMN public.profiles.referred_by IS 'DEPRECATED: replaced by profile_private.referred_by';

-- 4. Profiles: only public columns are readable; guide fields are never client-writable
REVOKE SELECT, INSERT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, user_id, username, display_name, avatar_url, bio, fishing_types, created_at, updated_at, is_guide, guide_status, instagram_url, website_url) ON public.profiles TO anon, authenticated;
GRANT INSERT (user_id, username, display_name, avatar_url, bio, fishing_types, instagram_url, website_url) ON public.profiles TO authenticated;
GRANT UPDATE (username, display_name, avatar_url, bio, fishing_types, updated_at, instagram_url, website_url) ON public.profiles TO authenticated;

-- 5. Likes: visible to the liker and to the post owner only
DROP POLICY "Authenticated can read all likes" ON public.likes;
CREATE POLICY "Liker and post owner read likes" ON public.likes FOR SELECT TO authenticated
USING (
  (SELECT auth.uid()) = user_id
  OR EXISTS (SELECT 1 FROM public.posts p WHERE p.id = likes.post_id AND p.user_id = (SELECT auth.uid()))
);

-- 6. Suspended accounts lose write access immediately
CREATE TABLE public.account_suspensions (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.account_suspensions TO authenticated;
GRANT ALL ON public.account_suspensions TO service_role;
ALTER TABLE public.account_suspensions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members see own suspension" ON public.account_suspensions FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

INSERT INTO public.account_suspensions (user_id)
SELECT id FROM auth.users WHERE banned_until IS NOT NULL AND banned_until > now();

CREATE POLICY "Suspended accounts cannot create profile" ON public.profiles AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())));
CREATE POLICY "Suspended accounts cannot edit profile" ON public.profiles AS RESTRICTIVE FOR UPDATE TO authenticated
USING (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())))
WITH CHECK (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())));
CREATE POLICY "Suspended accounts cannot post" ON public.posts AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())));
CREATE POLICY "Suspended accounts cannot edit posts" ON public.posts AS RESTRICTIVE FOR UPDATE TO authenticated
USING (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())))
WITH CHECK (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())));
CREATE POLICY "Suspended accounts cannot comment" ON public.comments AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())));
CREATE POLICY "Suspended accounts cannot message" ON public.messages AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())));
CREATE POLICY "Suspended accounts cannot review" ON public.reviews AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())));
CREATE POLICY "Suspended accounts cannot edit reviews" ON public.reviews AS RESTRICTIVE FOR UPDATE TO authenticated
USING (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())))
WITH CHECK (NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.user_id = (SELECT auth.uid())));