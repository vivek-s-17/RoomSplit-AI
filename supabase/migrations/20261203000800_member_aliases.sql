-- Nicknames for quick add ("Bobby", or a name in another script). Phase 5b-6.
-- A nickname is shared with the room, so it must not be able to hijack another member's name.

create table public.member_aliases (
  room_id    uuid not null references public.rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  alias      text not null check (char_length(alias) between 2 and 40 and alias ~ '^[^[:cntrl:]]+$' and alias = btrim(alias)),
  created_at timestamptz not null default now(),
  primary key (room_id, user_id, alias)
);
create unique index member_aliases_room_alias_uq on public.member_aliases (room_id, lower(alias));
alter table public.member_aliases enable row level security;

-- Members read their room's nicknames. All writes go through the RPCs below.
grant select on public.member_aliases to authenticated;
create policy member_aliases_select on public.member_aliases for select to authenticated using (public.is_room_member(room_id));

create function public.add_member_alias(p_room uuid, p_alias text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := public.require_user();
  v_alias text := btrim(p_alias);
begin
  if not exists (select 1 from public.room_members where room_id = p_room and user_id = v_user and status = 'active') then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if v_alias is null or char_length(v_alias) not between 2 and 40 or v_alias !~ '^[^[:cntrl:]]+$' then
    raise exception 'invalid nickname' using errcode = '22023';
  end if;
  if (select count(*) from public.member_aliases where room_id = p_room and user_id = v_user) >= 5 then
    raise exception 'at most 5 nicknames' using errcode = 'P0001';
  end if;
  -- Cannot equal anyone else's full name or any word of it (that would redirect their expenses to you).
  if exists (
    select 1 from public.room_members m join public.profiles p on p.id = m.user_id
    where m.room_id = p_room and m.status = 'active' and m.user_id <> v_user
      and (lower(p.full_name) = lower(v_alias)
           or lower(v_alias) = any (regexp_split_to_array(lower(p.full_name), '\s+')))
  ) then
    raise exception 'nickname is already someone''s name' using errcode = '23505';
  end if;
  insert into public.member_aliases (room_id, user_id, alias) values (p_room, v_user, v_alias);  -- unique index rejects reuse
  perform public.write_audit(p_room, 'member.alias_add', 'room_member', v_user, '{}');
end $$;

create function public.remove_member_alias(p_room uuid, p_alias text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := public.require_user();
begin
  delete from public.member_aliases where room_id = p_room and user_id = v_user and lower(alias) = lower(btrim(p_alias));
  if not found then raise exception 'nickname not found' using errcode = 'P0002'; end if;
end $$;

revoke all on function public.add_member_alias(uuid, text), public.remove_member_alias(uuid, text) from public, anon, authenticated;
grant execute on function public.add_member_alias(uuid, text), public.remove_member_alias(uuid, text) to authenticated;
