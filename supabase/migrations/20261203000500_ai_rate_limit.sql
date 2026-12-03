-- Per-user hourly cap on AI calls, enforced server-side so a modified client cannot burn the free tier.
create table public.ai_usage (
  id      bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at      timestamptz not null default now()
);
create index ai_usage_user_idx on public.ai_usage (user_id, at desc);
alter table public.ai_usage enable row level security;  -- no policies, no grants: RPC only

-- Returns true and records a call when under the limit; false when the caller is over it.
create function public.ai_rate_check(p_limit int default 30) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := public.require_user();
begin
  delete from public.ai_usage where user_id = v_user and at < now() - interval '1 day';
  if (select count(*) from public.ai_usage where user_id = v_user and at > now() - interval '1 hour') >= least(p_limit, 100) then
    return false;
  end if;
  insert into public.ai_usage (user_id) values (v_user);
  return true;
end $$;

revoke all on function public.ai_rate_check(int) from public, anon, authenticated;
grant execute on function public.ai_rate_check(int) to authenticated;
grant all on public.ai_usage to service_role;
grant usage, select on sequence public.ai_usage_id_seq to service_role;
