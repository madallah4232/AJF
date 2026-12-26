-- Manual Check-in & GATE: مشاركة المقاعد بين الكاونترات (مقعد وتسلسل فقط، بدون أسماء أو عفش). لمدالله ومن في قائمة ajf_cfg: mgp
-- إضافة مستقلة لا تغيّر أي جدول أو دالة موجودة. الحذف: drop function public.ajf_mg_sync(text,text,text,int,int,text,jsonb); drop table public.ajf_mg;
create table if not exists public.ajf_mg (
  fl text not null, dev text not null, emp text not null,
  ct int not null, cn int not null, ac text not null,
  s jsonb not null default '[]'::jsonb,           -- [{s: المقعد، q: التسلسل، h: 1 = يختاره الآن ولم يُقبل}]
  t0 timestamptz not null default clock_timestamp(), at timestamptz not null default clock_timestamp(),
  primary key (fl, dev)
);
alter table public.ajf_mg enable row level security;
revoke all on public.ajf_mg from public, anon, authenticated;

create or replace function public.ajf_mg_sync(p_token text, p_device text, p_fl text, p_ct int, p_cn int, p_ac text, p_s jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare e public.employees; mine jsonb; o jsonb; my0 timestamptz;
begin
  e := ajf__who(p_token, p_device);
  if e.emp is null then return jsonb_build_object('s','out'); end if;
  if e.emp <> '<OWNER_EMP>' and not coalesce((select v->'l' ? e.emp from ajf_cfg where k = 'mgp'), false) then return jsonb_build_object('s','denied'); end if;
  if p_fl is null or p_fl !~ '^[A-Z0-9]{2}[0-9]{1,4}-[A-Z]{3}-[0-9]{4}-[0-9]{2}-[0-9]{2}$' or p_cn is null or p_cn not between 1 and 3
     or p_ct is null or p_ct not between 1 and p_cn or p_ac is null or p_ac !~ '^[a-z0-9]{4,6}$'
     or p_s is null or jsonb_typeof(p_s) <> 'array' or jsonb_array_length(p_s) > 300 or length(p_s::text) > 20000
     or exists (select 1 from jsonb_array_elements(p_s) x where coalesce(x->>'s','') !~ '^[0-9]{1,2}[A-L]$'
                or coalesce(x->>'q','') !~ '^[0-9]{1,3}$' or coalesce(x->>'h','') !~ '^[01]$') then
    return jsonb_build_object('s','bad');
  end if;
  -- كاونتر واحد في كل لحظة: أول من يحجز المقعد يأخذه
  perform pg_advisory_xact_lock(hashtextextended('ajf_mg'||p_fl, 0));
  delete from ajf_mg where at < clock_timestamp() - interval '2 days';
  -- مقعد يختاره كاونتر آخر الآن يسقط إذا غاب جهازه دقيقتين، والمقبول يبقى دائمًا
  select coalesce(jsonb_agg(jsonb_build_object('s',x->>'s','q',(x->>'q')::int,'h',(x->>'h')::int)),'[]'::jsonb) into mine
    from jsonb_array_elements(p_s) x
   where x->>'h' = '0' or not exists (
     select 1 from ajf_mg m, jsonb_array_elements(m.s) y where m.fl = p_fl and m.dev <> p_device and y->>'s' = x->>'s'
        and (y->>'h' = '0' or m.at > clock_timestamp() - interval '2 minutes'));
  insert into ajf_mg as m (fl,dev,emp,ct,cn,ac,s) values (p_fl,p_device,e.emp,p_ct,p_cn,p_ac,mine)
    on conflict (fl,dev) do update set ct=excluded.ct, cn=excluded.cn, ac=excluded.ac, s=excluded.s, emp=excluded.emp, at=clock_timestamp()
    returning m.t0 into my0;
  select coalesce(jsonb_agg(jsonb_build_object('ct',m.ct,'cn',m.cn,'ac',m.ac,'e',m.t0 < my0,'a',m.at > clock_timestamp() - interval '5 minutes',
      's',(select coalesce(jsonb_agg(y),'[]'::jsonb) from jsonb_array_elements(m.s) y where y->>'h' = '0' or m.at > clock_timestamp() - interval '2 minutes'))
      order by m.t0),'[]'::jsonb) into o
    from ajf_mg m where m.fl = p_fl and m.dev <> p_device;
  return jsonb_build_object('s','ok','o',o);
end $$;
revoke all on function public.ajf_mg_sync(text,text,text,int,int,text,jsonb) from public, anon, authenticated;
grant execute on function public.ajf_mg_sync(text,text,text,int,int,text,jsonb) to anon, authenticated;
