import { sb, ICONO_LAPIZ, ICONO_CANDADO } from "./config.js";
import { $, el, state, esAdmin, guardar, cambio, cargarPerfiles } from "./state.js";
import { aplicarPermisosUI } from "./auth.js";

let editandoUsuarioObj = null;
let claveUsuarioObj = null;

// Los usuarios (correo y contraseña) viven en Supabase Authentication.
// Aquí solo se administra el PERFIL: nombre, rol y si está activo.
async function actualizarPerfil(u, cambios) {
  try {
    const { data, error } = await sb.from("perfiles").update(cambios).eq("id", u.id).select();
    if (error) throw error;
    if (!data || !data.length) throw new Error("No se pudo actualizar (sin permiso).");
    Object.assign(u, data[0]);
    return true;
  } catch (e) {
    alert(`No se pudo guardar el cambio: ${e.message || e}`);
    try { await cargarPerfiles(); } catch (e2) {}
    pintarUsuarios();
    return false;
  }
}

function abrirCambiarClave(u) {
  if (!esAdmin() || !state.modoEdicion) return;
  claveUsuarioObj = u;
  $("formClaveUsuario").reset();
  msgClaveUsuario("");
  $("descClaveUsuario").textContent = `Usuario: ${u.nombre || u.correo} (${u.correo})`;
  $("modalClaveUsuario").showModal();
}

function msgClaveUsuario(texto, ok) {
  const m = $("claveUsrMsg");
  m.hidden = !texto; m.textContent = texto; m.style.color = ok ? "#1e7b34" : "#b42318";
}

function abrirEditarUsuario(u) {
  if (!esAdmin() || !state.modoEdicion) return;
  editandoUsuarioObj = u;
  $("editUsrNombre").value = u.nombre || "";
  $("editUsrCorreo").value = u.correo || "";
  $("modalEditarUsuario").showModal();
}

export function pintarUsuarios() {
  if (!esAdmin()) return;
  const lista = [...state.perfiles].sort((a, b) => a.activo - b.activo || a.correo.localeCompare(b.correo));
  $("cuerpoUsuarios").replaceChildren(...lista.map(u => {
    const tr = el("tr");
    const esYo = state.sesionActual && state.sesionActual.id === u.id;

    const tdRol = el("td");
    const selRol = el("select");
    selRol.append(new Option("Administrador", "admin"), new Option("Técnico", "tecnico"), new Option("Básico (Solo lectura)", "basico"));
    selRol.value = u.rol;
    selRol.disabled = esYo || !state.modoEdicion;
    selRol.onchange = async () => {
      const nuevo = selRol.value;
      if (await actualizarPerfil(u, { rol: nuevo })) {
        cambio("USUARIOS", `Cambió rol de ${u.correo} a ${nuevo.toUpperCase()}`);
        guardar();
      }
      pintarUsuarios();
    };
    tdRol.append(selRol);

    const tdEst = el("td");
    const tag = el("span", u.activo ? "ACTIVO" : "INACTIVO", "tag");
    tag.style.setProperty("--c", u.activo ? "#1e7b34" : "#b42318");
    tag.style.setProperty("--f", u.activo ? "#dcf5e0" : "#fee2e2");
    tdEst.append(tag);

    const tdAcc = el("td"), wrap = el("div", undefined, "acciones-fila");
    if (state.modoEdicion) {
      const btnEdit = el("button", undefined, "btn-mini btn-ico ver-ico");
      btnEdit.type = "button"; btnEdit.innerHTML = ICONO_LAPIZ;
      btnEdit.title = "Editar el nombre del usuario";
      btnEdit.onclick = () => abrirEditarUsuario(u);
      wrap.append(btnEdit);
      const btnClave = el("button", undefined, "btn-mini btn-ico ver-ico");
      btnClave.type = "button"; btnClave.innerHTML = ICONO_CANDADO;
      btnClave.title = "Cambiar la contraseña de este usuario";
      btnClave.onclick = () => abrirCambiarClave(u);
      wrap.append(btnClave);
      if (!esYo) {
        const btnEst = el("button", u.activo ? "Desactivar" : "Activar", "btn-mini");
        btnEst.type = "button";
        btnEst.onclick = async () => {
          const nuevo = !u.activo;
          if (await actualizarPerfil(u, { activo: nuevo })) {
            cambio("USUARIOS", `${nuevo ? "Activó" : "Desactivó"} usuario ${u.correo}`);
            guardar();
          }
          pintarUsuarios();
        };
        wrap.append(btnEst);
      } else {
        wrap.append(el("small", "Sesión actual"));
      }
    } else {
      wrap.append(el("small", "Activa Modo Edición"));
    }
    tdAcc.append(wrap);

    tr.append(el("td", u.nombre), el("td", u.correo), tdRol, tdEst, tdAcc);
    return tr;
  }));
}

export function initUsuarios() {
  $("btnActualizarUsuarios").onclick = async () => {
    try { await cargarPerfiles(); pintarUsuarios(); }
    catch (e) { alert(`No se pudo leer la lista: ${e.message || e}`); }
  };

  $("cancelarClaveUsuario").onclick = () => { claveUsuarioObj = null; $("modalClaveUsuario").close(); };

  $("formClaveUsuario").onsubmit = async ev => {
    ev.preventDefault();
    if (!claveUsuarioObj || !esAdmin() || !state.modoEdicion) return;
    const a = $("claveUsrNueva").value, b = $("claveUsrNueva2").value;
    if (a !== b) return msgClaveUsuario("Las contraseñas no coinciden.");
    if (a.length < 8) return msgClaveUsuario("Debe tener mínimo 8 caracteres.");
    const u = claveUsuarioObj, boton = $("btnGuardarClaveUsuario");
    boton.disabled = true;
    try {
      const { error } = await sb.rpc("admin_cambiar_clave", { p_id: u.id, p_clave: a });
      if (error) {
        const sinFuncion = /could not find the function|schema cache|admin_cambiar_clave/i.test(error.message) && !/administrador|contraseña|existe/i.test(error.message);
        return msgClaveUsuario(sinFuncion ? "Falta ejecutar sql/04_cambiar_clave_admin.sql en Supabase." : `No se pudo cambiar: ${error.message}`);
      }
      cambio("USUARIOS", `Cambió la contraseña de ${u.correo}`);   // la contraseña nunca se registra
      guardar();
      msgClaveUsuario("Contraseña actualizada.", true);
      setTimeout(() => { $("modalClaveUsuario").close(); claveUsuarioObj = null; }, 900);
    } finally {
      boton.disabled = false;
      $("claveUsrNueva").value = ""; $("claveUsrNueva2").value = "";
    }
  };

  $("cancelarEditUsuario").onclick = () => { editandoUsuarioObj = null; $("modalEditarUsuario").close(); };

  $("formEditarUsuario").onsubmit = async ev => {
    ev.preventDefault();
    if (!editandoUsuarioObj || !esAdmin() || !state.modoEdicion) return;
    const nuevoNombre = $("editUsrNombre").value.trim();
    if (!nuevoNombre) return;
    const u = editandoUsuarioObj, antes = u.nombre;
    if (await actualizarPerfil(u, { nombre: nuevoNombre })) {
      if (state.sesionActual && state.sesionActual.id === u.id) {
        state.sesionActual.nombre = nuevoNombre;
        aplicarPermisosUI();
      }
      cambio("USUARIOS", `Editó usuario ${u.correo}: nombre "${antes}" → "${nuevoNombre}"`);
      guardar();
    }
    editandoUsuarioObj = null;
    $("modalEditarUsuario").close();
    pintarUsuarios();
  };
}
