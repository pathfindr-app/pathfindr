-- Private saved designs, isolated from game profiles and purchased artwork.
create table if not exists public.print_designs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(name) between 1 and 80),
 design jsonb not null check (octet_length(design::text) <= 750000),
 updated_at timestamptz not null default now()
);
create index if not exists print_designs_owner on public.print_designs(user_id);
alter table public.print_designs enable row level security;
revoke all on public.print_designs from anon;
grant select, insert, update, delete on public.print_designs to authenticated;
drop policy if exists own_print_designs on public.print_designs;
create policy own_print_designs on public.print_designs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create table if not exists public.print_email_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 marketing_opt_in boolean not null default false,
 consent_text text not null default 'Email me occasional Pathfindr Prints news and offers.',
 updated_at timestamptz not null default now()
);
alter table public.print_email_preferences enable row level security;
revoke all on public.print_email_preferences from anon;
grant select, insert, update on public.print_email_preferences to authenticated;
drop policy if exists own_print_preferences on public.print_email_preferences;
create policy own_print_preferences on public.print_email_preferences for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
