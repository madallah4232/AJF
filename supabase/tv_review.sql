-- 🛂 تحويل حالة «اشتراطات السفر» للمشرف (مراجعة المشرف)
-- الموظف يحوّل الحالة المشروطة أو المرفوضة لمشرف بالاسم ← تنبيه للمشرف حتى والجوال مقفل
-- ← المشرف يشوف نفس الشاشة ويحكم (يُقبل / لا يُقبل) مع السبب ← يرجع الرد للموظف بنفس الشكل.
-- شغّل هذا الملف مرة واحدة في Supabase: SQL Editor ← New query ← الصق ← Run
-- ما يغيّر أي بيانات أو جداول قديمة.

create table if not exists public.ajf_tvr (
  id       bigserial primary key,
  at       timestamptz not null default now(),
  emp      text not null,          -- الموظف اللي طلب المراجعة
  name     text,
  sup      text not null,          -- المشرف المحوَّل له
  sup_name text,
  lv       text not null,          -- الحكم وقت التحويل: w = يُقبل بشرط، x = لا يُقبل
  title    text,                   -- ملخص قصير: الجنسية والمسار
  snap     jsonb not null,         -- نفس شاشة الموظف (بدون اسم الراكب ولا رقم جوازه)
  seen_at  timestamptz,
  verdict  text,                   -- ok = يُقبل، x = لا يُقبل (الاسم dec محجوز في Postgres)
  reason   text,
  dec_at   timestamptz
);
alter table public.ajf_tvr enable row level security;
revoke all on public.ajf_tvr from public, anon, authenticated;
alter table public.ajf_tvr add column if not exists verdict text;  -- لو انشأ الجدول من محاولة سابقة
create index if not exists ajf_tvr_sup on public.ajf_tvr(sup, at desc);
create index if not exists ajf_tvr_emp on public.ajf_tvr(emp, at desc);

