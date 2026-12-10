-- =====================================================================
-- INVENTARIO ORBE / COLTANQUES  ·  Esquema privado (Supabase)
-- Ejecutar completo en: Supabase > SQL Editor > New query > Run
-- Se puede ejecutar más de una vez sin dañar nada.
-- =====================================================================

-- ---------- 1. TABLAS ----------------------------------------------

-- Usuarios de la aplicación. El correo y la contraseña los guarda
-- Supabase Authentication; aquí solo viven el nombre, el rol y si está activo.
create table if not exists public.perfiles (
  id      uuid primary key references auth.users(id) on delete cascade,
  correo  text not null,
  nombre  text not null default '',
  rol     text not null default 'basico' check (rol in ('admin','tecnico','basico')),
  activo  boolean not null default false,
  creado  timestamptz not null default now()
);

create table if not exists public.areas (
  nombre text primary key
);

create table if not exists public.equipos (
  serial             text primary key,
  grupo              text not null default 'INVENTARIO' check (grupo in ('INVENTARIO','BACKUP','SOPORTE')),
  estado             text not null default '',
  sede               text not null default '',
  area               text not null default '',
  cargo              text not null default '',
  cedula             text not null default '',
  usuario            text not null default '',
  tipo               text not null default '',
  marca              text not null default '',
  modelo             text not null default '',
  producto           text not null default '',
  placa              text not null default '',
  mac                text not null default '',
  ram                text not null default '',
  disco              text not null default '',
  disco_unidad       text not null default 'GB',
  so                 text not null default '',
  producto_cargador  text not null default '',
  sn_cargador        text not null default '',
  obs                text not null default '',
  acta               text not null default '',
  demo               boolean not null default false,
  bodega_hist        text[] not null default '{}',
  reasignacion_hist  text[] not null default '{}',
  creado             timestamptz not null default now(),
  actualizado        timestamptz not null default now()
);
create index if not exists equipos_placa_idx on public.equipos (placa);
create index if not exists equipos_grupo_idx on public.equipos (grupo);

create table if not exists public.equipo_accesorios (
  id       bigint generated always as identity primary key,
  serial   text not null references public.equipos(serial) on delete cascade on update cascade,
  nombre   text not null,
  cantidad integer not null default 1
);
create index if not exists equipo_accesorios_serial_idx on public.equipo_accesorios (serial);

create table if not exists public.equipo_hardware (
  id          bigint generated always as identity primary key,
  serial      text not null references public.equipos(serial) on delete cascade on update cascade,
  descripcion text not null
);
create index if not exists equipo_hardware_serial_idx on public.equipo_hardware (serial);

-- Las novedades guardan una copia de placa/serie/usuario/área al momento de
-- crearse; por eso NO tienen llave foránea hacia equipos (si cambias el
-- inventario, la novedad conserva lo que se reportó).
create table if not exists public.novedades (
  id                 text primary key,
  placa              text not null default '',
  serial             text not null default '',
  modelo             text not null default '',
  ticket_coltanques  text not null default '',
  estado_usuario     text not null default '',
  novedad            text not null default '',
  observacion        text not null default '',
  nota_pendiente     text not null default '',
  caso_lenovo        text not null default '',
  fecha_reporte      date,
  usuario            text not null default '',
  area               text not null default '',
  acta_firmada       text not null default '',
  estado             text not null default 'ABIERTO',
  solucion           text not null default '',
  creado             timestamptz not null default clock_timestamp(),
  actualizado        timestamptz not null default now()
);
create index if not exists novedades_serial_idx on public.novedades (serial);

create table if not exists public.novedad_partes (
  id          bigint generated always as identity primary key,
  novedad_id  text not null references public.novedades(id) on delete cascade on update cascade,
  orden       integer not null default 0,
  nombre      text not null default '',
  numero      text not null default ''
);
create index if not exists novedad_partes_nov_idx on public.novedad_partes (novedad_id);

