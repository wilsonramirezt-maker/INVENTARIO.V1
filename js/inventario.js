import {
  CAMPOS, NOMBRE, CON_ACTA, CAMPOS_BACKUP, ESTADOS, TIPOS, COLUMNAS, COLUMNAS_EXTRA,
  ICONO_OJO, ICONO_COPIAR
} from "./config.js";
import {
  $, el, plano, ahoraLocal, formatoFechaHora, state, esAdmin, esTecnico,
  puedeEditarAlgo, bloqueado, claveArea, todasAreas, buscarArea, grupoDe,
  nombreGrupo, inventario, guardar, cambio, textoDiscoBase, textoRamCompleto,
  textoDiscoCompleto, textoAccesorios, textoHardware, registrarDiferencias,
  copiarFilaHorizontal
} from "./state.js";

let filtroEstado = null, orden = "serial", asc = true, editando = null;
let flujoPendiente = null, datosObsPendientes = null;
let tempAccesorios = [], tempHardware = [];
export let grupoExtra = "BACKUP";
let grupoNuevo = "INVENTARIO";

export function resetFiltroEstado() {
  filtroEstado = null;
}

export function copiarEquipoTabla(e, btn) {
  const filas = [
    ...CAMPOS.filter(c => c[0] !== "acta").map(([k, titulo]) => {
      if (k === "ram") return [titulo, textoRamCompleto(e)];
      if (k === "disco") return [titulo, textoDiscoCompleto(e)];
      return [titulo, e[k] || "-"];
    }),
    ["Accesorios", textoAccesorios(e)],
    ["Actualización de hardware", textoHardware(e)],
    ["Acta firmada", e.acta || "-"]
  ];
  if (grupoDe(e) === "BACKUP") {
    const permitidos = [...CAMPOS_BACKUP.map(k => NOMBRE[k]), "Accesorios", "Actualización de hardware"];
    filas.splice(0, filas.length, ...filas.filter(f => permitidos.includes(f[0])).sort((a, b) => permitidos.indexOf(a[0]) - permitidos.indexOf(b[0])));
  }
  copiarFilaHorizontal(filas.map(([, val]) => val), btn);
}

export function filtrados() {
  const q = plano($("buscar").value).split(/\s+/).filter(Boolean);
  return inventario().filter(e => (!filtroEstado || e.estado === filtroEstado) && (!$("fSede").value || e.sede === $("fSede").value)
    && (!$("fArea").value || e.area === $("fArea").value) && (!$("fMarca").value || e.marca === $("fMarca").value)
    && (!$("fModelo").value || e.modelo === $("fModelo").value)
    && q.every(p => CAMPOS.some(([k]) => plano(e[k]).includes(p)) || plano(textoAccesorios(e)).includes(p) || plano(textoHardware(e)).includes(p)))
    .sort((a, b) => String(a[orden] || "").localeCompare(String(b[orden] || ""), "es", { numeric: true }) * (asc ? 1 : -1));
}

function opciones(id, campo, titulo) {
  const s = $(id), v = s.value, vals = [...new Set(inventario().map(e => e[campo]).filter(Boolean))].sort();
  s.replaceChildren(new Option(titulo, ""), ...vals.map(x => new Option(x, x)));
  s.value = vals.includes(v) ? v : "";
}

