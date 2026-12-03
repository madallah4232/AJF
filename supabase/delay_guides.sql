-- أدلة أكواد التأخير (فلاي دبي FZ + طيران النيل NP): يقرأها الموظف المسجّل فقط
-- شغّل هذا الملف مرة واحدة في Supabase: SQL Editor ← New query ← الصق ← Run
-- لإضافة دليل شركة جديدة لاحقاً: سطر insert جديد بنفس الطريقة

create table if not exists public.ajf_dcg (
  k   text primary key,
  v   jsonb not null,
  at  timestamptz not null default now()
);
alter table public.ajf_dcg enable row level security;
revoke all on public.ajf_dcg from public, anon, authenticated;

create or replace function public.ajf_dcg_get(p_token text, p_device text, p_k text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb;
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  return jsonb_build_object('s','ok','v',(select v from public.ajf_dcg where k = p_k));
end $$;
revoke all on function public.ajf_dcg_get(text,text,text) from public;
grant execute on function public.ajf_dcg_get(text,text,text) to anon, authenticated;

  on conflict (k) do update set v = excluded.v, at = now();

  on conflict (k) do update set v = excluded.v, at = now();

notify pgrst, 'reload schema';

-- 2026-12-04: محتوى الأدلة نفسه انشال من هذا الملف (الملف عام على GitHub). الأدلة محفوظة في قاعدة البيانات وتشتغل كما هي.
-- لإضافة دليل جديد: insert into public.ajf_dcg(k,v) values ('رمز', '{...}'::jsonb);
