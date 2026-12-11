import {
  CLAVE_RESPALDO, ICONO_NUBE_OK, ICONO_NUBE_ERROR, ICONO_NUBE_TRABAJANDO, ICONO_NUBE_OFF, AREAS, CAMPOS, CAMPOS_FIJOS_EQUIPO, CAMPOS_BLOQUEADOS_ADMIN,
  sb
} from "./config.js";

export const $ = i => document.getElementById(i);
export function el(t, texto, clase) {
  const e = document.createElement(t);
  if (texto !== undefined) e.textContent = texto;
  if (clase) e.className = clase;
  return e;
}

export const plano = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const hoy = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const ahoraLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

export function formatoFechaCorta(isoDate) {
  if (!isoDate || !isoDate.includes("-")) return isoDate || "";
  const [a, m, d] = isoDate.split("-");
  return `${d}/${m}/${a}`;
}
export function formatoFechaHora(iso) {
  if (!iso) return "Sin fecha";
  const [f, h] = iso.split("T");
  const [a, m, d] = f.split("-");
  return `${d}/${m}/${a} ${h || ""}`.trim();
}
export const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Estado global compartido entre pestañas
export const state = {
  db: { equipos: [], historial: [], novedades: [], areas: [], respaldo: null, cambios: false },
  perfiles: [],          // usuarios de la app (solo los carga el administrador)
  plantillas: [],        // plantillas creadas por el administrador (tabla "plantillas")
  errorPlantillas: "",
  puedeGuardar: true,
  errorSync: "",
  sesionActual: null,
  modoEdicion: false
};

export const esAdmin = () => state.sesionActual?.rol === "admin";
export const esTecnico = () => state.sesionActual?.rol === "tecnico";
export const esBasico = () => state.sesionActual?.rol === "basico";
export const puedeEditarAlgo = () => state.modoEdicion && (esAdmin() || esTecnico());

export function bloqueado(e, k) {
  if (!puedeEditarAlgo()) return true;
  if (esTecnico()) return CAMPOS_FIJOS_EQUIPO.has(k);
  if (esAdmin()) return Boolean(e && CAMPOS_BLOQUEADOS_ADMIN.has(k) && (k === "serial" || !!e[k]));
  return true;
}

export function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export const claveArea = t => plano(t).replace(/\s+/g, " ");
export const todasAreas = () => [...AREAS, ...(state.db.areas || [])];
export const buscarArea = t => todasAreas().find(a => claveArea(a) === claveArea(t));
export const grupoDe = e => e.grupo || "INVENTARIO";
export const nombreGrupo = g => g.charAt(0) + g.slice(1).toLowerCase();
export const inventario = () => state.db.equipos.filter(e => grupoDe(e) === "INVENTARIO");

export function migrar() {
  const db = state.db;
  db.areas = Array.isArray(db.areas) ? db.areas : [];
  db.novedades = Array.isArray(db.novedades) ? db.novedades : [];
  db.novedades.forEach(n => {
    if (!Array.isArray(n.partes)) {
      n.partes = (n.nombreParte || n.numeroParte) ? [{ nombre: n.nombreParte || "", numero: n.numeroParte || "" }] : [];
    }
  });
  db.equipos = Array.isArray(db.equipos) ? db.equipos : [];
  db.historial = Array.isArray(db.historial) ? db.historial : [];
  db.equipos.forEach(e => {
    e.grupo = grupoDe(e);
    if (e.area) e.area = buscarArea(e.area) || e.area;
  });
}

// =========================================================================
// CAPA DE DATOS: cada equipo, novedad y evento es una fila en su tabla de Supabase.
// La app trabaja en memoria (state.db) y guardar() sube SOLO lo que cambió.
// La seguridad real la pone la base de datos (RLS): sin sesión no se ve nada.
// =========================================================================
const T = v => (v == null ? "" : String(v));
const aLista = v => (Array.isArray(v) ? v : []);