-- قائمة المشرفين (للاختيار بالاسم)
create or replace function public.ajf_tvr_sups(p_token text, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb;
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  return jsonb_build_object('s','ok','sups', coalesce((select jsonb_agg(jsonb_build_object('emp',e.emp,'name',e.name,'title',e.title) order by e.name)
    from public.employees e where e.active and e.is_admin and e.pass_hash is not null and e.emp <> me->>'emp'), '[]'::jsonb));
end $$;

-- إرسال طلب مراجعة
create or replace function public.ajf_tvr_send(p_token text, p_device text, p_sup text, p_lv text, p_title text, p_snap jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb; s record; nid bigint;
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  select emp, name into s from public.employees where emp = p_sup and active and is_admin;
  if s.emp is null or s.emp = me->>'emp' then return jsonb_build_object('s','bad'); end if;
  if p_lv not in ('w','x') or p_snap is null or length(p_snap::text) > 400000 then return jsonb_build_object('s','bad'); end if;
  if (select count(*) from public.ajf_tvr where emp = me->>'emp' and at > now() - interval '1 hour') >= 30 then return jsonb_build_object('s','many'); end if;
  insert into public.ajf_tvr(emp,name,sup,sup_name,lv,title,snap)
  values (me->>'emp', me->>'name', s.emp, s.name, p_lv, left(coalesce(p_title,''),200), p_snap) returning id into nid;
  delete from public.ajf_tvr where at < now() - interval '7 days';
  return jsonb_build_object('s','ok','id',nid,'sup_name',s.name);
end $$;

-- فتح حالة: للموظف صاحب الطلب أو المشرف المحوَّل له فقط (وأول فتحة من المشرف = «شافها»)
create or replace function public.ajf_tvr_get(p_token text, p_device text, p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb; r public.ajf_tvr;
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  select * into r from public.ajf_tvr where id = p_id;
  if r.id is null then return jsonb_build_object('s','gone'); end if;
  if me->>'emp' not in (r.emp, r.sup) then return jsonb_build_object('s','denied'); end if;
  if me->>'emp' = r.sup and r.seen_at is null then update public.ajf_tvr set seen_at = now() where id = r.id; r.seen_at := now(); end if;
  return jsonb_build_object('s','ok','role', case when me->>'emp' = r.sup then 'sup' else 'emp' end,
    'r', jsonb_build_object('id',r.id,'at',r.at,'emp',r.emp,'name',r.name,'sup',r.sup,'sup_name',r.sup_name,'lv',r.lv,'title',r.title,
      'snap',r.snap,'seen_at',r.seen_at,'dec',r.verdict,'reason',r.reason,'dec_at',r.dec_at));
end $$;

-- حكم المشرف (مرة وحدة، والسبب إجباري)
create or replace function public.ajf_tvr_decide(p_token text, p_device text, p_id bigint, p_dec text, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb; r public.ajf_tvr; t text := btrim(coalesce(p_reason,''));
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  select * into r from public.ajf_tvr where id = p_id;
  if r.id is null then return jsonb_build_object('s','gone'); end if;
  if me->>'emp' <> r.sup then return jsonb_build_object('s','denied'); end if;
  if r.verdict is not null then return jsonb_build_object('s','done'); end if;
  if p_dec not in ('ok','x') or length(t) < 3 or length(t) > 500 then return jsonb_build_object('s','bad'); end if;
  update public.ajf_tvr set verdict = p_dec, reason = t, dec_at = now(), seen_at = coalesce(seen_at, now()) where id = r.id;
  return jsonb_build_object('s','ok','dec_at',now());
end $$;

-- طلباتي (كموظف) وطلبات المراجعة الواصلة لي (كمشرف) — آخر 48 ساعة، بدون محتوى الحالة
create or replace function public.ajf_tvr_list(p_token text, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb;
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  return jsonb_build_object('s','ok','items', coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'at',r.at,'name',r.name,'sup_name',r.sup_name,'lv',r.lv,'title',r.title,
      'seen',r.seen_at is not null,'dec',r.verdict,'reason',r.reason,'dec_at',r.dec_at,'role',case when r.sup = me->>'emp' then 'sup' else 'emp' end) order by r.id desc)
    from (select * from public.ajf_tvr where (sup = me->>'emp' or emp = me->>'emp') and at > now() - interval '48 hours' order by id desc limit 40) r), '[]'::jsonb));
end $$;

-- للخادم فقط (وسيط التنبيهات): طلبات جديدة ← للمشرف، وأحكام جديدة ← للموظف
create or replace function public.ajf_tvr_due()
returns table(id bigint, kind text, target text, name text, sup_name text, title text, lv text, verdict text, reason text)
language sql security definer set search_path = public as $$
  select r.id, 'new', r.sup, r.name, r.sup_name, r.title, r.lv, null::text, null::text from public.ajf_tvr r
    where r.verdict is null and r.at > now() - interval '30 minutes'
  union all
  select r.id, 'dec', r.emp, r.name, r.sup_name, r.title, r.lv, r.verdict, r.reason from public.ajf_tvr r
    where r.dec_at > now() - interval '30 minutes'
  order by 1;
$$;

revoke all on function public.ajf_tvr_sups(text,text), public.ajf_tvr_send(text,text,text,text,text,jsonb), public.ajf_tvr_get(text,text,bigint),
  public.ajf_tvr_decide(text,text,bigint,text,text), public.ajf_tvr_list(text,text), public.ajf_tvr_due() from public, anon, authenticated;
grant execute on function public.ajf_tvr_sups(text,text), public.ajf_tvr_send(text,text,text,text,text,jsonb), public.ajf_tvr_get(text,text,bigint),
  public.ajf_tvr_decide(text,text,bigint,text,text), public.ajf_tvr_list(text,text) to anon, authenticated;
grant execute on function public.ajf_tvr_due() to service_role;