export function pintarInventario() {
  const db = state.db;
  opciones("fSede", "sede", "Ubicación o Sede: todas");
  opciones("fArea", "area", "Area: todas");
  opciones("fMarca", "marca", "Marca: todas");
  opciones("fModelo", "modelo", "Modelo: todos");

  const tarjetas = [["Total", "#1f2933", null], ...Object.entries(ESTADOS).map(([k, [c]]) => [k, c, k])];
  $("cards").replaceChildren(...tarjetas.map(([t, c, k]) => {
    const b = el("button", undefined, "card" + (filtroEstado === k && k ? " activa" : ""));
    b.style.setProperty("--c", c);
    b.append(el("b", inventario().filter(e => !k || e.estado === k).length), el("span", t));
    b.onclick = () => { filtroEstado = filtroEstado === k ? null : k; pintarInventario(); };
    return b;
  }));

  $("cab").replaceChildren(...[...COLUMNAS, "acta"].map(k => {
    const th = el("th", NOMBRE[k] + (orden === k ? (asc ? " ▲" : " ▼") : ""));
    th.onclick = () => { asc = orden === k ? !asc : true; orden = k; pintarInventario(); };
    return th;
  }), el("th", ""));

  const lista = filtrados();
  $("cuerpo").replaceChildren(...lista.map(e => filaEquipo(e, [...COLUMNAS, "acta"])));
  $("vacio").hidden = lista.length > 0;
  $("vacio").textContent = inventario().length ? "Ningún equipo coincide con la búsqueda." : "Aún no hay equipos.";
  $("cuenta").textContent = `Se exportan los ${lista.length} equipos que ves (de ${inventario().length}).`;
  $("resumen").textContent = `${inventario().length} equipos en inventario | Backup: ${db.equipos.filter(e => grupoDe(e) === "BACKUP").length} | Soporte: ${db.equipos.filter(e => grupoDe(e) === "SOPORTE").length}` + (db.equipos.some(e => e.demo) ? " | INCLUYE DATOS DE EJEMPLO" : "");
  $("ultimo").textContent = "Último respaldo descargado: " + (db.respaldo || "ninguno") + ". Los datos se guardan automáticamente en la nube.";
  const aviso = $("aviso");
  aviso.hidden = state.puedeGuardar;
  aviso.className = "aviso error";
  if (!state.puedeGuardar) {
    const reintentar = el("button", "Reintentar", "btn-mini"), descartar = el("button", "Descartar y recargar", "btn-mini");
    reintentar.type = descartar.type = "button";
    reintentar.onclick = () => guardar();
    descartar.onclick = () => $("btnActualizar").click();
    aviso.replaceChildren(el("b", "No se pudieron guardar los últimos cambios en la base de datos. "), document.createTextNode(`Motivo: ${state.errorSync}. `), reintentar, descartar);
  }
}

function filaEquipo(e, columnas) {
  const tr = el("tr");
  columnas.forEach(k => {
    const td = el("td");
    if (k === "estado") {
      const t = el("span", e.estado, "tag"), [c, f] = ESTADOS[e.estado] || ["#1f2933", "#e4e7eb"];
      t.style.setProperty("--c", c); t.style.setProperty("--f", f); td.append(t);
    } else if (k === "acta" && CON_ACTA.includes(e.estado)) {
      const t = el("span", e.acta || "SIN DATO", "tag"), [c, f] = e.acta === "SI" ? ["#1e7b34", "#dcf5e0"] : e.acta === "NO" ? ["#b42318", "#fee2e2"] : ["#93670a", "#fef3c7"];
      t.style.setProperty("--c", c); t.style.setProperty("--f", f); td.append(t);
    } else {
      td.textContent = k === "ram" ? textoRamCompleto(e) : k === "disco" ? textoDiscoCompleto(e) : e[k] || "-";
    }
    tr.append(td);
  });

  const td = el("td"), wrap = el("div", undefined, "acciones-fila");
  const ver = el("button", undefined, "btn-mini btn-ico ver-ico");
  ver.type = "button"; ver.innerHTML = ICONO_OJO;
  ver.title = puedeEditarAlgo() ? "Ver / Editar equipo" : "Ver detalle del equipo";
  ver.setAttribute("aria-label", ver.title);
  ver.onclick = () => abrirFicha(e);

  const copiar = el("button", undefined, "btn-mini btn-ico");
  copiar.type = "button"; copiar.innerHTML = ICONO_COPIAR; copiar.title = "Copiar datos del equipo (horizontal)";
  copiar.onclick = () => copiarEquipoTabla(e, copiar);
  wrap.append(ver, copiar);

  if (grupoDe(e) !== "INVENTARIO" && puedeEditarAlgo()) {
    const lib = el("button", "Liberar", "btn-liberar");
    lib.onclick = () => liberar(e);
    wrap.append(lib);
  }
  td.append(wrap); tr.append(td);
  return tr;
}

export function pintarExtra() {
  const db = state.db;
  const q = plano($("buscarExtra").value).split(/\s+/).filter(Boolean);
  const delGrupo = db.equipos.filter(e => grupoDe(e) === grupoExtra);
  const lista = delGrupo.filter(e => q.every(p => CAMPOS.some(([k]) => plano(e[k]).includes(p))));
  document.querySelectorAll(".sub button").forEach(b => {
    const g = b.dataset.grupo;
    b.textContent = `${nombreGrupo(g)} (${db.equipos.filter(e => grupoDe(e) === g).length})`;
    b.classList.toggle("activa", g === grupoExtra);
  });
  $("notaGrupo").textContent = grupoExtra === "SOPORTE" ? "Equipos con soporte que no se cobran al proyecto. No cuentan en el inventario." : "Equipos de respaldo. No cuentan en el inventario.";
  $("importarExtra").textContent = `Importar CSV a ${nombreGrupo(grupoExtra)}`;
  const columnas = grupoExtra === "BACKUP" ? CAMPOS_BACKUP : COLUMNAS_EXTRA;
  $("cabExtra").replaceChildren(...columnas.map(k => el("th", NOMBRE[k])), el("th", "Acciones"));
  $("cuerpoExtra").replaceChildren(...lista.map(e => filaEquipo(e, columnas)));
  $("vacioExtra").hidden = lista.length > 0;
  $("vacioExtra").textContent = delGrupo.length ? "Ningún equipo coincide con la búsqueda." : `Aún no hay equipos en ${nombreGrupo(grupoExtra)}.`;
}

