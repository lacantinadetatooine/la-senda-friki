-- Pruebas de aislamiento con cuentas ficticias. Todo se revierte al terminar.
begin;
insert into auth.users(id) values ('c1bba4ca-5261-47d7-af9b-cd49a16101a1'),('c1bba4ca-5261-47d7-af9b-cd49a16101a2'),('c1bba4ca-5261-47d7-af9b-cd49a16101a3');
insert into lsf_privado.accesos(usuario,plan,hasta) values
 ('c1bba4ca-5261-47d7-af9b-cd49a16101a1','beta',now()+interval '1 day'),
 ('c1bba4ca-5261-47d7-af9b-cd49a16101a2','premium',now()+interval '1 day');
set local role anon;
do $$ begin
  begin perform public.lsf_cuenta(); raise exception 'anon'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
do $$
declare id jsonb; foto text := 'data:image/jpeg;base64,'||encode(decode('ffd8ff01234567890123456789ffd9','hex'),'base64');
  p jsonb := '{"titulo":"Prueba","obra":"Obra","firma":"Persona","evento":"evento","tipo":"comic","firmada":false}';
begin
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101a3',true);
  if public.lsf_cuenta()->>'plan'<>'gratis' or (public.lsf_cuenta()->>'avisos')::boolean then raise exception 'plan'; end if;
  begin perform public.lsf_pasaporte('guardar',p); raise exception 'gratis'; exception when insufficient_privilege then null; end;
  begin perform * from lsf_privado.piezas; raise exception 'datos'; exception when insufficient_privilege then null; end;
  begin delete from lsf_privado.accesos; raise exception 'plan editable'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101a1',true);
  perform public.lsf_preferencias('Uno',true,true,array['cifimad']);
  if public.lsf_cuenta()->>'plan'<>'beta' then raise exception 'acceso perdido'; end if;
  id:=public.lsf_pasaporte('guardar',p || jsonb_build_object('foto',foto));
  p:=p || jsonb_build_object('id',id,'firmada',true);
  perform public.lsf_pasaporte('guardar',p);
  if public.lsf_pasaporte('foto',p) is distinct from to_jsonb(foto) or public.lsf_pasaporte('lista')->0->>'firmada'<>'true' then raise exception 'edicion'; end if;
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101a2',true);
  if public.lsf_pasaporte('lista')<>'[]'::jsonb or public.lsf_cuenta()->>'alias'<>'' then raise exception 'aislamiento'; end if;
  begin perform public.lsf_pasaporte('foto',p); raise exception 'lectura cruzada'; exception when raise_exception then if sqlerrm<>'pieza_no_disponible' then raise; end if; end;
  begin perform public.lsf_pasaporte('guardar',p); raise exception 'edición cruzada'; exception when raise_exception then if sqlerrm<>'pieza_no_disponible' then raise; end if; end;
  begin perform public.lsf_pasaporte('borrar',p); raise exception 'borrado cruzado'; exception when raise_exception then if sqlerrm<>'pieza_no_disponible' then raise; end if; end;
  perform public.lsf_vaciar_pasaporte('BORRAR');
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101a1',true);
  perform public.lsf_pasaporte('borrar',p);
  if public.lsf_pasaporte('lista')<>'[]'::jsonb then raise exception 'borrado'; end if;
end $$;
reset role;
update lsf_privado.accesos set revocado=true where usuario='c1bba4ca-5261-47d7-af9b-cd49a16101a1';
set local role authenticated;
do $$ begin
  perform set_config('request.jwt.claim.sub','c1bba4ca-5261-47d7-af9b-cd49a16101a1',true);
  begin perform public.lsf_pasaporte('lista'); raise exception 'revocado'; exception when insufficient_privilege then null; end;
end $$;
rollback;

-- El inicio de sesión reserva la beta únicamente al confirmar la dirección prevista.
begin;
insert into auth.users(id,email) values ('6eb0b6d5-51ae-4356-86fe-e397508a5228','test-pasaporte@example.invalid');
insert into lsf_privado.invitaciones (huella,correo_hash,caduca) values
 (sha256(convert_to(gen_random_uuid()::text,'UTF8')),sha256(convert_to('test-pasaporte@example.invalid','UTF8')), now()+interval '1 day');
set local role authenticated;
do $$ begin
  perform set_config('request.jwt.claim.sub','6eb0b6d5-51ae-4356-86fe-e397508a5228',true);
  if public.lsf_cuenta()->>'plan'<>'gratis' then raise exception 'correo no confirmado'; end if;
end $$;
reset role;
update auth.users set email_confirmed_at=now() where id='6eb0b6d5-51ae-4356-86fe-e397508a5228';
set local role authenticated;
do $$ begin
  perform set_config('request.jwt.claim.sub','6eb0b6d5-51ae-4356-86fe-e397508a5228',true);
  if public.lsf_cuenta()->>'plan'<>'beta' then raise exception 'reservada'; end if;
  perform public.lsf_pasaporte('lista');
end $$;
rollback;
