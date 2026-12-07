# LIFE OS — project knowledge

Personal life-management platform. Fitness is one module of ten.
Repo: /Users/sr/.hermes/projects/life-os (Next.js 16 App Router, src dir, Tailwind 4, TS).

## Live
- App: https://life-os-pi-mauve.vercel.app (production alias, also life-os-saadr234-5969s-projects.vercel.app)
- Vercel project: life-os, team saadr234-5969s-projects (PERSONAL account, token ~/.hermes/credentials/vercel_token_personal)
- Vercel deployment protection was ON by default (ssoProtection all_except_custom_domains) and is now OFF, because the app has its own auth and must be reachable from a phone.

## Database
- Supabase project ref: dytvopvyisvuglolsugv, region eu-west-2, free plan, Postgres 17.
- Keys: ~/.hermes/credentials/life_os_supabase.json (anon + service role). DB password: ~/.hermes/credentials/fitness_supabase_db_pass.
- Direct host db.<ref>.supabase.co does NOT resolve from this machine. Use the pooler:
  postgresql://postgres.dytvopvyisvuglolsugv@aws-0-eu-west-2.pooler.supabase.com:5432/postgres
- Schema: 56 tables, RLS on every one, 56 policies. One policy per personal table:
  `using (auth.uid() = user_id) with check (auth.uid() = user_id)`.
- Reference tables (foods, exercises) are readable by any signed-in user and writable by nobody.
- Signup trigger `on_auth_user_created` creates the profile row AND the nine module_settings rows.
- Every personal table has `is_demo boolean`; `select public.remove_demo_data()` deletes the caller's demo rows.

## Rules that must not be broken
1. NEVER build or deploy with a Supabase env var inherited from the shell. Sourcing another
   project's .env.local earlier in the same shell session leaks NEXT_PUBLIC_SUPABASE_URL and
   the anon key into the build, and Next prefers a real env var over .env.local. The bundle
   silently pointed at the CRM's Supabase project and sign-in failed with a bare
   "NetworkError". Always build/deploy with:
     env -u NEXT_PUBLIC_SUPABASE_URL -u NEXT_PUBLIC_SUPABASE_ANON_KEY -u SUPABASE_SERVICE_ROLE_KEY <cmd>
2. The service-role key is used in exactly one place: /api/account DELETE, to delete the auth
   user. Nowhere else. If a query needs to bypass RLS, that is a bug.
3. No personal data is ever seeded. Demo rows carry is_demo = true.
4. Dates are the USER's local dates (profiles.timezone), computed in src/lib/date.ts.

## Deploy
    cd ~/.hermes/projects/life-os
    env -u NEXT_PUBLIC_SUPABASE_URL -u NEXT_PUBLIC_SUPABASE_ANON_KEY -u SUPABASE_SERVICE_ROLE_KEY \
      npx -y vercel@55.0.0 deploy --prod --yes --token "$(cat ~/.hermes/credentials/vercel_token_personal)"
Env vars are stored in the Vercel project (set through the API, plain, all three targets).

## Build state
- Architecture + central Today dashboard: SHIPPED and verified live.
- Every module route exists and reads its own tables; the screens that fill them are the next steps.
- Reference data is LOADED: 161 foods (per 100 g, 14 categories, raw/cooked/as_sold) and
  43 exercises (home equipment, bodyweight alternative on every equipment exercise).
  Source SQL is committed at supabase/seed/seed_foods.sql and seed_exercises.sql, both
  re-runnable with ON CONFLICT DO NOTHING.
- foods.source is honest: 'USDA FDC', 'McCance & Widdowson', or an explicit
  'recipe estimate' / 'Product label estimate'. Never claim an estimate is measured.
- exercises.demo_url is NULL on every row: no video URL has been verified.
- exercises.equipment is free text ('dumbbells or filled water bottles', 'backpack or
  dumbbells', ...). Filter with ILIKE, do not assume an enum.
