-- سجل تعديلات الكوردنيتر شيت: كل إدخال/تعديل/مسح ينحفظ بالقيمة القديمة والجديدة واسم اللي سوّاه ووقته
-- يشوفه مدالله فقط (<OWNER_EMP>). ما يغيّر شكل الشيت ولا النماذج ولا الـ PDF.
-- شغّل هذا الملف مرة واحدة في Supabase: SQL Editor ← New query ← الصق ← Run
-- يحدّث دالة ajf_cs_set بنفس عملها السابق بالضبط + يضيف التسجيل. ما يمسح أي بيانات موجودة.

create table if not exists public.ajf_cs_hist (
  id     bigserial primary key,
  day    date not null,
  flight text not null,
  k      text not null,
  old_v  text,            -- القيمة قبل التعديل (فاضي = كانت الخانة فاضية)
  new_v  text,            -- القيمة بعد التعديل (فاضي = انمسحت)
  old_by text,            -- اسم اللي كان مسجّل القيمة القديمة
  emp    text not null,   -- الرقم الوظيفي للي سوّى التعديل
  name   text,
  at     timestamptz not null default now()
);
create index if not exists ajf_cs_hist_f on public.ajf_cs_hist(day, flight, at);
alter table public.ajf_cs_hist enable row level security;
revoke all on public.ajf_cs_hist from public, anon, authenticated;

create or replace function public.ajf_cs_set(p_token text, p_device text, p_day date, p_flight text, p_k text, p_v text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb; today date := (now() at time zone 'Asia/Riyadh')::date; o public.ajf_cs; nv text := btrim(coalesce(p_v,''));
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  if not public.ajf_cs_can(me) then return jsonb_build_object('s','denied'); end if;
  if p_flight is null or p_flight !~ '^[A-Z0-9]{2,8}$' or p_day is null or p_day < today - 1 or p_day > today + 1
     or p_k is null or (p_k <> '*' and p_k !~ '^[A-Za-z0-9_.]{1,40}$') or length(coalesce(p_v,'')) > 400 then
    return jsonb_build_object('s','bad');
  end if;
  if p_k = '*' then
    insert into public.ajf_cs_hist(day,flight,k,old_v,new_v,old_by,emp,name)
      select day,flight,k,v,null,name,me->>'emp',me->>'name' from public.ajf_cs where day = p_day and flight = p_flight;
    delete from public.ajf_cs where day = p_day and flight = p_flight;
  else
    select * into o from public.ajf_cs where day = p_day and flight = p_flight and k = p_k;
    if nv = '' then
      if o.k is not null then
        insert into public.ajf_cs_hist(day,flight,k,old_v,new_v,old_by,emp,name) values (p_day,p_flight,p_k,o.v,null,o.name,me->>'emp',me->>'name');
      end if;
      delete from public.ajf_cs where day = p_day and flight = p_flight and k = p_k;
    else
      if o.k is null or o.v is distinct from nv then
        insert into public.ajf_cs_hist(day,flight,k,old_v,new_v,old_by,emp,name) values (p_day,p_flight,p_k,o.v,nv,o.name,me->>'emp',me->>'name');
      end if;
      insert into public.ajf_cs(day,flight,k,v,emp,name) values (p_day,p_flight,p_k,nv,me->>'emp',me->>'name')
      on conflict (day,flight,k) do update set v=excluded.v, emp=excluded.emp, name=excluded.name, at=now();
    end if;
  end if;
  delete from public.ajf_cs where day < today - 30;
  if random() < 0.02 then delete from public.ajf_cs_hist where at < now() - interval '90 days'; end if;
  return jsonb_build_object('s','ok','name',me->>'name');
end $$;

-- قراءة سجل رحلة (لمدالله فقط)
create or replace function public.ajf_cs_hist_get(p_token text, p_device text, p_day date, p_flight text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me jsonb;
begin
  me := to_jsonb(public.ajf_me(p_token => p_token, p_device => p_device));
  if me is null or coalesce(me->>'emp','') = '' or me->>'s' = 'out' then return jsonb_build_object('s','out'); end if;
  if me->>'emp' <> '<OWNER_EMP>' then return jsonb_build_object('s','denied'); end if;
  return jsonb_build_object('s','ok','rows',coalesce((select jsonb_agg(jsonb_build_object('k',k,'o',old_v,'n',new_v,'ob',old_by,'by',coalesce(name,emp),
      'at',to_char(at at time zone 'Asia/Riyadh','HH24:MI:SS')) order by at, id)
    from public.ajf_cs_hist where day = p_day and flight = p_flight),'[]'::jsonb));
end $$;

revoke all on function public.ajf_cs_set(text,text,date,text,text,text), public.ajf_cs_hist_get(text,text,date,text) from public, anon, authenticated;
grant execute on function public.ajf_cs_set(text,text,date,text,text,text), public.ajf_cs_hist_get(text,text,date,text) to anon, authenticated;
