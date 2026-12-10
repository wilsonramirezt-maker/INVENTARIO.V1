import { sb, ICONO_LAPIZ_ACTIVO, ICONO_LAPIZ_TACHADO } from "./config.js";
import { $, state, esAdmin, esBasico, puedeEditarAlgo, cargarDatos, cargarPerfiles, ponerBadge, cambio } from "./state.js";

export function aplicarPermisosUI() {
  if (!state.sesionActual) return;
  if (esBasico()) state.modoEdicion = false;

  $("lblUsuarioActivo").textContent = state.sesionActual.nombre;
  const badge = $("lblRolActivo");
  badge.textContent = state.sesionActual.rol === "admin" ? "ADMIN" : state.sesionActual.rol === "tecnico" ? "TÉCNICO" : "BÁSICO";
  badge.className = "pill-rol " + state.sesionActual.rol;

  const btnModo = $("btnModo");
  if (esBasico()) {
    btnModo.hidden = true;
  } else {
    btnModo.hidden = false;
    btnModo.classList.toggle("edicion", state.modoEdicion);
    const texto = state.modoEdicion ? "Modo Edición ACTIVO (clic para volver a solo lectura)" : "Modo Vista, solo lectura (clic para activar la edición)";
    btnModo.innerHTML = state.modoEdicion ? ICONO_LAPIZ_ACTIVO : ICONO_LAPIZ_TACHADO;
    btnModo.title = texto;
    btnModo.setAttribute("aria-label", texto);
  }

  const puedeCrearEquipos = esAdmin() && state.modoEdicion;
  $("nuevo").hidden = !puedeCrearEquipos;
  $("nuevoExtra").hidden = !puedeCrearEquipos;
  $("importarExtra").hidden = !puedeCrearEquipos;
  $("bloqueImportarCsv").hidden = !puedeCrearEquipos;
  $("restaurar").hidden = !puedeCrearEquipos;
  $("ejemplo").hidden = !puedeCrearEquipos;
  $("vaciar").hidden = !puedeCrearEquipos;

  $("btnNuevaNovedad").hidden = !puedeEditarAlgo();

  const puedeBorrarHist = esAdmin() && state.modoEdicion;
  $("borrarSelHist").hidden = !puedeBorrarHist;
  $("vaciarHist").hidden = !puedeBorrarHist;
  $("thChkHist").hidden = !puedeBorrarHist;
  $("thAccHist").hidden = !puedeBorrarHist;

  $("tabUsuarios").hidden = !esAdmin();
  if (!esAdmin() && !$("usuarios").hidden && window.verVista) {
    window.verVista("inventario");
  }
}

export function iniciarApp() {
  $("pantallaLogin").hidden = true;
  $("appPrincipal").hidden = false;
  aplicarPermisosUI();
  if (window.refrescarTodo) window.refrescarTodo();
}

function mostrarErrorLogin(texto) {
  const err = $("loginError");
  err.textContent = texto;
  err.hidden = !texto;
}

// Con la sesión ya autenticada en Supabase: busca el perfil, comprueba que esté activo y carga los datos.
async function abrirSesion(user) {
  const { data: perfil, error } = await sb.from("perfiles").select("*").eq("id", user.id).maybeSingle();
  if (error) throw error;
  if (!perfil) {
    await sb.auth.signOut();
    return mostrarErrorLogin("Tu usuario no tiene perfil en el sistema. Contacta al administrador.");
  }
  if (!perfil.activo) {
    await sb.auth.signOut();
    return mostrarErrorLogin("Tu usuario aún no está activado. Pide al administrador que lo active.");
  }
  state.sesionActual = { id: perfil.id, nombre: perfil.nombre || perfil.correo, correo: perfil.correo, rol: perfil.rol };
  state.modoEdicion = false;
  await cargarDatos();
  if (perfil.rol === "admin") await cargarPerfiles();
  iniciarApp();
}

export function initAuth() {
  $("btnModo").onclick = () => {
    if (esBasico()) return;
    state.modoEdicion = !state.modoEdicion;
    aplicarPermisosUI();
    if (window.refrescarTodo) window.refrescarTodo();
  };

  if (!sb) {
    mostrarErrorLogin("No se pudo conectar con Supabase. Revisa tu conexión a internet y js/config.js.");
    $("btnLogin").disabled = true;
    return;
  }

  $("formLogin").onsubmit = async ev => {
    ev.preventDefault();
    mostrarErrorLogin("");
    const boton = $("btnLogin");
    boton.disabled = true; boton.textContent = "Ingresando...";
    try {
      const { data, error } = await sb.auth.signInWithPassword({
        email: $("loginCorreo").value.trim().toLowerCase(),
        password: $("loginClave").value
      });
      if (error) {
        mostrarErrorLogin(/invalid login|credentials/i.test(error.message) ? "Correo o contraseña incorrectos." : `No se pudo iniciar sesión: ${error.message}`);
        return;
      }
      await abrirSesion(data.user);
    } catch (e) {
      console.error(e);
      mostrarErrorLogin(`Error al cargar los datos: ${e.message || e}`);
    } finally {
      boton.disabled = false; boton.textContent = "Ingresar al sistema";
      $("loginClave").value = "";
    }
  };

  $("btnCerrarSesion").onclick = async () => {
    try { await sb.auth.signOut(); } catch (e) {}
    location.reload();    // limpia de la memoria todos los datos
  };

  // Cambiar mi contraseña
  const msgClave = (t, ok) => { const m = $("claveMsg"); m.hidden = !t; m.textContent = t; m.style.color = ok ? "#1e7b34" : "#b42318"; };
  $("btnClave").onclick = () => { $("formClave").reset(); msgClave(""); $("modalClave").showModal(); };
  $("cancelarClave").onclick = () => $("modalClave").close();
  $("formClave").onsubmit = async ev => {
    ev.preventDefault();
    const a = $("claveNueva").value, b = $("claveNueva2").value;
    if (a !== b) return msgClave("Las contraseñas no coinciden.");
    if (a.length < 8) return msgClave("Debe tener mínimo 8 caracteres.");
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) return msgClave(`No se pudo cambiar: ${error.message}`);
    cambio("USUARIOS", `${state.sesionActual.correo} cambió su contraseña`);
    msgClave("Contraseña actualizada.", true);
    setTimeout(() => $("modalClave").close(), 900);
  };

  // Si la sesión caduca o se cierra en otra pestaña, volver al inicio
  sb.auth.onAuthStateChange(evento => {
    if (evento === "SIGNED_OUT" && state.sesionActual) location.reload();
  });

  // ¿Ya había una sesión abierta (el navegador la recuerda)?
  ponerBadge("Sin conexión", "");
  sb.auth.getSession().then(async ({ data }) => {
    if (!data || !data.session) return;
    $("btnLogin").disabled = true; $("btnLogin").textContent = "Cargando...";
    try { await abrirSesion(data.session.user); }
    catch (e) { console.error(e); mostrarErrorLogin(`Error al cargar los datos: ${e.message || e}`); }
    finally { $("btnLogin").disabled = false; $("btnLogin").textContent = "Ingresar al sistema"; }
  });
}