function liberar(e) {
  if (!puedeEditarAlgo()) return;
  if (!confirm(`¿Liberar el equipo ${e.serial}? Pasará al inventario como DISPONIBLE en BODEGA y se borrarán usuario, cédula, cargo, acta y accesorios asignados.`)) return;
  const origen = grupoDe(e), antes = { ...e };
  Object.assign(e, { grupo: "INVENTARIO", estado: "DISPONIBLE", usuario: "", cedula: "", cargo: "", sede: "BODEGA", area: "BODEGA", acta: "", accesorios: [] });
  const diffs = registrarDiferencias(antes, e);
  cambio(e.serial, [`Liberado: pasó de ${nombreGrupo(origen)} al inventario (BODEGA)`, ...diffs].join(" | "));
  guardar();
  if (window.refrescarTodo) window.refrescarTodo();
}

function pintarAccesoriosFicha() {
  const total = tempAccesorios.reduce((s, a) => s + Number(a.cant || 1), 0);
  const editable = puedeEditarAlgo();
  $("sumAccesorios").textContent = `Accesorios asignados (${total})`;
  $("formAddAccesorio").hidden = !editable;
  $("listaAccesorios").replaceChildren(...tempAccesorios.map((a, idx) => {
    const chip = el("span", undefined, "chip");
    chip.append(`${a.nombre} (x${a.cant})`);
    if (editable) {
      const b = el("button", "×");
      b.type = "button"; b.title = "Quitar accesorio";
      b.onclick = () => { tempAccesorios.splice(idx, 1); pintarAccesoriosFicha(); };
      chip.append(b);
    }
    return chip;
  }));
}

function pintarHardwareFicha() {
  const editable = puedeEditarAlgo();
  $("sumHardware").textContent = `Actualización de hardware / Adición (${tempHardware.length})`;
  $("formAddHardware").hidden = !editable;
  $("listaHardware").replaceChildren(...tempHardware.map((h, idx) => {
    const chip = el("span", undefined, "chip");
    chip.append(h);
    if (editable) {
      const b = el("button", "×");
      b.type = "button"; b.title = "Quitar adición";
      b.onclick = () => { tempHardware.splice(idx, 1); pintarHardwareFicha(); };
      chip.append(b);
    }
    return chip;
  }));
}