export const equipoADb = e => ({
  serial: T(e.serial).trim(), grupo: grupoDe(e), estado: T(e.estado), sede: T(e.sede), area: T(e.area),
  cargo: T(e.cargo), cedula: T(e.cedula), usuario: T(e.usuario), tipo: T(e.tipo), marca: T(e.marca),
  modelo: T(e.modelo), producto: T(e.producto), placa: T(e.activo), mac: T(e.mac), ram: T(e.ram),
  disco: T(e.disco), disco_unidad: T(e.discoUnidad) || "GB", so: T(e.so),
  producto_cargador: T(e.productocargador), sn_cargador: T(e.sncargador), obs: T(e.obs), acta: T(e.acta),
  demo: !!e.demo,
  bodega_hist: aLista(e.bodegaHist).map(T), reasignacion_hist: aLista(e.reasignacionHist).map(T),
  accesorios: aLista(e.accesorios).map(a => ({ nombre: T(a.nombre), cantidad: Number(a.cant) || 1 })),
  hardware: aLista(e.hardware).map(T)
});

const dbAEquipo = (r, accesorios, hardware) => {
  const e = {
    sede: r.sede, area: r.area, cargo: r.cargo, cedula: r.cedula, estado: r.estado, usuario: r.usuario,
    tipo: r.tipo, marca: r.marca, modelo: r.modelo, producto: r.producto, serial: r.serial, activo: r.placa,
    mac: r.mac, ram: r.ram, disco: r.disco, discoUnidad: r.disco_unidad, so: r.so,
    productocargador: r.producto_cargador, sncargador: r.sn_cargador, obs: r.obs, acta: r.acta, grupo: r.grupo,
    accesorios: accesorios.map(a => ({ nombre: a.nombre, cant: a.cantidad })),
    hardware: hardware.map(h => h.descripcion),
    bodegaHist: r.bodega_hist || [], reasignacionHist: r.reasignacion_hist || []
  };
  if (r.demo) e.demo = true;
  return e;
};

export const novedadADb = n => ({
  id: T(n.id), placa: T(n.placa), serial: T(n.serial), modelo: T(n.modelo), ticket_coltanques: T(n.ticketColtanques),
  estado_usuario: T(n.estadoUsuario), novedad: T(n.novedad), observacion: T(n.observacion),
  nota_pendiente: T(n.notaPendiente), caso_lenovo: T(n.casoLenovo), fecha_reporte: T(n.fechaReporte),
  usuario: T(n.usuario), area: T(n.area), acta_firmada: T(n.actaFirmada), estado: T(n.estado) || "ABIERTO",
  solucion: T(n.solucion),
  partes: aLista(n.partes).map(p => ({ nombre: T(p.nombre), numero: T(p.numero) }))
});

const dbANovedad = (r, partes) => {
  const ps = partes.map(p => ({ nombre: p.nombre, numero: p.numero }));
  return {
    id: r.id, placa: r.placa, serial: r.serial, modelo: r.modelo, ticketColtanques: r.ticket_coltanques,
    estadoUsuario: r.estado_usuario, novedad: r.novedad, observacion: r.observacion, notaPendiente: r.nota_pendiente,
    partes: ps, numeroParte: ps.map(p => p.numero).filter(Boolean).join(" / "),
    nombreParte: ps.map(p => p.nombre).filter(Boolean).join(" / "),
    casoLenovo: r.caso_lenovo, fechaReporte: r.fecha_reporte || "", usuario: r.usuario, area: r.area,
    actaFirmada: r.acta_firmada, estado: r.estado, solucion: r.solucion
  };
};

const historialADb = h => ({ id: T(h.id), fecha: T(h.fecha), serial: T(h.serial), texto: T(h.texto) });

const verificar = res => { if (res && res.error) throw new Error(res.error.message || String(res.error)); return res; };
const enLotes = async (arr, n, fn) => { for (let i = 0; i < arr.length; i += n) await fn(arr.slice(i, i + n)); };

async function leerTabla(tabla, orden, asc = true) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from(tabla).select("*").order(orden, { ascending: asc }).range(desde, desde + 999);
    verificar({ error });
    filas.push(...data);
    if (data.length < 1000) break;
  }
  return filas;
}

