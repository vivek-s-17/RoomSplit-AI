-- Private buckets. Path conventions (first folder is the scope id):
--   receipts/{room_id}/{expense_id}/{file}
--   payment-proofs/{room_id}/{transaction_id}/{file}
--   avatars/{user_id}/{file}

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('receipts',       'receipts',       false, 5242880, array['image/jpeg','image/png','image/webp','image/heic']),
  ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg','image/png','image/webp','image/heic']),
  ('avatars',        'avatars',        false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Safe uuid parse of the first path folder (a bad cast would otherwise error instead of deny).
create function public.path_scope_id(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when (storage.foldername(p_name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
              then ((storage.foldername(p_name))[1])::uuid end
$$;
revoke all on function public.path_scope_id(text) from public, anon;
grant execute on function public.path_scope_id(text) to authenticated;

-- Room-scoped buckets: members read and upload; uploader or admin deletes.
create policy room_files_select on storage.objects for select to authenticated
  using (bucket_id in ('receipts','payment-proofs') and public.is_room_member(public.path_scope_id(name)));
create policy room_files_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('receipts','payment-proofs') and public.is_room_member(public.path_scope_id(name))
              and owner_id = (select auth.uid())::text);
create policy room_files_delete on storage.objects for delete to authenticated
  using (bucket_id in ('receipts','payment-proofs')
         and (owner_id = (select auth.uid())::text or public.is_room_admin(public.path_scope_id(name))));

-- Avatars: own folder for writes; readable by yourself and people you share a room with.
create policy avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars'
         and (public.path_scope_id(name) = (select auth.uid()) or public.shares_room_with(public.path_scope_id(name))));
create policy avatars_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.path_scope_id(name) = (select auth.uid()));
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and public.path_scope_id(name) = (select auth.uid()))
  with check (bucket_id = 'avatars' and public.path_scope_id(name) = (select auth.uid()));
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and public.path_scope_id(name) = (select auth.uid()));
