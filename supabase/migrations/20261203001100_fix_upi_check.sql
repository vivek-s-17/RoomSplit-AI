-- The original check used {2,256}. Postgres regular expressions allow at most 255 repetitions,
-- so every update that set upi_id failed with "invalid repetition count(s)". UPI ids could never be saved.
alter table public.profiles drop constraint profiles_upi_id_check;
alter table public.profiles add constraint profiles_upi_id_check
  check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,63}$');
