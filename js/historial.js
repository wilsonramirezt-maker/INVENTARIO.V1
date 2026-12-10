import { ICONO_CANECA } from "./config.js";
import { $, el, plano, state, esAdmin, genId, guardar } from "./state.js";

const seleccionadosHist = new Set();

export function limpiarSeleccionHist() {
  seleccionadosHist.clear();
}

export function pintarHistorial() {
  const q = plano($("buscarHist").value).split(/\s+/).filter(Boolean);
  const lista = state.db.historial.filter(h => q.every(p => plano(`${h.fecha} ${h.serial} ${h.texto}`).includes(p)));
  const puedeBorrar = esAdmin() && state.modoEdicion;

  $("cuerpoHist").replaceChildren(...lista.map(h => {
    if (!h.id) h.id = genId();
    const tr = el("tr");
    if (puedeBorrar) {
      const tdChk = el("td"), chk = el("input");
      chk.type = "checkbox"; chk.checked = seleccionadosHist.has(h.id);
      chk.onchange = () => {
        chk.checked ? seleccionadosHist.add(h.id) : seleccionadosHist.delete(h.id);
        actualizarBotonesHist(lista);
      };
      tdChk.append(chk);
      tr.append(tdChk);
    }

    tr.append(el("td", h.fecha), el("td", h.serial), el("td", h.texto));

    if (puedeBorrar) {
      const tdAcc = el("td"), btnDel = el("button", undefined, "btn-mini btn-ico del-ico");
      btnDel.type = "button"; btnDel.innerHTML = ICONO_CANECA; btnDel.title = "Eliminar registro";
      btnDel.onclick = () => {
        if (!confirm("¿Eliminar este registro del historial?")) return;
        state.db.historial = state.db.historial.filter(x => x.id !== h.id);
        seleccionadosHist.delete(h.id);
        state.db.cambios = true; guardar(); pintarHistorial();
      };
      tdAcc.append(btnDel);
      tr.append(tdAcc);
    }
    return tr;
  }));
  $("vacioHist").hidden = lista.length > 0;
  actualizarBotonesHist(lista);
}

function actualizarBotonesHist(listaVisible) {
  const n = seleccionadosHist.size;
  $("borrarSelHist").disabled = n === 0;
  $("borrarSelHist").textContent = `Eliminar seleccionados (${n})`;
  $("selTodoHist").checked = listaVisible.length > 0 && listaVisible.every(h => seleccionadosHist.has(h.id));
}

export function initHistorial() {
  $("buscarHist").addEventListener("input", pintarHistorial);

  $("selTodoHist").onchange = ev => {
    const q = plano($("buscarHist").value).split(/\s+/).filter(Boolean);
    const lista = state.db.historial.filter(h => q.every(p => plano(`${h.fecha} ${h.serial} ${h.texto}`).includes(p)));
    if (ev.target.checked) lista.forEach(h => seleccionadosHist.add(h.id));
    else lista.forEach(h => seleccionadosHist.delete(h.id));
    pintarHistorial();
  };

  $("borrarSelHist").onclick = () => {
    if (!seleccionadosHist.size || !(esAdmin() && state.modoEdicion)) return;
    if (!confirm(`¿Eliminar los ${seleccionadosHist.size} registros seleccionados del historial?`)) return;
    state.db.historial = state.db.historial.filter(h => !seleccionadosHist.has(h.id));
    seleccionadosHist.clear();
    state.db.cambios = true; guardar(); pintarHistorial();
  };

  $("vaciarHist").onclick = () => {
    if (!(esAdmin() && state.modoEdicion)) return;
    if (!state.db.historial.length) return alert("El historial ya está vacío.");
    if (prompt("Esto borrará TODO el historial de cambios. Escribe BORRAR para confirmar.") === "BORRAR") {
      state.db.historial = []; seleccionadosHist.clear(); state.db.cambios = true; guardar(); pintarHistorial();
    }
  };
}
