-- =====================================================================
-- MIGRACIÓN: pasa los datos que hoy están en public.app_state (un solo
-- JSON) a las tablas nuevas, una fila por equipo / novedad / evento.
--
-- Antes: ejecuta 01_esquema.sql.
-- Es seguro: NO borra app_state, y se niega a correr si ya hay equipos
-- cargados (para no duplicar datos si lo ejecutas dos veces).
-- =====================================================================
do $$
declare
  p jsonb;
  n_eq int; n_nov int; n_his int; n_are int;
begin
  select payload into p from public.app_state where id = 'principal';
  if p is null then
    raise exception 'No hay datos en app_state (id = principal). Nada que migrar.';
  end if;
  if exists (select 1 from public.equipos) or exists (select 1 from public.novedades) then
    raise exception 'Las tablas nuevas ya tienen datos. Para volver a migrar, vacíalas primero.';
  end if;

  -- Áreas agregadas a mano
  insert into public.areas (nombre)
  select distinct trim(a) from jsonb_array_elements_text(coalesce(p->'areas','[]'::jsonb)) a
  where trim(a) <> '';
  get diagnostics n_are = row_count;

  -- Equipos
  insert into public.equipos (
    serial, grupo, estado, sede, area, cargo, cedula, usuario, tipo, marca, modelo, producto,
    placa, mac, ram, disco, disco_unidad, so, producto_cargador, sn_cargador, obs, acta, demo,
    bodega_hist, reasignacion_hist)
  select distinct on (e->>'serial')
    trim(e->>'serial'),
    case when e->>'grupo' in ('BACKUP','SOPORTE') then e->>'grupo' else 'INVENTARIO' end,
    coalesce(e->>'estado',''), coalesce(e->>'sede',''), coalesce(e->>'area',''), coalesce(e->>'cargo',''),
    coalesce(e->>'cedula',''), coalesce(e->>'usuario',''), coalesce(e->>'tipo',''), coalesce(e->>'marca',''),
    coalesce(e->>'modelo',''), coalesce(e->>'producto',''), coalesce(e->>'activo',''), coalesce(e->>'mac',''),
    coalesce(e->>'ram',''), coalesce(e->>'disco',''), coalesce(nullif(e->>'discoUnidad',''),'GB'),
    coalesce(e->>'so',''), coalesce(e->>'productocargador',''), coalesce(e->>'sncargador',''),
    coalesce(e->>'obs',''), coalesce(e->>'acta',''), coalesce((e->>'demo')::boolean,false),
    coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(e->'bodegaHist')='array' then e->'bodegaHist' else '[]'::jsonb end)), '{}'),
    coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(e->'reasignacionHist')='array' then e->'reasignacionHist' else '[]'::jsonb end)), '{}')
  from jsonb_array_elements(coalesce(p->'equipos','[]'::jsonb)) e
  where coalesce(trim(e->>'serial'),'') <> '';
  get diagnostics n_eq = row_count;

  insert into public.equipo_accesorios (serial, nombre, cantidad)
  select trim(e->>'serial'), a->>'nombre', coalesce(nullif(a->>'cant','')::int, 1)
  from jsonb_array_elements(coalesce(p->'equipos','[]'::jsonb)) e,
       jsonb_array_elements(coalesce(e->'accesorios','[]'::jsonb)) a
  where trim(e->>'serial') in (select serial from public.equipos)
    and coalesce(a->>'nombre','') <> '';

  insert into public.equipo_hardware (serial, descripcion)
  select trim(e->>'serial'), h
  from jsonb_array_elements(coalesce(p->'equipos','[]'::jsonb)) e,
       jsonb_array_elements_text(coalesce(e->'hardware','[]'::jsonb)) h
  where trim(e->>'serial') in (select serial from public.equipos);

  -- Novedades (la más nueva primero en el JSON -> se conserva ese orden)
  insert into public.novedades (
    id, placa, serial, modelo, ticket_coltanques, estado_usuario, novedad, observacion, nota_pendiente,
    caso_lenovo, fecha_reporte, usuario, area, acta_firmada, estado, solucion, creado)
  select
    coalesce(nullif(n->>'id',''), md5(n::text)),
    coalesce(n->>'placa',''), coalesce(n->>'serial',''), coalesce(n->>'modelo',''),
    coalesce(n->>'ticketColtanques',''), coalesce(n->>'estadoUsuario',''), coalesce(n->>'novedad',''),
    coalesce(n->>'observacion',''), coalesce(n->>'notaPendiente',''), coalesce(n->>'casoLenovo',''),
    case when n->>'fechaReporte' ~ '^\d{4}-\d{2}-\d{2}$' then (n->>'fechaReporte')::date end,
    coalesce(n->>'usuario',''), coalesce(n->>'area',''), coalesce(n->>'actaFirmada',''),
    coalesce(nullif(n->>'estado',''),'ABIERTO'), coalesce(n->>'solucion',''),
    now() - (ord * interval '1 second')
  from jsonb_array_elements(coalesce(p->'novedades','[]'::jsonb)) with ordinality as t(n, ord)
  on conflict (id) do nothing;
  get diagnostics n_nov = row_count;

  -- Partes: las de la lista "partes"; si no existe, la parte única antigua
  insert into public.novedad_partes (novedad_id, orden, nombre, numero)
  select coalesce(nullif(n->>'id',''), md5(n::text)), (po)::int, coalesce(pt->>'nombre',''), coalesce(pt->>'numero','')
  from jsonb_array_elements(coalesce(p->'novedades','[]'::jsonb)) n,
       jsonb_array_elements(case when jsonb_typeof(n->'partes') = 'array' then n->'partes' else '[]'::jsonb end) with ordinality as q(pt, po)
  where jsonb_typeof(n->'partes') = 'array'
    and coalesce(nullif(n->>'id',''), md5(n::text)) in (select id from public.novedades);

  insert into public.novedad_partes (novedad_id, orden, nombre, numero)
  select coalesce(nullif(n->>'id',''), md5(n::text)), 1, coalesce(n->>'nombreParte',''), coalesce(n->>'numeroParte','')
  from jsonb_array_elements(coalesce(p->'novedades','[]'::jsonb)) n
  where jsonb_typeof(n->'partes') is distinct from 'array'
    and (coalesce(n->>'nombreParte','') <> '' or coalesce(n->>'numeroParte','') <> '')
    and coalesce(nullif(n->>'id',''), md5(n::text)) in (select id from public.novedades);

  -- Historial (el más nuevo primero en el JSON)
  insert into public.historial (id, fecha, serial, texto, creado)
  select coalesce(nullif(h->>'id',''), md5(h::text)), coalesce(h->>'fecha',''), coalesce(h->>'serial',''),
         coalesce(h->>'texto',''), now() - (ord * interval '1 second')
  from jsonb_array_elements(coalesce(p->'historial','[]'::jsonb)) with ordinality as t(h, ord)
  on conflict (id) do nothing;
  get diagnostics n_his = row_count;

  raise notice 'Migrado: % equipos, % novedades, % eventos de historial, % áreas', n_eq, n_nov, n_his, n_are;
end $$;

-- Verificación rápida: compara con lo que había en el JSON
select 'equipos' as tabla, (select count(*) from public.equipos) as filas,
       (select jsonb_array_length(payload->'equipos') from public.app_state where id='principal') as en_json
union all select 'novedades', (select count(*) from public.novedades),
       (select jsonb_array_length(payload->'novedades') from public.app_state where id='principal')
union all select 'historial', (select count(*) from public.historial),
       (select jsonb_array_length(payload->'historial') from public.app_state where id='principal');
