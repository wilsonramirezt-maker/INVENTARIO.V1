-- =====================================================================
-- 05_plantillas.sql
-- Tabla de plantillas de texto/correo.
--   · Todos los usuarios ACTIVOS pueden verlas y copiarlas.
--   · Solo el ADMINISTRADOR puede crear, editar o borrar.
-- Ejecutar una vez en: Supabase > SQL Editor > New query > Run
-- Se puede ejecutar más de una vez.
-- (Las plantillas HURTO y DAÑO INDUCIDO vienen incluidas en la app; no se guardan aquí.)
-- =====================================================================

create table if not exists public.plantillas (
  id          text primary key default gen_random_uuid()::text,
  nombre      text not null check (btrim(nombre) <> ''),
  contenido   text not null default '',
  creado      timestamptz not null default clock_timestamp(),
  actualizado timestamptz not null default now()
);

alter table public.plantillas enable row level security;

revoke all on public.plantillas from anon, public;
grant select, insert, update, delete on public.plantillas to authenticated;

drop policy if exists leer      on public.plantillas;
drop policy if exists insertar  on public.plantillas;
drop policy if exists modificar on public.plantillas;
drop policy if exists borrar    on public.plantillas;

create policy leer      on public.plantillas for select to authenticated
  using (public.rol_actual() is not null);
create policy insertar  on public.plantillas for insert to authenticated
  with check (public.rol_actual() = 'admin');
create policy modificar on public.plantillas for update to authenticated
  using (public.rol_actual() = 'admin') with check (public.rol_actual() = 'admin');
create policy borrar    on public.plantillas for delete to authenticated
  using (public.rol_actual() = 'admin');
