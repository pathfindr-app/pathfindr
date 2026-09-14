-- Print commerce is separate from premium game purchases and route sharing.
create table if not exists public.print_orders (
  id uuid primary key,
  token_hash text not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  design jsonb not null,
  design_hash text not null,
  size text not null check (size in ('8x10','12x16','18x24')),
  sku text not null,
  country text not null check (country in ('US','GB','CA','AU','DE','FR')),
  total integer not null check (total > 0),
  item_total integer not null check (item_total > 0),
  shipping_total integer not null check (shipping_total >= 0),
  mode text not null check (mode in ('sandbox','live')),
  status text not null check (status in ('preparing','awaiting_payment','paid','submitted','needs_attention')),
  asset_path text not null,
  stripe_session_id text unique,
  prodigi_order_id text unique,
  check (total = item_total + shipping_total)
);
alter table public.print_orders enable row level security;
revoke all on public.print_orders from anon, authenticated;
grant all on public.print_orders to service_role;
-- Only the server can access originals. Short-lived signed URLs go to Prodigi.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('print-artwork', 'print-artwork', false, 52428800, array['image/png'])
on conflict (id) do nothing;

create table if not exists public.print_request_limits (
  key text not null,
  action text not null,
  window_start timestamptz not null,
  requests integer not null default 1,
  primary key (key, action, window_start)
);
alter table public.print_request_limits enable row level security;
revoke all on public.print_request_limits from anon, authenticated;
grant all on public.print_request_limits to service_role;
create or replace function public.reserve_print_request(p_key text, p_action text)
returns boolean language plpgsql security definer set search_path = public as $$
declare request_count integer;
begin
  if p_action not in ('quote','checkout','status') or length(p_key) <> 64 then return false; end if;
  delete from public.print_request_limits where window_start < now() - interval '1 day';
  insert into public.print_request_limits(key, action, window_start)
  values(p_key,p_action,date_trunc('minute',now()))
  on conflict(key,action,window_start) do update set requests = print_request_limits.requests + 1
  returning requests into request_count;
  return request_count <= case when p_action = 'checkout' then 3 else 20 end;
end;
$$;
revoke all on function public.reserve_print_request(text,text) from public, anon, authenticated;
grant execute on function public.reserve_print_request(text,text) to service_role;
