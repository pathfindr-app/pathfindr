alter table public.print_orders drop constraint if exists print_orders_size_check;
alter table public.print_orders add constraint print_orders_size_check
  check (size in ('8x10','12x16','18x24','20x24','20x28','24x24','24x28','36x42'));
