-- Guardar solo la referencia de la impresión elegida. No se admiten URL ni imágenes externas.
alter table lsf_privado.piezas add column swu text
  check (swu is null or (tipo='carta' and swu ~ '^[0-9a-f]{24}$'));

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
      'swu',swu,'variante',variante,'firmada',firmada,'conFoto',foto is not null) order by actualizado desc),'[]'::jsonb)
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
      insert into lsf_privado.piezas(usuario,tipo,titulo,obra,firma,evento,firmada,foto,variante,swu)
        values(u,pieza->>'tipo',btrim(pieza->>'titulo'),pieza->>'obra',pieza->>'firma',
          pieza->>'evento',(pieza->>'firmada')::boolean,pieza->>'foto',pieza->>'variante',pieza->>'swu')
        returning to_jsonb(id) into resultado;
    else
      update lsf_privado.piezas set titulo=btrim(pieza->>'titulo'),tipo=pieza->>'tipo',
        obra=pieza->>'obra',firma=pieza->>'firma',evento=pieza->>'evento',
        firmada=(pieza->>'firmada')::boolean,actualizado=now(),
        swu=case when pieza->>'tipo'<>'carta' then null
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
