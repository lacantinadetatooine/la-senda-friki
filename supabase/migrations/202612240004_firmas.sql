-- El catálogo se carga desde la revisión privada. No publicar perfiles en el repositorio.
begin;
create table lsf_privado.invitados (
  evento text primary key,
  inicio date not null,
  fin date not null check(fin>=inicio),
  revision date not null,
  perfiles jsonb not null check (jsonb_typeof(perfiles)='array')
);
alter table lsf_privado.invitados enable row level security;
revoke all on lsf_privado.invitados from public, anon, authenticated;
alter table lsf_privado.piezas add column preparada boolean not null default false;

create function lsf_privado.revisar_mochila() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.evento is distinct from old.evento or new.firmada or new.evento='' then
    new.preparada := false;
  end if;
  return new;
end $$;
revoke all on function lsf_privado.revisar_mochila() from public, anon, authenticated;
create trigger al_editar_pieza before update on lsf_privado.piezas
  for each row execute function lsf_privado.revisar_mochila();

create function lsf_privado.firmas(operacion text, pieza_id uuid, edicion text, lista boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid := auth.uid(); hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  if u is null or not exists(select 1 from lsf_privado.accesos where usuario=u
       and not revocado and desde<=now() and hasta>now()) then raise insufficient_privilege; end if;
  if operacion='consultar' then
    return jsonb_build_object(
      'hoy',hoy,
      'catalogo',coalesce((select jsonb_agg(to_jsonb(i) order by inicio,evento)
        from lsf_privado.invitados i where fin>=hoy and revision<=hoy),'[]'::jsonb),
      'preparadas',coalesce((select jsonb_agg(id) from lsf_privado.piezas
        where usuario=u and preparada and not firmada),'[]'::jsonb));
  elsif operacion='preparar' and edicion<>'' and lista is not null then
    update lsf_privado.piezas set preparada=lista
      where usuario=u and id=pieza_id and evento=edicion and not firmada;
    if not found then raise exception 'pieza_no_disponible'; end if;
    return to_jsonb(lista);
  end if;
  raise exception 'accion_invalida';
end $$;
create function public.lsf_firmas(operacion text default 'consultar', pieza_id uuid default null,
  edicion text default null, lista boolean default null)
returns jsonb language sql security invoker set search_path='' as $$
  select lsf_privado.firmas(operacion,pieza_id,edicion,lista);
$$;
revoke all on function lsf_privado.firmas(text,uuid,text,boolean),
  public.lsf_firmas(text,uuid,text,boolean) from public, anon, authenticated;
grant execute on function lsf_privado.firmas(text,uuid,text,boolean),
  public.lsf_firmas(text,uuid,text,boolean) to authenticated;
commit;