create table if not exists public.historial (
  id      text primary key,
  fecha   text not null default '',
  serial  text not null default '',
  texto   text not null default '',
  creado  timestamptz not null default clock_timestamp()
);
create index if not exists historial_creado_idx on public.historial (creado desc);

-- ---------- 2. QUIÉN ES QUIÉN --------------------------------------

-- Rol del usuario con sesión iniciada; NULL si no existe o está inactivo.
create or replace function public.rol_actual()
returns text language sql stable security definer set search_path = public as $$
  select rol from public.perfiles where id = auth.uid() and activo
$$;

-- Cuando alguien se crea en Authentication, se le crea su perfil INACTIVO.
-- Un administrador debe activarlo (en la app o con SQL).
create or replace function public.crear_perfil_nuevo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, correo, nombre)
  values (new.id, lower(new.email),
          coalesce(nullif(new.raw_user_meta_data->>'nombre',''), split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil_nuevo();

-- Perfiles de usuarios que ya existían antes de este script
insert into public.perfiles (id, correo, nombre)
select id, lower(email), split_part(email,'@',1) from auth.users
on conflict (id) do nothing;

-- Nunca dejar el sistema sin un administrador activo
create or replace function public.proteger_ultimo_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol <> 'admin' or not new.activo)
     and not exists (select 1 from public.perfiles where rol = 'admin' and activo and id <> old.id) then
    raise exception 'Debe existir al menos un administrador activo';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists proteger_admin on public.perfiles;
create trigger proteger_admin before update or delete on public.perfiles
  for each row execute function public.proteger_ultimo_admin();

-- El técnico no puede cambiar los datos fijos de fábrica de un equipo
create or replace function public.proteger_datos_fijos()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.rol_actual() = 'tecnico' and (
       new.serial            is distinct from old.serial
    or new.placa             is distinct from old.placa
    or new.mac               is distinct from old.mac
    or new.marca             is distinct from old.marca
    or new.modelo            is distinct from old.modelo
    or new.tipo              is distinct from old.tipo
    or new.producto          is distinct from old.producto
    or new.producto_cargador is distinct from old.producto_cargador
    or new.sn_cargador       is distinct from old.sn_cargador) then
    raise exception 'El rol técnico no puede modificar los datos fijos del equipo';
  end if;
  new.actualizado := now();
  return new;
end $$;
drop trigger if exists proteger_fijos on public.equipos;
create trigger proteger_fijos before update on public.equipos
  for each row execute function public.proteger_datos_fijos();

-- ---------- 3. GUARDAR EN BLOQUE (cada equipo/novedad es atómico) ---

-- Convierte el JSON que envía la app en una fila de equipos (con valores por defecto)
create or replace function public.equipo_desde_json(it jsonb)
returns public.equipos language sql immutable as $$
  select (
    it->>'serial', coalesce(nullif(it->>'grupo',''),'INVENTARIO'), coalesce(it->>'estado',''), coalesce(it->>'sede',''),
    coalesce(it->>'area',''), coalesce(it->>'cargo',''), coalesce(it->>'cedula',''), coalesce(it->>'usuario',''),
    coalesce(it->>'tipo',''), coalesce(it->>'marca',''), coalesce(it->>'modelo',''), coalesce(it->>'producto',''),
    coalesce(it->>'placa',''), coalesce(it->>'mac',''), coalesce(it->>'ram',''), coalesce(it->>'disco',''),
    coalesce(nullif(it->>'disco_unidad',''),'GB'), coalesce(it->>'so',''), coalesce(it->>'producto_cargador',''),
    coalesce(it->>'sn_cargador',''), coalesce(it->>'obs',''), coalesce(it->>'acta',''),
    coalesce((it->>'demo')::boolean,false),
    coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(it->'bodega_hist')='array' then it->'bodega_hist' else '[]'::jsonb end)), '{}'),
    coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(it->'reasignacion_hist')='array' then it->'reasignacion_hist' else '[]'::jsonb end)), '{}'),
    now(), now()
  )::public.equipos
