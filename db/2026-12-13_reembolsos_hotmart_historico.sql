insert into public.reembolsos_hotmart (tx, tipo, quando)
select t.tx, 'REFUNDED_HISTORICO', least(fe.ts + interval '7 days', now())
from unnest(array['HP2726552789','HP3060948845','HP3684996237','HP2397486331','HP4287914208','HP1213484794','HP0176388939','HP2594765638','HP1643577701','HP1146866871','HP1819576515']) t(tx)
join public.funnel_events fe on fe.event='purchase' and split_part(fe.detail,':',2)=t.tx
on conflict (tx) do nothing;
