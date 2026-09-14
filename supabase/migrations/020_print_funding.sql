alter table public.print_orders add column if not exists supplier_budget integer check(supplier_budget > 0 and supplier_budget <= total);
create table if not exists public.print_funding_allowances(order_id uuid primary key references public.print_orders(id), amount integer not null check(amount>0));
create table if not exists public.print_funding_mutex(id integer primary key check(id=1), owner uuid);
insert into public.print_funding_mutex(id) values(1) on conflict do nothing;
alter table public.print_funding_allowances enable row level security;
alter table public.print_funding_mutex enable row level security;
revoke all on public.print_funding_allowances, public.print_funding_mutex from anon,authenticated;
create or replace function public.reserve_print_funding(p_owner uuid,p_order uuid,p_amount integer,p_cap integer) returns integer language plpgsql security definer set search_path=public as $$
declare held uuid; budget integer; existing integer;
begin
 select owner into held from print_funding_mutex where id=1 for update;
 if held is not null then raise exception 'Funding operation in progress; reconcile if interrupted'; end if;
 if p_cap < 100 or p_cap > 500000 then raise exception 'Invalid funding cap'; end if;
 if not exists(select 1 from print_orders where id=p_order and mode='live' and status in ('paid','needs_attention') and paid_at is not null and supplier_budget=p_amount and total>=p_amount) then raise exception 'Order not eligible'; end if;
 select amount into existing from print_funding_allowances where order_id=p_order;
 if existing is not null and existing<>p_amount then raise exception 'Allowance changed'; end if;
 insert into print_funding_allowances(order_id,amount) values(p_order,p_amount) on conflict do nothing;
 select 100+sum(ceil(amount/100.0)::integer*100) into budget from print_funding_allowances;
 if budget>p_cap then raise exception 'Funding cap reached'; end if;
 update print_funding_mutex set owner=p_owner where id=1;
 return budget;
end; $$;
create or replace function public.release_print_funding(p_owner uuid) returns boolean language plpgsql security definer set search_path=public as $$
begin
 update print_funding_mutex set owner=null where id=1 and owner=p_owner;
 return found;
end; $$;
revoke all on function public.reserve_print_funding(uuid,uuid,integer,integer),public.release_print_funding(uuid) from public,anon,authenticated;
grant execute on function public.reserve_print_funding(uuid,uuid,integer,integer),public.release_print_funding(uuid) to service_role;
