-- Las operaciones elevadas se mantienen en el esquema privado.
begin;
alter function public.lsf_cuenta() set schema lsf_privado;
alter function public.lsf_pasaporte(text,jsonb) set schema lsf_privado;
alter function public.lsf_preferencias(text,boolean,boolean,text[]) set schema lsf_privado;
alter function public.lsf_activar_beta(text) set schema lsf_privado;
alter function public.lsf_vaciar_pasaporte(text) set schema lsf_privado;
grant usage on schema lsf_privado to authenticated;
-- Las tablas siguen sin permisos de acceso directo.
create index lsf_por_correo on lsf_privado.invitaciones(correo_hash)
  where correo_hash is not null and usada is null;
create function lsf_privado.reservar_si_procede() returns void language plpgsql
security definer set search_path = '' as $$
declare u uuid := auth.uid(); h bytea;
begin
  if u is null then raise insufficient_privilege; end if;
  if exists(select from lsf_privado.accesos where usuario=u) then return; end if;
  select sha256(convert_to(lower(email),'UTF8')) into h from auth.users
    where id=u and email_confirmed_at is not null and email is not null;
  if h is null then return; end if;
  update lsf_privado.invitaciones set usada=now()
    where correo_hash=h and caduca>now() and usada is null;
  if found then
    insert into lsf_privado.accesos(usuario,plan,hasta) values (u,'beta',now()+interval '180 days')
    on conflict(usuario) do nothing;
  end if;
end $$;
revoke all on function lsf_privado.reservar_si_procede() from public, anon, authenticated;
grant execute on function lsf_privado.reservar_si_procede() to authenticated;
create function public.lsf_cuenta() returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  perform lsf_privado.reservar_si_procede();
  return lsf_privado.lsf_cuenta();
end $$;
create function public.lsf_pasaporte(accion text,pieza jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
  select lsf_privado.lsf_pasaporte(accion,pieza);
$$;
create function public.lsf_preferencias(apodo text,cambios boolean,boletin boolean,seguidos text[])
returns jsonb language sql security invoker set search_path='' as $$
  select lsf_privado.lsf_preferencias(apodo,cambios,boletin,seguidos);
$$;
create function public.lsf_activar_beta(codigo text)
returns jsonb language sql security invoker set search_path='' as $$
  select lsf_privado.lsf_activar_beta(codigo);
$$;
create function public.lsf_vaciar_pasaporte(confirmacion text)
returns void language sql security invoker set search_path='' as $$
  select lsf_privado.lsf_vaciar_pasaporte(confirmacion);
$$;
revoke all on function public.lsf_cuenta(), public.lsf_preferencias(text,boolean,boolean,text[]),
  public.lsf_pasaporte(text,jsonb), public.lsf_vaciar_pasaporte(text), public.lsf_activar_beta(text) from public, anon, authenticated;
grant execute on function public.lsf_cuenta(), public.lsf_preferencias(text,boolean,boolean,text[]),
  public.lsf_pasaporte(text,jsonb), public.lsf_vaciar_pasaporte(text), public.lsf_activar_beta(text) to authenticated;
commit;
