import { state, esAdmin, cargarPerfiles, recargarDatos } from "./state.js";
import { ICONO_REFRESCAR, ICONO_CANDADO } from "./config.js";
import { initAuth } from "./auth.js";
import { initInventario, pintarInventario, pintarExtra } from "./inventario.js";
import { initNovedades, pintarNovedades } from "./novedades.js";
import { initGraficos, pintarGraficos } from "./graficos.js";
import { initHistorial, pintarHistorial } from "./historial.js";
import { initUsuarios, pintarUsuarios } from "./usuarios.js";
import { initPlantillas, pintarPlantillas } from "./plantillas.js";
import { initExportarImportar } from "./exportar.js";

function verVista(v) {
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== v);
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("activa", b.dataset.vista === v));
}

function refrescarTodo() {
  if (!state.sesionActual) return;
  pintarInventario();
  pintarExtra();
  pintarGraficos();
  pintarNovedades();
  pintarHistorial();
  pintarUsuarios();
  pintarPlantillas();
}

window.verVista = verVista;
window.refrescarTodo = refrescarTodo;

document.querySelectorAll("nav button").forEach(b => b.onclick = async () => {
  verVista(b.dataset.vista);
  if (b.dataset.vista === "usuarios" && esAdmin()) {
    try { await cargarPerfiles(); pintarUsuarios(); } catch (e) { console.error(e); }
  }
});

initInventario();
initNovedades();
initGraficos();
initHistorial();
initUsuarios();
initPlantillas();
initExportarImportar();
initAuth();

// Ver los cambios que hacen otros usuarios: al volver a la pestaña, cada 2 minutos y con el botón "Actualizar"
async function refrescarSilencioso() {
  if (!state.sesionActual || document.hidden || document.querySelector("dialog[open]")) return;
  try { await recargarDatos(); } catch (e) { console.error(e); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) refrescarSilencioso(); });
setInterval(refrescarSilencioso, 120000);
document.getElementById("btnActualizar").innerHTML = ICONO_REFRESCAR;
document.getElementById("btnClave").innerHTML = ICONO_CANDADO;
document.getElementById("btnActualizar").onclick = async () => {
  if (!state.puedeGuardar && !confirm("Hay cambios que no se pudieron guardar y se perderán al actualizar. ¿Continuar?")) return;
  try {
    const { cargarDatos } = await import("./state.js");
    await cargarDatos();
    if (esAdmin()) await cargarPerfiles();
    refrescarTodo();
  } catch (e) { alert(`No se pudo actualizar: ${e.message || e}`); }
};
