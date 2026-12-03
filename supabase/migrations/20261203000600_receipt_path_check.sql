-- A receipt row may only point at a file under its own expense folder: {room}/{expense}/{file}.
alter table public.expense_receipts
  add constraint expense_receipts_path_matches_expense
  check (split_part(storage_path, '/', 2) = expense_id::text);
