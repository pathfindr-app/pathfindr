-- Allow Small, Standard, and Large Prodigi-verified studio print sizes (including 36x24 / 24x36 landscape & portrait).
alter table public.print_orders drop constraint if exists print_orders_size_check;
alter table public.print_orders add constraint print_orders_size_check
  check (size in (
    '8x10','12x16','18x24',
    '12x18','18x12','16x20','a3',
    '20x24','20x28','24x24','24x28',
    '24x36','36x24','28x40','30x45','45x30','36x42'
  ));
