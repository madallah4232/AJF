-- نسخة احتياطية من بيانات التتبع (adsb.json) للجوالات اللي شبكتها ما توصل GitHub
create table if not exists public.ajf_live (id int primary key default 1 check (id = 1), v jsonb not null, at timestamptz not null default now());
alter table public.ajf_live enable row level security;
revoke all on public.ajf_live from public, anon, authenticated;

create or replace function public.ajf_live_put(p_v jsonb) returns void language sql security definer set search_path = public as $$
  insert into public.ajf_live(id, v) values (1, p_v) on conflict (id) do update set v = excluded.v, at = now();
$$;
create or replace function public.ajf_live_get(p_token text, p_device text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb;
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  return jsonb_build_object('s','ok','v',(select v from public.ajf_live where id = 1));
end $$;
revoke all on function public.ajf_live_put(jsonb), public.ajf_live_get(text,text) from public, anon, authenticated;
grant execute on function public.ajf_live_put(jsonb) to service_role;
grant execute on function public.ajf_live_get(text,text) to anon, authenticated;