export function abrirFicha(e) {
  if (!e && !(esAdmin() && state.modoEdicion)) return;
  editando = e || null;
  const editable = puedeEditarAlgo();

  $("tituloFicha").textContent = !e
    ? "Agregar equipo"
    : !editable
      ? "Detalle del equipo (Modo Vista - Solo lectura)"
      : esTecnico()
        ? "Editar asignación / notas / hardware (datos fijos bloqueados)"
        : "Detalle / Editar equipo (campos de fábrica bloqueados)";

  $("borrar").hidden = !(e && esAdmin() && state.modoEdicion);
  $("btnGuardarFicha").hidden = !editable;

  $("campos").replaceChildren(...CAMPOS.map(([k, n]) => {
    const l = el("label", n + (k === "serial" ? " *" : ""));
    let i;
    if (k === "estado") {
      i = el("select");
      i.append(...Object.keys(ESTADOS).map(x => new Option(x, x)));
    } else if (k === "tipo") {
      i = el("select");
      i.append(...TIPOS.map(x => new Option(x, x)));
    } else if (k === "area") {
      return campoArea(l, e);
    } else if (k === "acta") {
      return campoActa(e);
    } else if (k === "disco") {
      const wrap = el("div", undefined, "grupo-unidad");
      const inp = el("input");
      inp.type = "number"; inp.min = 0; inp.step = "any"; inp.name = "disco";
      inp.value = e ? (e.disco || "") : "";
      inp.disabled = !editable;
      const selU = el("select");
      selU.name = "discoUnidad";
      selU.append(new Option("GB", "GB"), new Option("TB", "TB"));
      selU.value = e ? (e.discoUnidad || "GB") : "GB";
      selU.disabled = !editable;
      wrap.append(inp, selU);
      l.append(wrap);
      return l;
    } else if (k === "obs") {
      if (e && e.obs && esTecnico() && editable) {
        const prevBox = el("div", e.obs, "aviso-obs-prev");
        i = el("textarea"); i.rows = 2; i.name = "obs"; i.value = "";
        i.placeholder = "Escribe aquí una nueva nota para agregar al historial de observaciones...";
        l.className = "ancho";
        l.firstChild.textContent = "Observaciones (anteriores protegidas + agregar nueva nota)";
        l.append(prevBox, i);
        return l;
      }
      i = el("textarea"); i.rows = 3; l.className = "ancho";
    } else {
      i = el("input");
      if (k === "ram") { i.type = "number"; i.min = 0; i.step = "any"; }
    }
    i.name = k;
    i.required = k === "serial" && editable;
    const def = k === "estado" ? "INSTALADO" : k === "tipo" ? "Laptop" : "";
    i.value = e ? (e[k] || def) : def;

    if (bloqueado(e, k)) {
      i.disabled = true;
      i.title = editable ? "Campo protegido para tu rol" : "Modo Vista (Solo lectura)";
    }
    l.append(i);
    return l;
  }));

  const forma = $("forma"), estado = forma.querySelector('[name="estado"]');
  if (!e) estado.value = grupoNuevo === "BACKUP" ? "DISPONIBLE" : "INSTALADO";
  estado.onchange = mostrarActa; mostrarActa();
  if (e && editable) ["usuario", "cedula"].forEach(k => forma.querySelector(`[name="${k}"]`).oninput = () => {
    const igual = ["usuario", "cedula"].every(c => forma.querySelector(`[name="${c}"]`).value.trim() === (e[c] || ""));
    forma.querySelectorAll('[name="acta"]').forEach(r => r.checked = !!igual && r.value === e.acta);
  });
  const donde = e ? grupoDe(e) : grupoNuevo;
  if (donde !== "INVENTARIO") $("tituloFicha").textContent += ` — ${nombreGrupo(donde)}`;

  if (donde === "BACKUP") {
    estado.value = "DISPONIBLE"; mostrarActa();
    const porCampo = new Map([...$("campos").children].map(c => [c.querySelector("[name]").name, c]));
    porCampo.forEach(c => c.hidden = true);
    CAMPOS_BACKUP.forEach(k => { const c = porCampo.get(k); c.hidden = false; $("campos").append(c); });
  }

  tempAccesorios = e && Array.isArray(e.accesorios) ? e.accesorios.map(x => ({ ...x })) : [];
  tempHardware = e && Array.isArray(e.hardware) ? [...e.hardware] : [];
  $("detAccesorios").open = tempAccesorios.length > 0;
  $("detHardware").open = tempHardware.length > 0;
  $("tipoAdicion").value = "Disco";
  $("tipoAdicion").onchange();
  pintarAccesoriosFicha();
  pintarHardwareFicha();

  if (e && Array.isArray(e.reasignacionHist) && e.reasignacionHist.length) {
    $("boxReasignacion").hidden = false;
    $("listaReasignacion").replaceChildren(...e.reasignacionHist.map(txt => el("li", txt)));
  } else {
    $("boxReasignacion").hidden = true;
  }

  if (e && Array.isArray(e.bodegaHist) && e.bodegaHist.length) {
    $("boxBodega").hidden = false;
    $("listaBodega").replaceChildren(...e.bodegaHist.slice(0, 2).map(txt => el("li", txt)));
  } else {
    $("boxBodega").hidden = true;
  }
  $("ficha").showModal();
}

function campoArea(l, e) {
  const actual = e && e.area || "", sel = el("select"), otra = el("input"), aviso = el("small", undefined, "error-area");
  const editable = puedeEditarAlgo();
  sel.name = "area"; sel.append(new Option("Sin área", ""), ...todasAreas().map(a => new Option(a, a)));
  if (actual && !todasAreas().includes(actual)) sel.append(new Option(`${actual} (fuera de la lista)`, actual));
  if (esAdmin() && editable) sel.append(new Option("OTRA", "__OTRA__"));
  sel.value = actual;
  sel.disabled = !editable;
  otra.name = "areaNueva"; otra.placeholder = "Nombre de la nueva área"; otra.hidden = true;
  const revisar = () => {
    const existe = otra.value.trim() && buscarArea(otra.value);
    aviso.textContent = existe ? `Ya existe el área "${existe}". Selecciónala en la lista.` : "";
    otra.setCustomValidity(existe ? aviso.textContent : "");
  };
  sel.onchange = () => { const es = sel.value === "__OTRA__"; otra.hidden = !es; otra.required = es; if (!es) { otra.value = ""; revisar(); } else otra.focus(); };
  otra.oninput = revisar;
  l.append(sel, otra, aviso);
  return l;
}

