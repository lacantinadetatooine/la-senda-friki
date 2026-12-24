-- Invitaciones de prueba administradas fuera de la web. Sin pagos ni renovación automática.
begin;
create table lsf_privado.invitaciones (
  huella bytea primary key,
  caduca timestamptz not null,
  usada timestamptz,
  correo_hash bytea
);
alter table lsf_privado.invitaciones enable row level security;
revoke all on lsf_privado.invitaciones from public, anon, authenticated;
create function public.lsf_activar_beta(codigo text) returns jsonb language plpgsql
security definer set search_path = '' as $$
declare u uuid := auth.uid(); correo text;
begin
  select lower(email) into correo from auth.users where id=u and email_confirmed_at is not null;
  if correo is null then raise insufficient_privilege; end if;
  update lsf_privado.invitaciones set usada=now()
    where huella=sha256(convert_to(btrim(codigo),'UTF8')) and caduca>now() and usada is null
      and (correo_hash is null or correo_hash=sha256(convert_to(correo,'UTF8')));
  if not found then raise exception 'invitacion_invalida'; end if;
  insert into lsf_privado.accesos as acceso(usuario,plan,hasta)
    values(u,'beta',now()+interval '180 days')
    on conflict(usuario) do update set plan='beta', desde=now(), hasta=excluded.hasta, revocado=false
    where acceso.hasta<=now() or acceso.revocado;
  if not found then raise exception 'acceso_existente'; end if;
  return public.lsf_cuenta();
end $$;
revoke all on function public.lsf_activar_beta(text) from public,anon,authenticated;
grant execute on function public.lsf_activar_beta(text) to authenticated;
commit;
