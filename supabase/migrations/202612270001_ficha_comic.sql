-- La firma elegida permanece en firma. La edición y sus créditos
-- pertenecen a la pieza privada y no conceden acceso adicional.
alter table lsf_privado.piezas add column comic jsonb
  check (comic is null or (tipo='comic' and jsonb_typeof(comic)='object'
    and octet_length(comic::text)<=12000
    and jsonb_typeof(comic->'creditos')='array'
    and jsonb_array_length(comic->'creditos')<=32
    and not jsonb_path_exists(comic, 'strict $.creditos[*] ? (@.type() != "array" || @.size() != 2)')
    and not jsonb_path_exists(comic, 'strict $.creditos[*][*] ? (@.type() != "string")')
    and comic ? 'creditos'));

create or replace function lsf_privado.lsf_pasaporte(accion text, pieza jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); clave uuid; resultado jsonb;
begin
  if u is null or not exists(select 1 from lsf_privado.accesos where usuario=u
       and not revocado and desde<=now() and hasta>now()) then raise insufficient_privilege; end if;
  clave := (pieza->>'id')::uuid;
  if accion='lista' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'tipo',tipo,'comic',comic,'titulo',titulo,'obra',obra,'firma',firma,'evento',evento,
      'rolFirma',rol_firma,'firmaExtra',firma_extra,'rolExtra',rol_extra,'eventoExtra',evento_extra,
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
      insert into lsf_privado.piezas(usuario,tipo,titulo,obra,firma,evento,firmada,foto,variante,swu,mercado,autor,rareza,posicion,
          rol_firma,firma_extra,rol_extra,evento_extra,comic)
        values(u,pieza->>'tipo',btrim(pieza->>'titulo'),pieza->>'obra',pieza->>'firma',
          pieza->>'evento',(pieza->>'firmada')::boolean,pieza->>'foto',pieza->>'variante',pieza->>'swu',pieza->>'mercado',
          pieza->>'autor',pieza->>'rareza',(pieza->>'posicion')::integer,
          pieza->>'rolFirma',pieza->>'firmaExtra',pieza->>'rolExtra',pieza->>'eventoExtra',nullif(pieza->'comic','null'::jsonb))
        returning to_jsonb(id) into resultado;
    else
      update lsf_privado.piezas set titulo=btrim(pieza->>'titulo'),tipo=pieza->>'tipo',
        obra=pieza->>'obra',firma=pieza->>'firma',evento=pieza->>'evento',
        firmada=(pieza->>'firmada')::boolean,actualizado=now(),
        comic=case when pieza->>'tipo'<>'comic' then null
          when pieza ? 'comic' then nullif(pieza->'comic','null'::jsonb) else comic end,
        rol_firma=case when pieza->>'tipo'<>'carta' then null
          when pieza ? 'rolFirma' then pieza->>'rolFirma' else rol_firma end,
        firma_extra=case when pieza->>'tipo'<>'carta' then null
          when pieza ? 'firmaExtra' then pieza->>'firmaExtra' else firma_extra end,
        rol_extra=case when pieza->>'tipo'<>'carta' then null
          when pieza ? 'rolExtra' then pieza->>'rolExtra' else rol_extra end,
        evento_extra=case when pieza->>'tipo'<>'carta' then null
          when pieza ? 'eventoExtra' then pieza->>'eventoExtra' else evento_extra end,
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