function campoActa(e) {
  const d = el("div", undefined, "campo-acta"), caja = el("div", undefined, "opciones-acta");
  const editable = puedeEditarAlgo();
  d.append("¿Ya firmó el acta? *");
  ["SI", "NO"].forEach(v => {
    const s = el("span"), r = el("input");
    r.type = "radio"; r.name = "acta"; r.value = v; r.checked = !!e && e.acta === v; r.disabled = !editable;
    const t = el("label"); t.style.flexDirection = "row"; t.style.alignItems = "center"; t.style.fontSize = "14px";
    t.append(r, v); s.append(t); caja.append(s);
  });
  d.append(caja);
  return d;
}

function mostrarActa() {
  const ver = CON_ACTA.includes($("forma").querySelector('[name="estado"]').value), caja = $("forma").querySelector(".campo-acta");
  const editable = puedeEditarAlgo();
  caja.hidden = !ver;
  caja.querySelectorAll("input").forEach(r => { r.required = ver && editable; r.disabled = !ver || !editable; });
}

function aplicarGuardadoFinal(n, datosPrevios) {
  const db = state.db;
  if (editando) {
    if (Array.isArray(editando.bodegaHist)) n.bodegaHist = [...editando.bodegaHist];
    if (Array.isArray(editando.reasignacionHist)) n.reasignacionHist = [...editando.reasignacionHist];

    const estadosEnUso = ["INSTALADO", "INSTALADO PRESTAMO"];
    const esReasignacionDirecta = estadosEnUso.includes(datosPrevios.estado) && estadosEnUso.includes(n.estado)
      && ((datosPrevios.usuario || "").trim() !== n.usuario || (datosPrevios.cedula || "").trim() !== n.cedula);

    let msgReasignacion = "";
    if (esReasignacionDirecta) {
      const fechaAhora = new Date().toLocaleString("es-CO");
      msgReasignacion = `Equipo se reasignó (no llegó a bodega) el ${fechaAhora}: antes asignado a ${datosPrevios.usuario || "Sin usuario"} (CC: ${datosPrevios.cedula || "N/A"}, Sede: ${datosPrevios.sede || "N/A"}, Área: ${datosPrevios.area || "N/A"}, Cargo: ${datosPrevios.cargo || "N/A"}) y pasó a ${n.usuario || "Sin usuario"} (CC: ${n.cedula || "N/A"}, Sede: ${n.sede || "N/A"}, Área: ${n.area || "N/A"}, Cargo: ${n.cargo || "N/A"}).`;
      n.reasignacionHist = [msgReasignacion, ...(n.reasignacionHist || [])];
    }

    const diffs = registrarDiferencias(datosPrevios, n);
    Object.assign(editando, n);
    if (msgReasignacion) cambio(n.serial, `${msgReasignacion}${diffs.length ? " | " + diffs.join(" | ") : ""}`);
    else if (diffs.length) cambio(n.serial, diffs.join(" | "));
  } else {
    db.equipos.push(n);
    cambio(n.serial, `Equipo agregado con estado "${n.estado}"` + (n.usuario ? ` asignado a "${n.usuario}"` : ""));
  }
  guardar();
  $("ficha").close();
  if (window.refrescarTodo) window.refrescarTodo();
  if ($("modalDetalleGrafico").open) $("modalDetalleGrafico").close();
}

