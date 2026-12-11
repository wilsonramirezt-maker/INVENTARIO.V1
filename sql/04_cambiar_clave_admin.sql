-- =====================================================================
-- 04_cambiar_clave_admin.sql
-- Permite que un ADMINISTRADOR cambie la contraseña de cualquier usuario
-- desde la pestaña "Usuarios" (botón del candado).
-- Ejecutar una vez en: Supabase > SQL Editor > New query > Run
-- Se puede ejecutar más de una vez.
-- =====================================================================

create or replace function public.admin_cambiar_clave(p_id uuid, p_clave text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  -- Solo un administrador activo puede usarla
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo un administrador puede cambiar contraseñas';
  end if;
  if p_clave is null or length(p_clave) < 8 then
    raise exception 'La contraseña debe tener mínimo 8 caracteres';
  end if;

  update auth.users
     set encrypted_password = crypt(p_clave, gen_salt('bf')),
         updated_at = now()
   where id = p_id;
  if not found then
    raise exception 'El usuario no existe en Authentication';
  end if;

  -- Cierra las sesiones abiertas de esa persona (obliga a entrar con la clave nueva).
  -- Si el admin se cambia la suya, su sesión actual se respeta.
  if p_id is distinct from auth.uid() then
    begin
      delete from auth.sessions where user_id = p_id;
    exception when undefined_table then
      null;
    end;
  end if;
end;
$$;

revoke all on function public.admin_cambiar_clave(uuid, text) from public, anon;
grant execute on function public.admin_cambiar_clave(uuid, text) to authenticated;


-- =====================================================================
-- CAMBIAR UNA CLAVE A MANO DESDE EL SQL EDITOR (sin usar la app)
-- Quita los "--" de las líneas, cambia el correo y la contraseña nueva, y ejecuta.
-- (El SQL Editor corre con permisos de administrador de la base de datos.)
-- =====================================================================
-- update auth.users
--    set encrypted_password = extensions.crypt('NuevaClave123', extensions.gen_salt('bf')),
--        updated_at = now()
--  where email = 'persona@elorbe.la';
--
-- Opcional: cerrar las sesiones abiertas de esa persona
-- delete from auth.sessions where user_id = (select id from auth.users where email = 'persona@elorbe.la');
