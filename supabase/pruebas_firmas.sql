begin;
insert into auth.users(id) values ('c1bba4ca-5261-47d7-af9b-cd49a16101f1'),('c1bba4ca-5261-47d7-af9b-cd49a16101f2'),('c1bba4ca-5261-47d7-af9b-cd49a16101f3');
insert into lsf_privado.accesos(usuario,plan,hasta) values
 ('c1bba4ca-5261-47d7-af9b-cd49a16101f1','beta',now()+interval '1 day'),
 ('c1bba4ca-5261-47d7-af9b-cd49a16101f2','premium',now()+interval '1 day');
insert into lsf_privado.invitados values
 ('prueba-futura',current_date+1,current_date+2,current_date,'[]'),
 ('prueba-pasada',current_date-6,current_date-4,current_date-7,'[]');
set local role anon;
do $$ begin
  begin perform public.lsf_firmas(); raise exception 'anon'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
do $$
declare pid uuid; datos jsonb; p jsonb := '{"titulo":"Prueba","obra":"Obra","firma":"Persona","evento":"evento","tipo":"carta","firmada":false}';
begin
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101f3',true);
  begin perform public.lsf_firmas(); raise exception 'gratis'; exception when insufficient_privilege then null; end;
  begin perform * from lsf_privado.invitados; raise exception 'tabla expuesta'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101f1',true);
  datos := public.lsf_firmas();
  if not (datos->'catalogo' @> '[{"evento":"prueba-futura"}]') or
       datos->'catalogo' @> '[{"evento":"prueba-pasada"}]' then raise exception 'edicion'; end if;
  pid := (public.lsf_pasaporte('guardar',p)#>>'{}')::uuid;
  perform public.lsf_firmas('preparar',pid,'evento',true);
  if not (public.lsf_firmas()->'preparadas' ? pid::text) then raise exception 'no guardada'; end if;
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101f2',true);
  if public.lsf_firmas()->'preparadas'<>'[]'::jsonb then raise exception 'lectura cruzada'; end if;
  begin perform public.lsf_firmas('preparar',pid,'evento',false); raise exception 'escritura cruzada';
  exception when raise_exception then if sqlerrm<>'pieza_no_disponible' then raise; end if; end;
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101f1',true);
  p := p || jsonb_build_object('id',pid,'evento','otra');
  perform public.lsf_pasaporte('guardar',p);
  if public.lsf_firmas()->'preparadas'<>'[]'::jsonb then raise exception 'cambio de evento'; end if;
  perform public.lsf_firmas('preparar',pid,'otra',true);
  perform public.lsf_pasaporte('guardar',p||'{"firmada":true}'::jsonb);
  if public.lsf_firmas()->'preparadas'<>'[]'::jsonb then raise exception 'firmada'; end if;
end $$;
reset role;
update lsf_privado.accesos set revocado=true where usuario='c1bba4ca-5261-47d7-af9b-cd49a16101f1';
set local role authenticated;
do $$ begin
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101f1',true);
  begin perform public.lsf_firmas(); raise exception 'revocado'; exception when insufficient_privilege then null; end;
end $$;
rollback;