function procesarFlujoEstados(n, datosPrevios) {
  const db = state.db;
  if (n.areaEsNueva) {
    if (n.area && n.estado !== "DISPONIBLE" && n.estado !== "DE BAJA" && !buscarArea(n.area)) db.areas.push(n.area);
    delete n.areaEsNueva;
  }
  const cambioDeEstado = !editando || datosPrevios.estado !== n.estado;

  if (n.estado === "DISPONIBLE" && cambioDeEstado && n.grupo !== "BACKUP" && (editando || n.grupo === "INVENTARIO")) {
    flujoPendiente = { n, datosPrevios };
    $("fechaBackup").value = ahoraLocal();
    $("fechaFormateo").value = ahoraLocal();
    $("modalDisponible").showModal();
    return;
  }

  if (n.estado === "DE BAJA" && cambioDeEstado) {
    const usrAnt = n.usuario || datosPrevios.usuario || "";
    n.sede = ""; n.area = ""; n.cargo = ""; n.cedula = ""; n.usuario = usrAnt;
    aplicarGuardadoFinal(n, datosPrevios);
    return;
  }

  if (n.estado === "PENDIENTE" && cambioDeEstado) {
    const area = n.area || datosPrevios.area || "Sin área";
    const sede = n.sede || datosPrevios.sede || "Sin sede";
    const usr = n.usuario || datosPrevios.usuario || "Sin usuario";
    aplicarGuardadoFinal(n, datosPrevios);
    $("textoPendiente").textContent = `Realizar el proceso para que el equipo quede disponible para la reasignación. El equipo pertenecía al área ${area}, sede ${sede} y lo tenía ${usr}.`;
    $("modalPendiente").showModal();
    return;
  }

  if (n.grupo === "INVENTARIO" && ["GARANTIA", "HURTADO", "DAÑO INDUCIDO"].includes(n.estado) && cambioDeEstado) {
    aplicarGuardadoFinal(n, datosPrevios);
    const disponibles = db.equipos.filter(eq => grupoDe(eq) === "INVENTARIO" && eq.estado === "DISPONIBLE" && eq.serial !== n.serial);
    $("tituloPrestamo").textContent = `Equipo marcado como ${n.estado}`;
    $("descPrestamo").textContent = `El equipo ${n.serial} permanece cargado a ${n.usuario || "Sin usuario"} (${n.area || "Sin área"}). ¿Deseas asignarle un equipo disponible en calidad de INSTALADO PRESTAMO?`;
    const sel = $("selEquipoPrestamo");
    if (disponibles.length) {
      sel.replaceChildren(...disponibles.map(d => new Option(`${d.serial} — ${d.marca || ""} ${d.modelo || "Sin modelo"} (Placa: ${d.activo || "N/A"})`.replace(/\s+/g, " "), d.serial)));
      $("btnConfirmarPrestamo").disabled = false;
    } else {
      sel.replaceChildren(new Option("No hay equipos en estado DISPONIBLE actualmente", ""));
      $("btnConfirmarPrestamo").disabled = true;
    }
    flujoPendiente = { equipoAfectado: editando || db.equipos.find(x => x.serial === n.serial), motivo: n.estado };
    $("modalPrestamo").showModal();
    return;
  }

  aplicarGuardadoFinal(n, datosPrevios);
}

