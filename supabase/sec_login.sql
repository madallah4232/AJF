-- 2026-12-04: تقوية الدخول (فحص الأمان)
-- شغّل هذا الملف مرة واحدة في Supabase: SQL Editor ← New query ← الصق ← Run
-- آمن ويتكرر تشغيله. ما يمسح أي حساب ولا رقم سري ولا جهاز معتمد، والدخول للموظف يبقى نفس الشي.
--  1) بعد «إعادة تعيين الرقم السري»: جوال الموظف المعتمد يكمل عادي، لكن أي جوال جديد يختار الرقم السري يحتاج موافقتك
--  2) المحاولات الغلط تنقفل على الجهاز/الشبكة اللي تحاول (5 محاولات = 15 دقيقة)، فما أحد يقدر يقفل حسابك من جواله
--     والحساب نفسه ما ينقفل إلا بعد 30 محاولة غلط من أماكن مختلفة (حماية من التخمين الموزّع)
--  3) فحص الأرقام الوظيفية بشاشة الدخول محدود: 30 رقم بالساعة لكل شبكة، عشان ما أحد يجرّب الأرقام كلها

create table if not exists public.ajf_rl (
  k        text primary key,
  n        int not null default 0,
  reset_at timestamptz not null default now()
);
alter table public.ajf_rl enable row level security;
revoke all on public.ajf_rl from public, anon, authenticated;

-- عنوان الشبكة اللي جاي منها الطلب (Supabase يمرّره في الهيدر)
create or replace function public.ajf__ip()
returns text language plpgsql stable security definer set search_path = public as $$
declare h json; v text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  v := coalesce(h->>'cf-connecting-ip', split_part(coalesce(h->>'x-forwarded-for',''), ',', 1), h->>'x-real-ip', '');
  v := trim(v);
  return case when v = '' then 'na' else left(v, 64) end;
end $$;

-- عدّاد: يرجّع العدد الحالي داخل النافذة (ويزيده إذا p_add)
create or replace function public.ajf__rl(p_k text, p_win interval, p_add boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare r public.ajf_rl;
begin
  select * into r from ajf_rl where k = p_k for update;
  if not found then
    if not p_add then return 0; end if;
    insert into ajf_rl(k, n, reset_at) values (p_k, 1, now() + p_win) on conflict (k) do update set n = ajf_rl.n + 1;
    return 1;
  end if;
  if r.reset_at < now() then
    if not p_add then return 0; end if;
    update ajf_rl set n = 1, reset_at = now() + p_win where k = p_k; return 1;
  end if;
  if p_add then update ajf_rl set n = n + 1 where k = p_k; return r.n + 1; end if;
  return r.n;
end $$;
revoke all on function public.ajf__ip(), public.ajf__rl(text, interval, boolean) from public, anon, authenticated;

-- (3) فحص الرقم الوظيفي: نفس الرد السابق، بس بحد 30 بالساعة لكل شبكة
create or replace function public.ajf_check(p_emp text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if public.ajf__rl('chk:' || public.ajf__ip(), interval '1 hour') > 30 then
    return json_build_object('s', 'slow');
  end if;
  delete from ajf_rl where reset_at < now() - interval '1 day';
  return ((public.ajf_check_full(p_emp))::jsonb - 'name' - 'title')::json;
end $$;
revoke all on function public.ajf_check(text) from public;
grant execute on function public.ajf_check(text) to anon, authenticated;

-- (1) و (2) الدخول
CREATE OR REPLACE FUNCTION public.ajf_login(p_emp text, p_pass text, p_device text, p_label text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare e public.employees; d public.devices; tok text; v_emp text:=upper(trim(coalesce(p_emp,''))); newacct boolean:=false;
        ipk text; nf int; lk public.ajf_rl;
begin
  if coalesce(length(p_device),0) not between 16 and 80 then return json_build_object('s','bad'); end if;
  ipk := 'lf:' || v_emp || ':' || public.ajf__ip();
  -- قفل هذا الجهاز/الشبكة فقط
  select * into lk from ajf_rl where k = ipk;
  if found and lk.n >= 5 and lk.reset_at > now() then
    return json_build_object('s','locked','min',ceil(extract(epoch from lk.reset_at-now())/60));
  end if;
  select * into e from employees where emp=v_emp for update;
  if not found or not e.active then return json_build_object('s','bad'); end if;
  -- قفل الحساب كامل (بعد 30 محاولة غلط من أماكن مختلفة)
  if e.locked_until is not null and e.locked_until>now() then return json_build_object('s','locked','min',ceil(extract(epoch from e.locked_until-now())/60)); end if;
  if e.pass_hash is null then
    if coalesce(length(p_pass),0)<6 then return json_build_object('s','weak'); end if;
    update employees set pass_hash=crypt(p_pass,gen_salt('bf',10)),activated_at=now(),fails=0 where emp=v_emp;
    newacct:=true;
  elsif crypt(coalesce(p_pass,''),e.pass_hash)<>e.pass_hash then
    nf := public.ajf__rl(ipk, interval '15 minutes');
    if nf >= 5 then update ajf_rl set reset_at = now() + interval '15 minutes' where k = ipk; end if;
    update employees set fails=case when fails+1>=30 then 0 else fails+1 end,
      locked_until=case when fails+1>=30 then now()+interval '15 minutes' else locked_until end where emp=v_emp;
    if nf >= 5 then return json_build_object('s','locked','min',15); end if;
    return json_build_object('s','bad');
  else
    update employees set fails=0 where emp=v_emp;
    delete from ajf_rl where k = ipk;
  end if;
  insert into devices(emp,device,label,first_login) values(v_emp,p_device,left(coalesce(p_label,''),200),newacct) on conflict(emp,device) do nothing;
  select * into d from devices where emp=v_emp and device=p_device;
  -- أول جهاز للمشرف يُعتمد تلقائياً (تهيئة النظام)
  if d.status='pending' and e.is_admin and not exists(select 1 from devices where emp=v_emp and status='approved') then
    update devices set status='approved',decided_at=now() where id=d.id; d.status:='approved';
  end if;
  -- موظف سبق اعتماده: جوال جديد يدخل بالرقم السري الصحيح يُعتمد تلقائياً
  -- إلا إذا الرقم السري انكتب الحين لأول مرة (بعد إعادة التعيين) — هنا الجوال الجديد يحتاج موافقة المشرف
  if d.status='pending' and not newacct and exists(select 1 from devices where emp=v_emp and status='approved' and id<>d.id) then
    update devices set status='approved',decided_at=now(),auto=true where id=d.id; d.status:='approved';
    -- جوال واحد شغّال للموظف: الجوال القديم يطلع تلقائياً (المشرف مستثنى)
    if not e.is_admin then
      delete from sessions where emp=v_emp and device<>p_device;
      delete from devices where emp=v_emp and status='approved' and id<>d.id;
    end if;
  end if;
  if d.status='rejected' then return json_build_object('s','rejected'); end if;
  if d.status<>'approved' then return json_build_object('s','pending','new',newacct); end if;
  tok:=encode(gen_random_bytes(32),'hex');
  insert into sessions(token_hash,emp,device,expires_at) values(ajf__h(tok),v_emp,p_device,now()+interval '365 days');
  update devices set last_seen=now() where id=d.id;
  delete from sessions where expires_at<now();
  return json_build_object('s','ok','token',tok,'name',e.name,'admin',e.is_admin);
end $function$;
