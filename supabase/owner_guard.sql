-- 2026-12-18: تقوية صلاحيات الإعدادات المحمية (فحص الأمان)
-- شغّل هذا الملف مرة واحدة في Supabase: SQL Editor ← New query ← الصق ← Run
-- آمن ويتكرر تشغيله. ما يمسح ولا يغيّر أي بيانات أو حساب أو رقم سري أو جهاز معتمد.
-- يعدّل الدوال الموجودة عندك نفسها بإضافة سطر فحص، ولو ما لقى المكان المتوقع يوقف بدون أي تغيير.
--  1) صلاحية اشتراطات السفر ومفاتيح النماذج وخطوط اليد: التعديل لمدالله فقط (حتى المشرفين لا)
--  2) بيانات توزيع العمل والترحيل: القراءة للمشرفين فقط
--  3) الرقم السري الجديد: 8 خانات على الأقل من الخادم كذلك (الأرقام الحالية ما تتأثر)
do $guard$
declare
  d text; n text; r record;
begin
  for r in select * from (values
    ('public.ajf_cfg_set(text,text,text,jsonb)', 'insert into public.ajf_cfg(k,v,by)', 'owner_guard',
     $a$/*owner_guard*/ if p_k in ('tvp','hw_k','hwg_k','lc_k2','sm_k') and me->>'emp' <> '<OWNER_EMP>' then return jsonb_build_object('s','denied'); end if;
  insert into public.ajf_cfg(k,v,by)$a$),
    ('public.ajf_cfg_get(text,text,text)', $b$return jsonb_build_object('s','ok','v',$b$, 'sup_guard',
     $c$/*sup_guard*/ if p_k ~ '^(wd|trh)_' and me->>'emp' <> '<OWNER_EMP>' and not coalesce((me->>'admin')::boolean,false) then return jsonb_build_object('s','denied'); end if;
  return jsonb_build_object('s','ok','v',$c$),
    ('public.ajf_login(text,text,text,text)', $e$coalesce(length(p_pass),0)<6$e$, 'length(p_pass),0)<8', $f$coalesce(length(p_pass),0)<8$f$)
  ) as t(fn, anchor, mark, repl)
  loop
    d := pg_get_functiondef(r.fn::regprocedure);
    if position(r.mark in d) > 0 then continue; end if;          -- مضاف من قبل
    if (length(d) - length(replace(d, r.anchor, ''))) / length(r.anchor) <> 1 then
      raise exception 'ما تغيّر شي: الدالة % مختلفة عن المتوقع', r.fn;
    end if;
    n := replace(d, r.anchor, r.repl);
    execute n;
  end loop;
end $guard$;
select 'تم ✅' as "النتيجة";