// Foto de lo que ya está en la base de datos (para saber qué cambió)
let snap = { equipos: new Map(), novedades: new Map(), historial: new Set(), areas: new Set() };

function tomarFoto() {
  const db = state.db;
  snap = {
    equipos: new Map(db.equipos.map(e => [T(e.serial).trim(), JSON.stringify(equipoADb(e))])),
    novedades: new Map(db.novedades.map(n => [T(n.id), JSON.stringify(novedadADb(n))])),
    historial: new Set(db.historial.map(h => T(h.id))),
    areas: new Set(db.areas.map(T).filter(Boolean))
  };
}

// Indicador de conexión: solo un icono (verde = guardado, rojo = error, naranja = trabajando, gris = sin conexión)
export function ponerBadge(texto, tipo) {
  const b = $("badgeSync");
  if (!b) return;
  b.innerHTML = tipo === "ok" ? ICONO_NUBE_OK : tipo === "error" ? ICONO_NUBE_ERROR : tipo === "trabajando" ? ICONO_NUBE_TRABAJANDO : ICONO_NUBE_OFF;
  b.dataset.estado = tipo || "";
  b.title = tipo === "error" ? `Error al guardar: ${state.errorSync || "revisa tu conexión"}` : texto;
  b.setAttribute("aria-label", b.title);
}

export async function cargarDatos() {
  ponerBadge("Cargando datos...", "trabajando");
  const [eq, acc, hw, nov, par, his, are] = await Promise.all([
    leerTabla("equipos", "serial"), leerTabla("equipo_accesorios", "id"), leerTabla("equipo_hardware", "id"),
    leerTabla("novedades", "creado", false), leerTabla("novedad_partes", "orden"),
    leerTabla("historial", "creado", false), leerTabla("areas", "nombre")
  ]);
  const agrupar = (filas, col) => { const m = new Map(); filas.forEach(f => { if (!m.has(f[col])) m.set(f[col], []); m.get(f[col]).push(f); }); return m; };
  const accPor = agrupar(acc, "serial"), hwPor = agrupar(hw, "serial"), parPor = agrupar(par, "novedad_id");
  let respaldo = null;
  try { respaldo = localStorage.getItem(CLAVE_RESPALDO); } catch (e) {}
  state.db = {
    equipos: eq.map(r => dbAEquipo(r, accPor.get(r.serial) || [], hwPor.get(r.serial) || [])),
    novedades: nov.map(r => dbANovedad(r, parPor.get(r.id) || [])),
    historial: his.map(h => ({ id: h.id, fecha: h.fecha, serial: h.serial, texto: h.texto })),
    areas: are.map(a => a.nombre),
    respaldo, cambios: false
  };
  migrar();
  tomarFoto();
  await cargarPlantillas();
  state.puedeGuardar = true; state.errorSync = "";
  ponerBadge("Conectado: datos guardados en la nube", "ok");
}

// Las plantillas se cargan aparte: si la tabla aún no existe (falta ejecutar sql/05_plantillas.sql) el resto de la app sigue funcionando.
export async function cargarPlantillas() {
  try {
    state.plantillas = (await leerTabla("plantillas", "creado")).map(p => ({ id: p.id, nombre: p.nombre, contenido: p.contenido }));
    state.errorPlantillas = "";
  } catch (e) {
    console.error("No se pudieron cargar las plantillas:", e);
    state.plantillas = [];
    state.errorPlantillas = e.message || String(e);
  }
}

export async function cargarPerfiles() {
  const { data, error } = await sb.from("perfiles").select("*").order("correo");
  verificar({ error });
  state.perfiles = data;
}

