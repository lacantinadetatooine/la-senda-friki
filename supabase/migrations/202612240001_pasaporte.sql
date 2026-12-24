-- Solo las funciones públicas concedidas a usuarios autenticados acceden a estas tablas.
begin;
create schema lsf_privado;
revoke all on schema lsf_privado from public, anon, authenticated;
create table lsf_privado.preferencias (
  usuario uuid primary key references auth.users(id) on delete cascade,
  alias text not null default '' check (length(alias)<=40),
  avisos boolean not null default false,
  semanal boolean not null default false,
  eventos text[] not null default '{}',
  avisos_desde timestamptz,
  semanal_desde timestamptz,
  modificado timestamptz not null default now()
);
create table lsf_privado.accesos (
  usuario uuid primary key references auth.users(id) on delete cascade,
  plan text not null check (plan in ('beta','premium')),
  desde timestamptz not null default now(),
  hasta timestamptz not null,
  revocado boolean not null default false,
  check(hasta>desde)
);
create table lsf_privado.piezas (
  id uuid primary key default gen_random_uuid(),
  usuario uuid not null references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('comic','funko','carta')),
  titulo text not null check (length(btrim(titulo)) between 1 and 100),
  obra text not null check (length(obra)<=100),
  firma text not null check (length(firma)<=100),
  evento text not null check (length(evento)<=150),
  firmada boolean not null default false,
  foto text check (length(foto) between 40 and 180000 and
    left(foto,27)='data:image/jpeg;base64,/9j/' and right(decode(substr(foto,24),'base64')::text,4)='ffd9'),
  actualizado timestamptz not null default now()
);
create index lsf_por_cuenta on lsf_privado.piezas (usuario, actualizado desc);
alter table lsf_privado.accesos enable row level security;
alter table lsf_privado.preferencias enable row level security;
alter table lsf_privado.piezas enable row level security;
revoke all on all tables in schema lsf_privado from public, anon, authenticated;

create function public.lsf_cuenta() returns jsonb language plpgsql security definer
set search_path = '' as $$
declare u uuid := auth.uid(); datos jsonb; acceso jsonb;
begin
  if u is null then raise insufficient_privilege; end if;
  select jsonb_build_object('alias',alias,'avisos',avisos,'semanal',semanal,'eventos',eventos)
    into datos from lsf_privado.preferencias where usuario=u;
  select jsonb_build_object('plan',plan,'hasta',hasta) into acceso
    from lsf_privado.accesos where usuario=u and not revocado and now()>=desde and now()<hasta;
  return coalesce(datos,'{"alias":"","avisos":false,"semanal":false,"eventos":[]}'::jsonb)
    || coalesce(acceso,'{"plan":"gratis"}'::jsonb);
end $$;

create function public.lsf_preferencias(apodo text, cambios boolean, boletin boolean, seguidos text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise insufficient_privilege; end if;
  if cardinality(seguidos)>100 or exists (select 1 from unnest(seguidos) s
      where s is null or s !~ '^[a-z0-9-]{1,150}$') or (cambios and cardinality(seguidos)=0)
      then raise exception 'eventos_invalidos'; end if;
  insert into lsf_privado.preferencias as previo
    (usuario,alias,avisos,semanal,eventos,avisos_desde,semanal_desde)
  values(u,btrim(apodo),cambios,boletin,seguidos,case when cambios then now() end,case when boletin then now() end)
  on conflict (usuario) do update set alias=excluded.alias,avisos=cambios,semanal=boletin,eventos=seguidos,
    avisos_desde=case when cambios then coalesce(previo.avisos_desde,now()) end,
    semanal_desde=case when boletin then coalesce(previo.semanal_desde,now()) end,
    modificado=now();
  return public.lsf_cuenta();
end $$;

create function public.lsf_pasaporte(accion text, pieza jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); clave uuid; resultado jsonb;
begin
  if u is null or not exists(select 1 from lsf_privado.accesos where usuario=u
       and not revocado and desde<=now() and hasta>now()) then raise insufficient_privilege; end if;
  clave := (pieza->>'id')::uuid;
  if accion='lista' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'tipo',tipo,'titulo',titulo,'obra',obra,'firma',firma,'evento',evento,
      'firmada',firmada,'conFoto',foto is not null) order by actualizado desc),'[]'::jsonb)
      into resultado from lsf_privado.piezas where usuario=u;
    return resultado;
  elsif accion='foto' then
    select to_jsonb(foto) into resultado from lsf_privado.piezas where usuario=u and id=clave;
  elsif accion='borrar' then
    delete from lsf_privado.piezas where usuario=u and id=clave returning to_jsonb(id) into resultado;
  elsif accion='guardar' then
    if clave is null then
      perform 1 from lsf_privado.accesos where usuario=u for update;
      if (select count(*) from lsf_privado.piezas where usuario=u)>=30 then raise exception 'limite_piezas'; end if;
      insert into lsf_privado.piezas(usuario,tipo,titulo,obra,firma,evento,firmada,foto)
        values(u,pieza->>'tipo',btrim(pieza->>'titulo'),pieza->>'obra',pieza->>'firma',
          pieza->>'evento',(pieza->>'firmada')::boolean,pieza->>'foto')
        returning to_jsonb(id) into resultado;
    else
      update lsf_privado.piezas set titulo=btrim(pieza->>'titulo'),tipo=pieza->>'tipo',
        obra=pieza->>'obra',firma=pieza->>'firma',evento=pieza->>'evento',
        firmada=(pieza->>'firmada')::boolean,actualizado=now(),
        foto=case when pieza ? 'foto' then pieza->>'foto' else foto end
        where usuario=u and id=clave returning to_jsonb(id) into resultado;
    end if;
  else raise exception 'accion_invalida';
  end if;
  if not found then raise exception 'pieza_no_disponible'; end if;
  return resultado;
end $$;

-- El titular puede borrar su colección incluso si su suscripción ha vencido.
create function public.lsf_vaciar_pasaporte(confirmacion text) returns void language plpgsql
security definer set search_path = '' as $$
begin
  if auth.uid() is null or confirmacion is distinct from 'BORRAR' then raise insufficient_privilege; end if;
  delete from lsf_privado.piezas where usuario=auth.uid();
end $$;
revoke all on function public.lsf_cuenta(), public.lsf_preferencias(text,boolean,boolean,text[]),
  public.lsf_pasaporte(text,jsonb), public.lsf_vaciar_pasaporte(text) from public, anon, authenticated;
grant execute on function public.lsf_cuenta(), public.lsf_preferencias(text,boolean,boolean,text[]),
  public.lsf_pasaporte(text,jsonb), public.lsf_vaciar_pasaporte(text) to authenticated;
commit;
