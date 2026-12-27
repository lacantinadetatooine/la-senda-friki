-- Una única transacción para las ediciones elegidas en la galería.
-- Las firmas, eventos y fotos propias se gestionan por ejemplar.
create or replace function lsf_privado.lsf_pasaporte(accion text, pieza jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); clave uuid; resultado jsonb;
  alta jsonb; ficha jsonb; cantidad integer := 0;
begin
  if u is null or not exists(select 1 from lsf_privado.accesos where usuario=u
       and not revocado and desde<=now() and hasta>now()) then raise insufficient_privilege; end if;
  clave := (pieza->>'id')::uuid;
  if accion='lista' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'tipo',tipo,'comic',comic,'funko',funko,'titulo',titulo,'obra',obra,'firma',firma,'evento',evento,
      'rolFirma',rol_firma,'firmaExtra',firma_extra,'rolExtra',rol_extra,'eventoExtra',evento_extra,
      'autor',autor,'rareza',rareza,'posicion',posicion,'creado',creado,
      'swu',swu,'mercado',mercado,'variante',variante,'firmada',firmada,'conFoto',foto is not null) order by creado desc, id),'[]'::jsonb)
      into resultado from lsf_privado.piezas where usuario=u;
    return resultado;
  elsif accion='foto' then
    select to_jsonb(foto) into resultado from lsf_privado.piezas where usuario=u and id=clave;
  elsif accion='borrar' then
    delete from lsf_privado.piezas where usuario=u and id=clave returning to_jsonb(id) into resultado;
  elsif accion='guardar_comics' then
    if jsonb_typeof(pieza->'comics') is distinct from 'array' then
      raise exception 'lote_invalido';
    end if;
    -- Serializar las altas de esta cuenta, incluidos los reintentos tras un corte.
    perform 1 from lsf_privado.accesos where usuario=u for update;
    for alta in select value from jsonb_array_elements(pieza->'comics') loop
      ficha := alta->'comic';
      if jsonb_typeof(ficha) is distinct from 'object' then raise exception 'ficha_invalida'; end if;
      if exists (
        select 1 from lsf_privado.piezas p
        where p.usuario=u and p.tipo='comic' and p.comic is not null and
          case
            when nullif(ficha->>'codigo','') is not null then p.comic->>'codigo'=ficha->>'codigo'
            when nullif(ficha->>'libro','') is not null then p.comic->>'libro'=ficha->>'libro'
            when nullif(ficha->>'google','') is not null then p.comic->>'google'=ficha->>'google'
            else p.titulo=btrim(alta->>'titulo')
              and coalesce(p.comic->>'editorial','')=coalesce(ficha->>'editorial','')
              and coalesce(p.comic->>'fecha','')=coalesce(ficha->>'fecha','')
              and coalesce(p.comic->>'formato','')=coalesce(ficha->>'formato','')
          end
      ) then continue; end if;
      insert into lsf_privado.piezas(usuario,tipo,titulo,obra,comic,firma,evento,firmada)
        values(u,'comic',btrim(alta->>'titulo'),coalesce(alta->>'obra',''),ficha,'','',false);
      cantidad := cantidad + 1;
    end loop;
    return jsonb_build_object('agregados',cantidad);
  elsif accion='guardar' then
    if clave is null then
      if pieza->>'tipo'<>'carta' then
        perform 1 from lsf_privado.accesos where usuario=u for update;
        if pieza->>'tipo'='funko' and (select count(*) from lsf_privado.piezas where usuario=u and tipo='funko')>=30
          then raise exception 'limite_piezas'; end if;
      end if;
      insert into lsf_privado.piezas(usuario,tipo,titulo,obra,firma,evento,firmada,foto,variante,swu,mercado,autor,rareza,posicion,
          rol_firma,firma_extra,rol_extra,evento_extra,comic,funko)
        values(u,pieza->>'tipo',btrim(pieza->>'titulo'),pieza->>'obra',pieza->>'firma',
          pieza->>'evento',(pieza->>'firmada')::boolean,pieza->>'foto',pieza->>'variante',pieza->>'swu',pieza->>'mercado',
          pieza->>'autor',pieza->>'rareza',(pieza->>'posicion')::integer,
          pieza->>'rolFirma',pieza->>'firmaExtra',pieza->>'rolExtra',pieza->>'eventoExtra',nullif(pieza->'comic','null'::jsonb),pieza->>'funko')
        returning to_jsonb(id) into resultado;
    else
      update lsf_privado.piezas set titulo=btrim(pieza->>'titulo'),tipo=pieza->>'tipo',
        obra=pieza->>'obra',firma=pieza->>'firma',evento=pieza->>'evento',
        firmada=(pieza->>'firmada')::boolean,actualizado=now(),
        funko=case when pieza->>'tipo'<>'funko' then null
          when pieza ? 'funko' then pieza->>'funko' else funko end,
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