async function sincronizarCambios() {
  const db = state.db;
  db.novedades.forEach(n => { if (!n.id) n.id = genId(); });

  // 1) Equipos y novedades nuevos o modificados (cada uno se guarda completo y atómico)
  const eqSubir = [];
  db.equipos.forEach(e => {
    const fila = equipoADb(e);
    if (!fila.serial) return;
    const h = JSON.stringify(fila);
    if (snap.equipos.get(fila.serial) !== h) eqSubir.push([fila, h]);
  });
  await enLotes(eqSubir, 50, async lote => {
    verificar(await sb.rpc("guardar_equipos", { items: lote.map(x => x[0]) }));
    lote.forEach(([f, h]) => snap.equipos.set(f.serial, h));
  });

  const novSubir = [];
  db.novedades.forEach(n => {
    const fila = novedadADb(n), h = JSON.stringify(fila);
    if (snap.novedades.get(fila.id) !== h) novSubir.push([fila, h]);
  });
  await enLotes(novSubir, 50, async lote => {
    verificar(await sb.rpc("guardar_novedades", { items: lote.map(x => x[0]) }));
    lote.forEach(([f, h]) => snap.novedades.set(f.id, h));
  });

  // 2) Historial y áreas nuevos (del más viejo al más nuevo, para conservar el orden)
  const hisNuevo = [...db.historial].reverse().filter(h => !snap.historial.has(T(h.id)));
  await enLotes(hisNuevo, 200, async lote => {
    verificar(await sb.from("historial").upsert(lote.map(historialADb), { onConflict: "id", ignoreDuplicates: true }));
    lote.forEach(h => snap.historial.add(T(h.id)));
  });
  const areasAct = new Set(db.areas.map(T).filter(Boolean));
  const areasNuevas = [...areasAct].filter(a => !snap.areas.has(a));
  if (areasNuevas.length) {
    verificar(await sb.from("areas").upsert(areasNuevas.map(nombre => ({ nombre })), { onConflict: "nombre", ignoreDuplicates: true }));
    areasNuevas.forEach(a => snap.areas.add(a));
  }

  // 3) Borrados (se comprueba que la base de datos realmente los haya borrado)
  const borrar = async (tabla, col, ids, quitar) => {
    await enLotes(ids, 100, async lote => {
      const { data, error } = await sb.from(tabla).delete().in(col, lote).select(col);
      verificar({ error });
      if (!data || !data.length) throw new Error(`No tienes permiso para eliminar registros de ${tabla}.`);
      lote.forEach(quitar);
    });
  };
  const eqActuales = new Set(db.equipos.map(e => T(e.serial).trim()));
  await borrar("equipos", "serial", [...snap.equipos.keys()].filter(k => !eqActuales.has(k)), k => snap.equipos.delete(k));
  const novActuales = new Set(db.novedades.map(n => T(n.id)));
  await borrar("novedades", "id", [...snap.novedades.keys()].filter(k => !novActuales.has(k)), k => snap.novedades.delete(k));
  const hisActuales = new Set(db.historial.map(h => T(h.id)));
  await borrar("historial", "id", [...snap.historial].filter(k => !hisActuales.has(k)), k => snap.historial.delete(k));
  await borrar("areas", "nombre", [...snap.areas].filter(k => !areasAct.has(k)), k => snap.areas.delete(k));
}

let sincronizando = false, pendiente = false;
export const hayGuardadoPendiente = () => sincronizando || pendiente;

export function guardar() {
  pendiente = true;
  if (!sincronizando) ejecutarSincronizacion();
}

async function ejecutarSincronizacion() {
  sincronizando = true;
  try {
    while (pendiente) {
      pendiente = false;
      ponerBadge("Guardando cambios...", "trabajando");
      await sincronizarCambios();
    }
    state.puedeGuardar = true; state.errorSync = "";
    ponerBadge("Conectado: datos guardados en la nube", "ok");
  } catch (err) {
    console.error("Error guardando en Supabase:", err);
    state.puedeGuardar = false;
    state.errorSync = err.message || "Error desconocido";
    ponerBadge("Error al guardar", "error");
  } finally {
    sincronizando = false;
    if (window.refrescarTodo) window.refrescarTodo();
  }
}

// Vuelve a leer todo de la base de datos (ve los cambios de otros usuarios)
export async function recargarDatos() {
  if (hayGuardadoPendiente() || !state.puedeGuardar) return false;
  await cargarDatos();
  if (window.refrescarTodo) window.refrescarTodo();
  return true;
}

