-- Shared across all print API instances. Stores public place facts, never memories.
create table if not exists public.print_ai_allowance (
 month date primary key, reserved_cents integer not null default 0
);
create table if not exists public.print_ai_requests (
 key text not null, hour timestamptz not null, requests integer not null default 0,
 primary key (key,hour)
);
create table if not exists public.print_place_facts (
 key text primary key, value jsonb not null, expires_at timestamptz not null
);
alter table public.print_ai_allowance enable row level security;
alter table public.print_ai_requests enable row level security;
alter table public.print_place_facts enable row level security;
revoke all on public.print_ai_allowance,public.print_ai_requests,public.print_place_facts from public,anon,authenticated;
grant all on public.print_ai_allowance,public.print_ai_requests,public.print_place_facts to service_role;
create or replace function public.reserve_print_ai(p_key text,p_cents integer,p_limit integer)
returns boolean language plpgsql security definer set search_path=public as $$
declare used integer; recent integer; current_month date:=date_trunc('month',now())::date;
begin
 if length(p_key)<>64 or p_cents not in (1,5) or p_limit<0 or p_limit>10000 then return false; end if;
 insert into print_ai_allowance(month) values(current_month) on conflict do nothing;
 -- Serialize reservations across requests and instances, including the hourly check.
 select reserved_cents into used from print_ai_allowance where month=current_month for update;
 select requests into recent from print_ai_requests where key=p_key and hour=date_trunc('hour',now());
 if used+p_cents>p_limit or coalesce(recent,0)>=20 then return false; end if;
 update print_ai_allowance set reserved_cents=reserved_cents+p_cents where month=current_month;
 insert into print_ai_requests(key,hour,requests) values(p_key,date_trunc('hour',now()),1)
 on conflict(key,hour) do update set requests=print_ai_requests.requests+1;
 delete from print_ai_requests where hour<now()-interval '2 days';
 delete from print_place_facts where expires_at<now();
 return true;
end; $$;
revoke all on function public.reserve_print_ai(text,integer,integer) from public,anon,authenticated;
grant execute on function public.reserve_print_ai(text,integer,integer) to service_role;

-- Avoid paying twice when different server instances encounter the same new place.
create table if not exists public.print_place_research_locks (
 key text primary key, expires_at timestamptz not null
);
alter table public.print_place_research_locks enable row level security;
revoke all on public.print_place_research_locks from public,anon,authenticated;
grant all on public.print_place_research_locks to service_role;
create or replace function public.claim_print_place_research(p_key text)
returns boolean language plpgsql security definer set search_path=public as $$
declare acquired text;
begin
 if length(p_key)<>64 then return false; end if;
 delete from print_place_research_locks where expires_at<now();
 insert into print_place_research_locks(key,expires_at) values(p_key,now()+interval '90 seconds')
 on conflict do nothing returning key into acquired;
 return acquired is not null;
end; $$;
revoke all on function public.claim_print_place_research(text) from public,anon,authenticated;
grant execute on function public.claim_print_place_research(text) to service_role;