export function initInventario() {
  ["buscar", "fSede", "fArea", "fMarca", "fModelo"].forEach(i => $(i).addEventListener("input", pintarInventario));
  $("buscarExtra").addEventListener("input", pintarExtra);
  document.querySelectorAll(".sub button").forEach(b => b.onclick = () => { grupoExtra = b.dataset.grupo; pintarExtra(); });

  $("btnAddAccesorio").onclick = () => {
    if (!puedeEditarAlgo()) return;
    const nombre = $("selAccesorio").value;
    const cant = Math.max(1, parseInt($("cantAccesorio").value, 10) || 1);
    const ex = tempAccesorios.find(x => x.nombre === nombre);
    if (ex) ex.cant += cant;
    else tempAccesorios.push({ nombre, cant });
    $("cantAccesorio").value = 1;
    pintarAccesoriosFicha();
  };

  $("tipoAdicion").onchange = () => {
    const t = $("tipoAdicion").value;
    if (t === "Disco") {
      $("valorAdicion").hidden = false; $("valorAdicion").placeholder = "Capacidad (ej: 1)";
      $("unidadAdicion").hidden = false; $("unidadAdicion").value = "TB"; $("descAdicion").hidden = true;
    } else if (t === "Memoria RAM") {
      $("valorAdicion").hidden = false; $("valorAdicion").placeholder = "RAM en GB (ej: 16)";
      $("unidadAdicion").hidden = true; $("descAdicion").hidden = true;
    } else {
      $("valorAdicion").hidden = true; $("unidadAdicion").hidden = true; $("descAdicion").hidden = false;
    }
  };

  $("btnAddHardware").onclick = () => {
    if (!puedeEditarAlgo()) return;
    const t = $("tipoAdicion").value;
    let texto = "";
    if (t === "Disco") {
      const val = $("valorAdicion").value.trim();
      if (!val) return alert("Ingresa la capacidad del disco adicional.");
      texto = `Adición Disco: ${val} ${$("unidadAdicion").value}`;
      $("valorAdicion").value = "";
    } else if (t === "Memoria RAM") {
      const val = $("valorAdicion").value.trim();
      if (!val) return alert("Ingresa la capacidad de RAM adicional en GB.");
      texto = `Adición RAM: ${val} GB`;
      $("valorAdicion").value = "";
    } else {
      const desc = $("descAdicion").value.trim();
      if (!desc) return alert("Describe el componente adicionado.");
      texto = `Adición Hardware: ${desc}`;
      $("descAdicion").value = "";
    }
    tempHardware.push(texto);
    pintarHardwareFicha();
  };

  $("forma").onsubmit = ev => {
    ev.preventDefault();
    if (!puedeEditarAlgo()) return;
    if (!editando && !esAdmin()) return alert("Solo el administrador puede crear equipos nuevos.");

    const db = state.db;
    const f = new FormData($("forma"));
    const n = Object.fromEntries(CAMPOS.map(([k]) => {
      if (editando && bloqueado(editando, k)) return [k, editando[k] || ""];
      return [k, String(f.get(k) || "").trim()];
    }));

    if (editando && editando.obs && esTecnico()) {
      const nuevaNota = String(f.get("obs") || "").trim();
      n.obs = nuevaNota ? `${editando.obs}\n[${state.sesionActual.nombre} - ${new Date().toLocaleDateString("es-CO")}]: ${nuevaNota}` : editando.obs;
    }

    n.discoUnidad = String(f.get("discoUnidad") || "GB");
    n.accesorios = tempAccesorios.map(x => ({ ...x }));
    n.hardware = [...tempHardware];
    n.grupo = editando ? grupoDe(editando) : grupoNuevo;
    if (!CON_ACTA.includes(n.estado)) n.acta = "";

    if (n.grupo === "BACKUP") {
      CAMPOS.forEach(([k]) => { if (!CAMPOS_BACKUP.includes(k)) n[k] = editando ? (editando[k] || "") : ""; });
      n.estado = "DISPONIBLE"; n.acta = "";
    }

    if (!n.serial) return alert("La Serie es obligatoria.");
    const repetido = db.equipos.find(x => x !== editando && plano(x.serial) === plano(n.serial));
    if (repetido) return alert(`Ya existe un equipo con esa Serie (está en ${nombreGrupo(grupoDe(repetido))}).`);
    if (n.area === "__OTRA__") {
      const nueva = String(f.get("areaNueva") || "").trim().replace(/\s+/g, " ").toUpperCase();
      if (!nueva || claveArea(nueva) === "otra") return alert("Escribe el nombre de la nueva área.");
      const existe = buscarArea(nueva);
      if (existe) return alert(`Ya existe el área "${existe}". Selecciónala en la lista.`);
      n.area = nueva; n.areaEsNueva = true;
    }

    const datosPrevios = editando ? { ...editando } : {};

    if (n.obs && n.grupo !== "BACKUP") {
      datosObsPendientes = { n, datosPrevios };
      $("textoObsModal").textContent = n.obs;
      $("btnBorrarObs").hidden = !esAdmin();
      $("modalObs").showModal();
      return;
    }

    procesarFlujoEstados(n, datosPrevios);
  };

  $("btnEditarObs").onclick = () => {
    datosObsPendientes = null;
    $("modalObs").close();
    const ta = $("forma").querySelector('textarea[name="obs"]');
    if (ta) ta.focus();
  };

  $("btnBorrarObs").onclick = () => {
    if (!datosObsPendientes || !esAdmin()) return;
    const { n, datosPrevios } = datosObsPendientes;
    n.obs = "";
    const ta = $("forma").querySelector('textarea[name="obs"]');
    if (ta) ta.value = "";
    datosObsPendientes = null;
    $("modalObs").close();
    procesarFlujoEstados(n, datosPrevios);
  };

  $("btnContinuarObs").onclick = () => {
    if (!datosObsPendientes) return;
    const { n, datosPrevios } = datosObsPendientes;
    datosObsPendientes = null;
    $("modalObs").close();
    procesarFlujoEstados(n, datosPrevios);
  };

  $("okPendiente").onclick = () => $("modalPendiente").close();

  $("cancelarDisp").onclick = () => { flujoPendiente = null; $("modalDisponible").close(); };
  $("formDisponible").onsubmit = ev => {
    ev.preventDefault();
    if (!flujoPendiente) return;
    const db = state.db;
    const { n, datosPrevios } = flujoPendiente;
    const fBackup = formatoFechaHora($("fechaBackup").value);
    const fFormateo = formatoFechaHora($("fechaFormateo").value);

    const areaAnt = n.area || datosPrevios.area || "Sin área";
    const sedeAnt = n.sede || datosPrevios.sede || "Sin sede";
    const usrAnt = n.usuario || datosPrevios.usuario || "Sin usuario";
    const veniaDePrestamo = datosPrevios.estado === "INSTALADO PRESTAMO";

    n.sede = "BODEGA"; n.area = "BODEGA"; n.cargo = ""; n.cedula = "";
    n.usuario = usrAnt === "Sin usuario" ? "" : usrAnt;

    const registroBodega = veniaDePrestamo
      ? `Equipo estaba en préstamo (INSTALADO PRESTAMO) a ${usrAnt} (área ${areaAnt}, sede ${sedeAnt}) y ya retornó a BODEGA; se realizó backup en la fecha ${fBackup} y formateo en la fecha ${fFormateo}.`
      : `Equipo pertenecía al área ${areaAnt} de la sede ${sedeAnt} del usuario ${usrAnt} y pasó a BODEGA; se realizó backup en la fecha ${fBackup} y formateo en la fecha ${fFormateo}.`;

    const prevHist = (editando && Array.isArray(editando.bodegaHist)) ? editando.bodegaHist : [];
    n.bodegaHist = [registroBodega, ...prevHist].slice(0, 2);
    if (editando && Array.isArray(editando.reasignacionHist)) n.reasignacionHist = [...editando.reasignacionHist];

    if (editando) {
      const diffs = registrarDiferencias(datosPrevios, n);
      Object.assign(editando, n);
      cambio(n.serial, `${registroBodega}${diffs.length ? " | " + diffs.join(" | ") : ""}`);
    } else {
      db.equipos.push(n);
      cambio(n.serial, registroBodega);
    }

    flujoPendiente = null;
    $("modalDisponible").close();
    $("ficha").close();
    if ($("modalDetalleGrafico").open) $("modalDetalleGrafico").close();
    guardar();
    if (window.refrescarTodo) window.refrescarTodo();
  };

  $("omitirPrestamo").onclick = () => { flujoPendiente = null; $("modalPrestamo").close(); };
  $("formPrestamo").onsubmit = ev => {
    ev.preventDefault();
    if (!flujoPendiente) return;
    const db = state.db;
    const seriePrestamo = $("selEquipoPrestamo").value;
    if (!seriePrestamo) { $("modalPrestamo").close(); return; }

    const eqPrestamo = db.equipos.find(x => x.serial === seriePrestamo);
    const { equipoAfectado, motivo } = flujoPendiente;
    if (eqPrestamo && equipoAfectado) {
      const antPrestamo = { ...eqPrestamo };
      eqPrestamo.sede = equipoAfectado.sede || "";
      eqPrestamo.area = equipoAfectado.area || "";
      eqPrestamo.cargo = equipoAfectado.cargo || "";
      eqPrestamo.cedula = equipoAfectado.cedula || "";
      eqPrestamo.usuario = equipoAfectado.usuario || "";
      eqPrestamo.estado = "INSTALADO PRESTAMO";
      eqPrestamo.acta = "NO";
      const notaP = `Préstamo asignado por ${motivo} del equipo serie ${equipoAfectado.serial}`;
      eqPrestamo.obs = eqPrestamo.obs ? `${eqPrestamo.obs} | ${notaP}` : notaP;

      const notaA = `Se asignó en préstamo el equipo serie ${eqPrestamo.serial}`;
      equipoAfectado.obs = equipoAfectado.obs ? `${equipoAfectado.obs} | ${notaA}` : notaA;

      const diffsP = registrarDiferencias(antPrestamo, eqPrestamo);
      cambio(eqPrestamo.serial, `Asignado como INSTALADO PRESTAMO a ${eqPrestamo.usuario || "usuario"} por ${motivo} del equipo ${equipoAfectado.serial} | ${diffsP.join(" | ")}`);
      cambio(equipoAfectado.serial, notaA);
    }

    flujoPendiente = null;
    $("modalPrestamo").close();
    guardar();
    if (window.refrescarTodo) window.refrescarTodo();
  };

  $("borrar").onclick = () => {
    if (!(esAdmin() && state.modoEdicion)) return;
    if (!confirm("¿Eliminar este equipo? Si salió de servicio, es mejor marcarlo \"DE BAJA\".")) return;
    state.db.equipos = state.db.equipos.filter(x => x !== editando);
    cambio(editando.serial, "Equipo eliminado del inventario");
    guardar();
    $("ficha").close();
    if ($("modalDetalleGrafico").open) $("modalDetalleGrafico").close();
    if (window.refrescarTodo) window.refrescarTodo();
  };

  $("cancelar").onclick = () => $("ficha").close();
  $("nuevo").onclick = () => { if (esAdmin() && state.modoEdicion) { grupoNuevo = $("backup").hidden ? "INVENTARIO" : grupoExtra; abrirFicha(); } };
  $("nuevoExtra").onclick = () => { if (esAdmin() && state.modoEdicion) { grupoNuevo = grupoExtra; abrirFicha(); } };
}