$$;

-- Primero intenta ACTUALIZAR; solo si el equipo no existe lo CREA.
-- (así el técnico puede editar equipos existentes, pero no crear nuevos)
create or replace function public.guardar_equipos(items jsonb)
returns void language plpgsql as $$
declare it jsonb; r public.equipos;
begin
  for it in select * from jsonb_array_elements(items) loop
    r := public.equipo_desde_json(it);
    update public.equipos set
      grupo=r.grupo, estado=r.estado, sede=r.sede, area=r.area, cargo=r.cargo, cedula=r.cedula,
      usuario=r.usuario, tipo=r.tipo, marca=r.marca, modelo=r.modelo, producto=r.producto,
      placa=r.placa, mac=r.mac, ram=r.ram, disco=r.disco, disco_unidad=r.disco_unidad, so=r.so,
      producto_cargador=r.producto_cargador, sn_cargador=r.sn_cargador, obs=r.obs, acta=r.acta,
      demo=r.demo, bodega_hist=r.bodega_hist, reasignacion_hist=r.reasignacion_hist
    where serial = r.serial;
    if not found then
      insert into public.equipos select r.*;
    end if;

    delete from public.equipo_accesorios where serial = r.serial;
    insert into public.equipo_accesorios (serial, nombre, cantidad)
      select r.serial, a->>'nombre', coalesce((a->>'cantidad')::int, 1)
      from jsonb_array_elements(coalesce(it->'accesorios','[]'::jsonb)) a;

    delete from public.equipo_hardware where serial = r.serial;
    insert into public.equipo_hardware (serial, descripcion)
      select r.serial, h from jsonb_array_elements_text(coalesce(it->'hardware','[]'::jsonb)) h;
  end loop;
end $$;

create or replace function public.guardar_novedades(items jsonb)
returns void language plpgsql as $$
declare it jsonb;
begin
  for it in select * from jsonb_array_elements(items) loop
    insert into public.novedades as q (
      id, placa, serial, modelo, ticket_coltanques, estado_usuario, novedad, observacion, nota_pendiente,
      caso_lenovo, fecha_reporte, usuario, area, acta_firmada, estado, solucion)
    values (
      it->>'id', coalesce(it->>'placa',''), coalesce(it->>'serial',''), coalesce(it->>'modelo',''),
      coalesce(it->>'ticket_coltanques',''), coalesce(it->>'estado_usuario',''), coalesce(it->>'novedad',''),
      coalesce(it->>'observacion',''), coalesce(it->>'nota_pendiente',''), coalesce(it->>'caso_lenovo',''),
      nullif(it->>'fecha_reporte','')::date, coalesce(it->>'usuario',''), coalesce(it->>'area',''),
      coalesce(it->>'acta_firmada',''), coalesce(nullif(it->>'estado',''),'ABIERTO'), coalesce(it->>'solucion',''))
    on conflict (id) do update set
      placa=excluded.placa, serial=excluded.serial, modelo=excluded.modelo,
      ticket_coltanques=excluded.ticket_coltanques, estado_usuario=excluded.estado_usuario,
      novedad=excluded.novedad, observacion=excluded.observacion, nota_pendiente=excluded.nota_pendiente,
      caso_lenovo=excluded.caso_lenovo, fecha_reporte=excluded.fecha_reporte, usuario=excluded.usuario,
      area=excluded.area, acta_firmada=excluded.acta_firmada, estado=excluded.estado,
      solucion=excluded.solucion, actualizado=now();

    delete from public.novedad_partes where novedad_id = it->>'id';
    insert into public.novedad_partes (novedad_id, orden, nombre, numero)
      select it->>'id', ord::int, coalesce(p->>'nombre',''), coalesce(p->>'numero','')
      from jsonb_array_elements(coalesce(it->'partes','[]'::jsonb)) with ordinality as t(p, ord);
  end loop;
end $$;

-- ---------- 4. SEGURIDAD: NADA PÚBLICO ------------------------------

