-- =====================================================================
-- USUARIOS: ejecutar DESPUÉS de crear tus usuarios en
--   Supabase > Authentication > Users > Add user > Create new user
--   (marca "Auto Confirm User"). Allí se define la contraseña de cada uno.
-- =====================================================================

-- 1) Tu usuario administrador (cambia el correo por el tuyo)
update public.perfiles
   set rol = 'admin', activo = true
 where correo = lower('wramirezt@elorbe.la');

-- 2) Opcional: copiar nombre, rol y estado de los usuarios que ya tenías
--    en la app antigua (solo los que ya existan en Authentication).
update public.perfiles p
   set nombre = coalesce(nullif(u->>'nombre',''), p.nombre),
       rol    = case when u->>'rol' in ('admin','tecnico','basico') then u->>'rol' else p.rol end,
       activo = coalesce((u->>'activo')::boolean, true)
  from public.app_state s, jsonb_array_elements(s.payload->'usuarios') u
 where s.id = 'principal' and lower(p.correo) = lower(u->>'correo');

select correo, nombre, rol, activo from public.perfiles order by correo;

-- 3) Cuando verifiques que todo está bien en la app, elimina la copia vieja
--    (contiene las contraseñas antiguas en texto plano). Quita los -- para ejecutarlo:
-- drop table public.app_state;