export function cambio(serial, texto) {
  const autor = state.sesionActual ? `[${state.sesionActual.nombre}] ` : "";
  state.db.historial.unshift({
    id: genId(),
    fecha: new Date().toLocaleString("es-CO"),
    serial,
    texto: `${autor}${texto}`
  });
  state.db.cambios = true;
}

// Helpers de texto de Hardware, Accesorios y Copiado
export function textoDiscoBase(e) {
  if (!e.disco) return "";
  return `${e.disco} ${e.discoUnidad || "GB"}`;
}
export function textoRamCompleto(e) {
  const partes = [];
  if (e.ram) partes.push(`${e.ram} GB`);
  if (Array.isArray(e.hardware)) {
    e.hardware.forEach(h => {
      if (h.startsWith("Adición RAM: ")) partes.push(h.replace("Adición RAM: ", "").trim());
    });
  }
  return partes.length ? partes.join(" / ") : "-";
}
export function textoDiscoCompleto(e) {
  const partes = [];
  if (e.disco) partes.push(`${e.disco} ${e.discoUnidad || "GB"}`);
  if (Array.isArray(e.hardware)) {
    e.hardware.forEach(h => {
      if (h.startsWith("Adición Disco: ")) partes.push(h.replace("Adición Disco: ", "").trim());
    });
  }
  return partes.length ? partes.join(" / ") : "-";
}
export function textoAccesorios(e) {
  if (!Array.isArray(e.accesorios) || !e.accesorios.length) return "Ninguno";
  return e.accesorios.map(a => `${a.nombre} (x${a.cant})`).join(", ");
}
export function textoHardware(e) {
  if (!Array.isArray(e.hardware) || !e.hardware.length) return "Ninguna";
  return e.hardware.join(", ");
}

export function registrarDiferencias(anterior, nuevo) {
  const cambios = [];
  CAMPOS.forEach(([k, etiqueta]) => {
    const vAnt = k === "disco" ? textoDiscoBase(anterior) : (anterior[k] || "").trim();
    const vNue = k === "disco" ? textoDiscoBase(nuevo) : (nuevo[k] || "").trim();
    if (vAnt !== vNue) {
      cambios.push(`Equipo antes tenía ${etiqueta} "${vAnt || "Vacío"}" y se actualizó a "${vNue || "Vacío"}"`);
    }
  });
  const accAnt = textoAccesorios(anterior), accNue = textoAccesorios(nuevo);
  if (accAnt !== accNue) cambios.push(`Accesorios actualizados: antes "${accAnt}" → ahora "${accNue}"`);

  const hwAnt = textoHardware(anterior), hwNue = textoHardware(nuevo);
  if (hwAnt !== hwNue) cambios.push(`Actualización de hardware: antes "${hwAnt}" → ahora "${hwNue}"`);

  return cambios;
}

export async function copiarHtmlYTexto(html, textoPlano, btn) {
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([textoPlano], { type: "text/plain" })
        })
      ]);
    } else {
      await navigator.clipboard.writeText(textoPlano);
    }
  } catch (err) {
    const ta = el("textarea", textoPlano);
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove();
  }
  const orig = btn.innerHTML;
  btn.textContent = btn.classList.contains("btn-ico") ? "✓" : "¡Copiado!";
  btn.classList.add("ok");
  setTimeout(() => { btn.innerHTML = orig; btn.classList.remove("ok"); }, 1400);
}

export function copiarFilaHorizontal(valores, btn) {
  const celdasHtml = valores.map(val => `<td style="border:1px solid #cbd2d9;padding:6px 10px;font-family:Segoe UI,sans-serif;font-size:12px">${escHtml(val)}</td>`).join("");
  const html = `<table style="border-collapse:collapse"><tr>${celdasHtml}</tr></table>`;
  const textoPlano = valores.join("\t");
  copiarHtmlYTexto(html, textoPlano, btn);
}