alter table public.perfiles           enable row level security;
alter table public.areas              enable row level security;
alter table public.equipos            enable row level security;
alter table public.equipo_accesorios  enable row level security;
alter table public.equipo_hardware    enable row level security;
alter table public.novedades          enable row level security;
alter table public.novedad_partes     enable row level security;
alter table public.historial          enable row level security;

-- Sin sesión (anon) no hay acceso a nada
revoke all on all tables    in schema public from anon, public;
revoke all on all functions in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on functions from anon;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on function public.rol_actual()            to authenticated;
grant execute on function public.equipo_desde_json(jsonb)  to authenticated;
grant execute on function public.guardar_equipos(jsonb)    to authenticated;
grant execute on function public.guardar_novedades(jsonb)  to authenticated;

-- Políticas (se recrean para poder ejecutar el script varias veces)
do $$
declare t text;
begin
  -- Tablas de datos: leen todos los usuarios ACTIVOS; escriben admin y técnico
  foreach t in array array['areas','equipos','equipo_accesorios','equipo_hardware','novedades','novedad_partes','historial'] loop
    execute format('drop policy if exists leer on public.%I', t);
    execute format('drop policy if exists insertar on public.%I', t);
    execute format('drop policy if exists modificar on public.%I', t);
    execute format('drop policy if exists borrar on public.%I', t);
    execute format('create policy leer on public.%I for select to authenticated using (public.rol_actual() is not null)', t);
    execute format('create policy insertar on public.%I for insert to authenticated with check (public.rol_actual() in (''admin'',''tecnico''))', t);
    execute format('create policy modificar on public.%I for update to authenticated using (public.rol_actual() in (''admin'',''tecnico'')) with check (public.rol_actual() in (''admin'',''tecnico''))', t);
    execute format('create policy borrar on public.%I for delete to authenticated using (public.rol_actual() = ''admin'')', t);
  end loop;
end $$;

-- Crear equipos nuevos: solo administrador (el técnico únicamente edita los existentes)
drop policy if exists insertar on public.equipos;
create policy insertar on public.equipos for insert to authenticated with check (public.rol_actual() = 'admin');
-- El historial no se edita
drop policy if exists modificar on public.historial;
-- Quitar equipos o accesorios/hardware ajenos: el técnico sí puede reemplazar accesorios y hardware (los reescribe al guardar)
drop policy if exists borrar on public.equipo_accesorios;
create policy borrar on public.equipo_accesorios for delete to authenticated using (public.rol_actual() in ('admin','tecnico'));
drop policy if exists borrar on public.equipo_hardware;
create policy borrar on public.equipo_hardware for delete to authenticated using (public.rol_actual() in ('admin','tecnico'));
drop policy if exists borrar on public.novedad_partes;
create policy borrar on public.novedad_partes for delete to authenticated using (public.rol_actual() in ('admin','tecnico'));

-- Perfiles: cada quien ve el suyo; el administrador ve y gestiona todos
drop policy if exists ver_perfil on public.perfiles;
drop policy if exists admin_modifica on public.perfiles;
drop policy if exists admin_borra on public.perfiles;
create policy ver_perfil     on public.perfiles for select to authenticated using (id = auth.uid() or public.rol_actual() = 'admin');
create policy admin_modifica on public.perfiles for update to authenticated using (public.rol_actual() = 'admin') with check (public.rol_actual() = 'admin');
create policy admin_borra    on public.perfiles for delete to authenticated using (public.rol_actual() = 'admin');
-- (no hay política de INSERT: los perfiles solo los crea el trigger)

-- ---------- 5. TABLA ANTIGUA (app_state) ----------------------------
-- Cierra el acceso público que tenía. Después de migrar se puede borrar.
do $$
begin
  if to_regclass('public.app_state') is not null then
    execute 'alter table public.app_state enable row level security';
    execute 'drop policy if exists "Acceso total app_state" on public.app_state';
    execute 'revoke all on public.app_state from anon, authenticated, public';
  end if;
end $$;
