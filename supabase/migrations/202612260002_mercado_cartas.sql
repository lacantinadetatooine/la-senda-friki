-- Solo códigos normalizados de impresión y acabado. Sin precios, URL ni imágenes.
alter table lsf_privado.piezas add column mercado text
  check (mercado is null or (
    tipo='carta' and swu is null and length(mercado) <= 90 and
    mercado ~ '^(op:[0-9]{1,10}:(normal|foil|base)|mtg:[a-z0-9]{2,8}:[a-zA-Z0-9-]{1,15}:[a-z]{2,3}:(nonfoil|foil|etched)|pkm:[a-zA-Z0-9.]{1,20}-[a-zA-Z0-9.]{1,15}:[a-zA-Z0-9-]{1,32})$'
  ));

-- La versión anterior solo conservaba la última modificación.
alter table lsf_privado.piezas
  add column creado timestamptz,
  add column autor text check (length(autor)<=100),
  add column rareza text check (length(rareza)<=60),
  add column posicion integer check (posicion between 1 and 999999);
update lsf_privado.piezas set creado=actualizado where creado is null;
alter table lsf_privado.piezas alter column creado set default now(),
  alter column creado set not null;

-- Mantener los permisos de la función privada y el contrato de clientes anteriores.
create or replace function lsf_privado.lsf_pasaporte(accion text, pieza jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); clave uuid; resultado jsonb;
begin
  if u is null or not exists(select 1 from lsf_privado.accesos where usuario=u
       and not revocado and desde<=now() and hasta>now()) then raise insufficient_privilege; end if;
  clave := (pieza->>'id')::uuid;
  if accion='lista' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'tipo',tipo,'titulo',titulo,'obra',obra,'firma',firma,'evento',evento,
      'autor',autor,'rareza',rareza,'posicion',posicion,'creado',creado,
      'swu',swu,'mercado',mercado,'variante',variante,'firmada',firmada,'conFoto',foto is not null) order by creado desc, id),'[]'::jsonb)
      into resultado from lsf_privado.piezas where usuario=u;
    return resultado;
  elsif accion='foto' then
    select to_jsonb(foto) into resultado from lsf_privado.piezas where usuario=u and id=clave;
  elsif accion='borrar' then
    delete from lsf_privado.piezas where usuario=u and id=clave returning to_jsonb(id) into resultado;
  elsif accion='guardar' then
    if clave is null then
      if pieza->>'tipo'<>'carta' then
        perform 1 from lsf_privado.accesos where usuario=u for update;
        if (select count(*) from lsf_privado.piezas where usuario=u and tipo<>'carta')>=30
          then raise exception 'limite_piezas'; end if;
      end if;
      insert into lsf_privado.piezas(usuario,tipo,titulo,obra,firma,evento,firmada,foto,variante,swu,mercado,autor,rareza,posicion)
        values(u,pieza->>'tipo',btrim(pieza->>'titulo'),pieza->>'obra',pieza->>'firma',
          pieza->>'evento',(pieza->>'firmada')::boolean,pieza->>'foto',pieza->>'variante',pieza->>'swu',pieza->>'mercado',
          pieza->>'autor',pieza->>'rareza',(pieza->>'posicion')::integer)
        returning to_jsonb(id) into resultado;
    else
      update lsf_privado.piezas set titulo=btrim(pieza->>'titulo'),tipo=pieza->>'tipo',
        obra=pieza->>'obra',firma=pieza->>'firma',evento=pieza->>'evento',
        firmada=(pieza->>'firmada')::boolean,actualizado=now(),
        autor=case when pieza->>'tipo'<>'carta' then null
          when pieza ? 'autor' then pieza->>'autor' else autor end,
        rareza=case when pieza->>'tipo'<>'carta' then null
          when pieza ? 'rareza' then pieza->>'rareza' else rareza end,
        posicion=case when pieza ? 'posicion' then (pieza->>'posicion')::integer else posicion end,
        mercado=case when pieza->>'tipo'<>'carta' or pieza->>'swu' is not null then null
          when pieza ? 'mercado' then pieza->>'mercado'
          when pieza->>'foto' is not null then null else mercado end,
        swu=case when pieza->>'tipo'<>'carta' or pieza->>'mercado' is not null then null
          when pieza ? 'swu' then pieza->>'swu' else swu end,
        variante=case when pieza->>'tipo'<>'carta' then null
          when pieza ? 'variante' then pieza->>'variante' else variante end,
        foto=case when pieza ? 'foto' then pieza->>'foto' else foto end
        where usuario=u and id=clave returning to_jsonb(id) into resultado;
    end if;
  else raise exception 'accion_invalida';
  end if;
  if not found then raise exception 'pieza_no_disponible'; end if;
  return resultado;
end $$;
