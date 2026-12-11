# Inventario de equipos — ORBE / Coltanques

Página estática (HTML + JavaScript) con base de datos privada en Supabase.

## Qué cambió en esta versión

| Antes | Ahora |
|---|---|
| Todo el inventario en **un solo JSON** (`app_state`) con acceso público | Una tabla por cosa: `equipos`, `equipo_accesorios`, `equipo_hardware`, `novedades`, `novedad_partes`, `historial`, `areas`, `perfiles` |
| Política `using (true)`: cualquiera con la llave leía y escribía todo | **Nada es público**: sin sesión la base de datos rechaza todo; con sesión, cada rol ve y escribe solo lo que le toca (RLS) |
| Usuarios y contraseñas (`123456`) escritos en el código y dentro del JSON | **Supabase Authentication** guarda las contraseñas (cifradas). En el código no queda ninguna credencial |
| Login solo en el navegador (se saltaba desde la consola) | Login real: la base de datos verifica la sesión en cada consulta |
| Copia de todos los datos en `localStorage` | No se guarda ningún dato en el navegador; solo la sesión y la fecha del último respaldo |
| Guardar = reescribir todo el JSON (el último en guardar pisaba a los demás) | Se guarda **solo la fila que cambió** |

La `SUPABASE_ANON_KEY` de `js/config.js` **es pública por diseño** (cualquiera que abra la página la ve). No da acceso a nada sin sesión. La llave que nunca debe ir en el código es `service_role`.

## Roles

- **admin**: todo (crear/borrar equipos, importar, restaurar, administrar usuarios).
- **tecnico**: edita asignaciones, notas, accesorios, hardware y novedades. No crea ni borra equipos, y la base de datos le impide cambiar placa, serie, MAC, marca, modelo, tipo y datos del cargador.
- **basico**: solo lectura.

## Migración paso a paso (≈ 20 minutos)

> Haz primero un **respaldo JSON** desde la app actual (pestaña *Importar y respaldo*). Al correr el paso 2 la app vieja deja de funcionar (se le cierra el acceso público a `app_state`); por eso conviene subir los archivos nuevos a GitHub en el mismo momento.

1. **Sube los archivos nuevos** a tu repositorio de GitHub (reemplazan los actuales). `js/config.js` ya trae tu URL y tu ANON KEY.
2. **Supabase → SQL Editor → New query**: pega y ejecuta `sql/01_esquema.sql`. Crea las tablas, activa la seguridad y **cierra el acceso público** de la tabla antigua.
3. **Ejecuta `sql/02_migrar_datos.sql`**. Copia equipos, accesorios, hardware, novedades (con sus partes), historial y áreas desde `app_state`. Al final muestra una tabla comparando filas migradas vs. filas en el JSON; deben coincidir. No borra `app_state` y se niega a correr dos veces.
4. **Authentication → Sign In / Providers**: apaga **Allow new users to sign up** (así nadie se registra por su cuenta).
5. **Authentication → Users → Add user → Create new user**: crea tu usuario (correo + contraseña, marca *Auto Confirm User*) y los de tus compañeros.
6. **Ejecuta `sql/03_usuarios_y_administrador.sql`** después de cambiar el correo de la primera línea por el tuyo. Te vuelve administrador y copia nombre/rol de los usuarios antiguos que coincidan por correo.
7. Entra a la página con tu correo y contraseña. En la pestaña **Usuarios** activas a los demás y les asignas rol.
8. Cuando verifiques que todo está bien: `drop table public.app_state;` (la línea está comentada al final del script 03). Esa tabla contiene las contraseñas antiguas en texto plano.

## Administrar usuarios

- **Crear persona**: Supabase → Authentication → Users → Add user. Aparece en la pestaña *Usuarios* como INACTIVO, sin acceso a ningún dato, hasta que un admin le asigne rol y pulse *Activar*.
- **Rol / activar / desactivar / nombre**: desde la pestaña *Usuarios* (Modo Edición).
- **Cambiar la propia contraseña**: botón *Mi contraseña* (arriba).
- **Cambiar la contraseña de otra persona** (admin, Modo Edición): botón del **candado** junto al lápiz en la pestaña *Usuarios*. Requiere ejecutar una vez `sql/04_cambiar_clave_admin.sql`. Cierra las sesiones abiertas de esa persona. Por SQL, sin la app: ver el final de ese mismo archivo.
- **Eliminar a alguien del todo**: Authentication → Users en Supabase.
- El sistema **nunca deja sin administrador activo**: la base de datos rechaza degradar o desactivar al último.

## Pestaña Plantillas

- La ven todos los usuarios activos; todos pueden **copiar** (se pega con formato en el correo; las líneas con Tab se pegan como tabla).
- Solo el **admin**, con Modo Edición activo, puede crear, editar y eliminar (lo exige también la base de datos).
- *HURTO* y *DAÑO INDUCIDO* aparecen como **Predeterminadas** (solo lectura, con los datos entre corchetes). Siguen existiendo, ya con los datos llenos, en Novedades → Escalado ORBE.
- Para activarla ejecuta `sql/05_plantillas.sql` (sin ese script la app funciona, pero no guarda plantillas nuevas).

## Estructura

```
index.html          página
css/styles.css      estilos
js/config.js        URL + ANON KEY (pública) y catálogos
js/state.js         capa de datos: carga por tablas y guarda solo lo que cambió
js/auth.js          login con Supabase Auth, cambio de contraseña
js/usuarios.js      administración de perfiles (rol / activo / nombre / contraseña)
js/plantillas.js    pestaña Plantillas (admin crea y edita; todos copian)
js/*.js             inventario, novedades, gráficos, historial, exportar
sql/01_esquema.sql  tablas + seguridad (se puede ejecutar varias veces)
sql/02_migrar_datos.sql         app_state -> tablas
sql/03_usuarios_y_administrador.sql
sql/04_cambiar_clave_admin.sql  función para el botón del candado
sql/05_plantillas.sql           tabla plantillas + permisos
```

## Notas

- Abre la página desde un servidor (GitHub Pages, o `python -m http.server`): por usar módulos, **no funciona con doble clic** sobre el archivo.
- La página en sí sigue siendo pública en GitHub Pages, pero ya no contiene datos ni credenciales: sin usuario no se ve nada. Si además quieres ocultar la página, necesitas GitHub Pages privado (plan de pago) o un proxy tipo Cloudflare Access.
- Varios usuarios a la vez: cada uno ve los cambios de los demás al pulsar *Actualizar*, al volver a la pestaña o cada 2 minutos.
- Si dos personas editan **el mismo equipo** al mismo tiempo, gana el último que guarda (solo esa fila, no todo el inventario).
