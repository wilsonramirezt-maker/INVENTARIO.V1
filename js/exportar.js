import {
  CAMPOS, NOMBRE, CON_ACTA, CAMPOS_BACKUP, ESTADOS, TIPOS, CAMPOS_NOVEDAD, CLAVE_RESPALDO
} from "./config.js";
import {
  $, el, plano, hoy, escHtml, state, esAdmin, buscarArea, grupoDe,
  nombreGrupo, migrar, guardar, cambio, textoRamCompleto, textoDiscoCompleto,
  textoAccesorios, textoHardware, registrarDiferencias
} from "./state.js";
import { filtrados, grupoExtra, resetFiltroEstado } from "./inventario.js";
import { novedadesFiltradas, resumenPartesNov, resetFiltroEstadoNov } from "./novedades.js";
import { limpiarSeleccionHist } from "./historial.js";

function bajar(nombre, contenido, tipo) {
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.download = nombre;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const SIN_ACTA = CAMPOS.filter(c => c[0] !== "acta");
const matriz = lista => [
  [...SIN_ACTA.map(c => c[0] === "disco" ? "Disco (GB)" : c[1]), "Accesorios", "Actualización de hardware", "Acta firmada"],
  ...lista.map(e => [
    ...SIN_ACTA.map(([k]) => {
      if (k === "ram") return textoRamCompleto(e) === "-" ? "" : textoRamCompleto(e);
      if (k === "disco") return textoDiscoCompleto(e) === "-" ? "" : textoDiscoCompleto(e);
      return e[k] || "";
    }),
    textoAccesorios(e) === "Ninguno" ? "" : textoAccesorios(e),
    textoHardware(e) === "Ninguna" ? "" : textoHardware(e),
    e.acta || ""
  ])
];

const matrizNovedades = lista => [
  [...CAMPOS_NOVEDAD.map(([, t]) => t), "Nota Pendiente"],
  ...lista.map(n => {
    const rp = resumenPartesNov(n);
    return [...CAMPOS_NOVEDAD.map(([k]) => {
      if (k === "nombreParte") return rp.nombres;
      if (k === "numeroParte") return rp.numeros;
      return n[k] || "";
    }), n.notaPendiente || ""];
  })
];

const celdaCsv = v => { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
const aCsv = m => "\uFEFF" + m.map(f => f.map(celdaCsv).join(";")).join("\r\n");

function bajarHtml(m, nombre) {
  bajar(`${nombre}_${hoy()}.html`, `<!doctype html><meta charset="utf-8"><title>Inventario ${hoy()}</title><style>body{font-family:Segoe UI,sans-serif;color:#1f2933}h1{background:#1f2933;color:#fff;padding:16px;font-size:20px}table{border-collapse:collapse;font-size:13px}td,th{border:1px solid #cbd2d9;padding:6px 10px;text-align:left}th{background:#f3f4f6}</style><h1>Inventario de equipos - ${hoy()}</h1><p>${m.length - 1} equipos</p><table>${m.map((f, i) => "<tr>" + f.map(v => i ? `<td>${escHtml(v)}</td>` : `<th>${escHtml(v)}</th>`).join("") + "</tr>").join("")}</table>`, "text/html");
}

const TABLA = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(b) { let c = 0xffffffff; for (const x of b) c = TABLA[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(archivos) {
  const partes = [], central = []; let pos = 0; const enc = new TextEncoder();
  const bloque = (...c) => { const b = []; for (const [v, n] of c) for (let i = 0; i < n; i++) b.push((v >>> (8 * i)) & 255); return new Uint8Array(b); };
  for (const [nombre, texto] of archivos) {
    const n = enc.encode(nombre), d = enc.encode(texto), c = crc32(d);
    const com = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    partes.push(bloque([0x04034b50, 4], ...com), n, d); central.push(bloque([0x02014b50, 4], [20, 2], ...com, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]), n); pos += 30 + n.length + d.length;
  }
  const tam = central.reduce((s, x) => s + x.length, 0);
  return new Blob([...partes, ...central, bloque([0x06054b50, 4], [0, 2], [0, 2], [archivos.length, 2], [archivos.length, 2], [tam, 4], [pos, 4], [0, 2])]);
}

function libro(m) {
  const col = i => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + i % 26), X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const NS = "http://schemas.openxmlformats.org", R = NS + "/officeDocument/2006/relationships", CT = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const filas = m.map((f, r) => `<row r="${r + 1}">${f.map((v, c) => `<c r="${col(c)}${r + 1}" t="inlineStr"${r ? "" : ' s="1"'}><is><t xml:space="preserve">${escHtml(v)}</t></is></c>`).join("")}</row>`).join("");
  return zip([
    ["[Content_Types].xml", `${X}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CT}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/></Types>`],
    ["_rels/.rels", `${X}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${X}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="Inventario" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${X}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ["xl/worksheets/sheet1.xml", `${X}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${m[0].length}" width="20" customWidth="1"/></cols><sheetData>${filas}</sheetData><autoFilter ref="A1:${col(m[0].length - 1)}${m.length}"/></worksheet>`]
  ]);
}

function leerCsv(t) {
  t = t.replace(/^\uFEFF/, ""); const p = t.split(/\r?\n/)[0], sep = [";", ",", "\t"].sort((a, b) => p.split(b).length - p.split(a).length)[0];
  const filas = []; let f = [], c = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"' && c === "") q = true; else if (x === sep) { f.push(c); c = ""; }
    else if (x === "\n") { f.push(c); filas.push(f); f = []; c = ""; } else if (x !== "\r") c += x;
  }
  if (c !== "" || f.length) { f.push(c); filas.push(f); }
  return filas.filter(r => r.some(v => v.trim()));
}

function importar(texto, grupo = "INVENTARIO") {
  if (!(esAdmin() && state.modoEdicion)) return;
  const db = state.db;
  const lineas = leerCsv(texto);
  const idxCab = lineas.findIndex(r => r.some(h => ["serie", "serial"].includes(plano(h))));
  if (idxCab === -1) return alert("Falta la columna \"Serie\". Usa la plantilla.");
  const cab = lineas[idxCab], filas = lineas.slice(idxCab + 1);
  const claves = cab.map(h => {
    const p = plano(h);
    if (p === "serial") return "serial";
    if (p === "activo" || p === "placa") return "activo";
    if (p === "disco (gb)" || p === "disco") return "disco";
    return (CAMPOS.find(([k, n]) => p === plano(n) || p === k) || [])[0];
  }).map(k => grupo === "BACKUP" && !CAMPOS_BACKUP.includes(k) ? undefined : k);

  let nuevos = 0, act = 0, sin = 0, raros = 0;
  const otroGrupo = [], areasMalas = new Set();
  const copia = db.equipos.map(e => ({ ...e })), indice = new Map(copia.map(e => [plano(e.serial), e])), tocados = [];

  for (const r of filas) {
    const d = {};
    claves.forEach((k, i) => {
      let v = (r[i] || "").trim().replace(/^'(?=[=+\-@])/, ""); if (!k || !v) return;
      if (k === "estado") {
        const pe = plano(v);
        if (pe === "activo") v = "INSTALADO";
        else if (pe === "en bodega") v = "DISPONIBLE";
        else if (pe === "en reparacion") v = "GARANTIA";
        else v = Object.keys(ESTADOS).find(x => plano(x) === pe);
        if (!v) { raros++; return; }
      }
      if (k === "area") { const a = buscarArea(v); if (!a) { areasMalas.add(v); return; } v = a; }
      if (k === "acta") { v = plano(v).toUpperCase(); if (v !== "SI" && v !== "NO") { raros++; return; } }
      if (k === "tipo") { v = TIPOS.find(x => plano(x) === plano(v)) || v; }
      if (k === "disco") {
        const m = v.match(/^([\d.,]+)\s*(tb|gb)?$/i);
        if (m) { d.disco = m[1].replace(",", "."); d.discoUnidad = (m[2] || "GB").toUpperCase(); }
        else { d.disco = v; d.discoUnidad = "GB"; }
        return;
      }
      d[k] = v;
    });
    if (!d.serial) { sin++; continue; }
    const e = indice.get(plano(d.serial));
    if (e) {
      if (grupoDe(e) !== grupo) { otroGrupo.push(`${e.serial} (${nombreGrupo(grupoDe(e))})`); continue; }
      delete d.serial;
      const cambiaPersona = ["usuario", "cedula"].some(k => d[k] && d[k] !== (e[k] || ""));
      if (!CON_ACTA.includes(d.estado || e.estado)) d.acta = "";
      else if (cambiaPersona && !d.acta) d.acta = "";
      const diffs = registrarDiferencias(e, { ...e, ...d });
      if (diffs.length) { Object.assign(e, d); act++; tocados.push([e.serial, `Actualizado por importación: ${diffs.join(" | ")}`]); }
    } else {
      const n = { estado: grupo === "BACKUP" ? "DISPONIBLE" : "INSTALADO", tipo: grupo === "BACKUP" ? "" : "Laptop", discoUnidad: "GB", ...d, grupo };
      if (!CON_ACTA.includes(n.estado)) n.acta = "";
      copia.push(n); indice.set(plano(n.serial), n); nuevos++; tocados.push([n.serial, `Agregado por importación (${n.estado})`]);
    }
  }
  const sinCol = cab.filter((h, i) => !claves[i]);
  if (!confirm(`Se importa en: ${nombreGrupo(grupo)}\nEquipos nuevos: ${nuevos}\nActualizados: ${act}\nFilas sin serie (omitidas): ${sin}\nEstados o actas no reconocidos (omitidos): ${raros}\nÁreas fuera de la lista (no se cargan): ${[...areasMalas].join(", ") || "ninguna"}\nSeries que ya están en otro grupo (omitidas): ${otroGrupo.join(", ") || "ninguna"}\nColumnas ignoradas: ${sinCol.join(", ") || "ninguna"}\n\n¿Aplicar?`)) return;
  db.equipos = copia; tocados.forEach(([s, t]) => cambio(s, t)); guardar();
  if (window.refrescarTodo) window.refrescarTodo();
}

const leer = async f => {
  const b = await f.arrayBuffer();
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); }
  catch (e) { return new TextDecoder("windows-1252").decode(b); }
};

export function initExportarImportar() {
  $("csv").onclick = () => bajar(`inventario_${hoy()}.csv`, aCsv(matriz(filtrados())), "text/csv");
  $("html").onclick = () => bajarHtml(matriz(filtrados()), "inventario");
  $("xlsx").onclick = () => bajar(`inventario_${hoy()}.xlsx`, libro(matriz(filtrados())), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

  $("csvNov").onclick = () => bajar(`novedades_garantias_${hoy()}.csv`, aCsv(matrizNovedades(novedadesFiltradas())), "text/csv");
  $("xlsxNov").onclick = () => bajar(`novedades_garantias_${hoy()}.xlsx`, libro(matrizNovedades(novedadesFiltradas())), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

  $("general").onclick = () => {
    if (!state.db.equipos.length) return alert("No hay equipos para exportar.");
    $("modalGeneral").showModal();
  };
  $("cerrarGeneral").onclick = () => $("modalGeneral").close();
  document.querySelectorAll("[data-formato]").forEach(b => b.onclick = () => {
    const lista = [...state.db.equipos].sort((a, b) => grupoDe(a).localeCompare(grupoDe(b)));
    const m = matriz(lista).map((f, i) => [i ? nombreGrupo(grupoDe(lista[i - 1])) : "Grupo", ...f]);
    const nombre = "inventario_general", formato = b.dataset.formato;
    if (formato === "xlsx") bajar(`${nombre}_${hoy()}.xlsx`, libro(m), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    else if (formato === "csv") bajar(`${nombre}_${hoy()}.csv`, aCsv(m), "text/csv");
    else bajarHtml(m, nombre);
    $("modalGeneral").close();
  });

  let grupoImportar = "INVENTARIO";
  $("importar").onclick = () => { grupoImportar = "INVENTARIO"; $("archivoCsv").click(); };
  $("importarExtra").onclick = () => { grupoImportar = grupoExtra; $("archivoCsv").click(); };
  $("plantillaExtra").onclick = () => {
    if (grupoExtra !== "BACKUP") return $("plantilla").click();
    bajar("plantilla_backup.csv", aCsv([CAMPOS_BACKUP.map(k => k === "disco" ? "Disco (GB)" : NOMBRE[k])]), "text/csv");
  };
  $("archivoCsv").onchange = async ev => { const f = ev.target.files[0]; ev.target.value = ""; if (f) importar(await leer(f), grupoImportar); };
  $("plantilla").onclick = () => bajar("plantilla_inventario.csv", aCsv([CAMPOS.map(c => c[0] === "disco" ? "Disco (GB)" : c[1])]), "text/csv");

  $("respaldar").onclick = () => {
    const db = state.db;
    db.respaldo = new Date().toLocaleString("es-CO");
    try { localStorage.setItem(CLAVE_RESPALDO, db.respaldo); } catch (e) {}
    // El respaldo solo incluye inventario, novedades, historial y áreas (nunca usuarios ni contraseñas)
    const { equipos, historial, novedades, areas } = db;
    bajar(`respaldo_inventario_${hoy()}.json`, JSON.stringify({ equipos, historial, novedades, areas, respaldo: db.respaldo }), "application/json");
    if (window.refrescarTodo) window.refrescarTodo();
  };

  $("restaurar").onclick = () => { if (esAdmin() && state.modoEdicion) $("archivoJson").click(); };
  $("archivoJson").onchange = async ev => {
    const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
    try {
      const n = JSON.parse(await f.text());
      if (!Array.isArray(n.equipos) || !Array.isArray(n.historial) || !n.equipos.every(e => e && e.serial && ESTADOS[e.estado])) throw 0;
      if (confirm(`Se reemplazarán en la base de datos los ${state.db.equipos.length} equipos actuales por los ${n.equipos.length} del respaldo (lo que no esté en el respaldo se elimina). ¿Continuar?`)) {
        const respaldoLocal = state.db.respaldo;
        state.db = { equipos: n.equipos, historial: n.historial, novedades: n.novedades, areas: n.areas, respaldo: respaldoLocal, cambios: false };
        migrar(); guardar();
        if (window.refrescarTodo) window.refrescarTodo();
      }
    } catch (e) { alert("Ese archivo no es un respaldo válido."); }
  };

  $("ejemplo").onclick = () => {
    if (!(esAdmin() && state.modoEdicion)) return;
    const db = state.db;
    if (db.equipos.length) return alert("Solo se pueden cargar datos de ejemplo con el inventario vacío.");
    const s = ["BOGOTÁ", "MEDELLÍN", "BARRANQUILLA"], a = ["MANTENIMIENTO", "OPERACIONES FLOTA PROPIA", "TALENTO HUMANO", "FINANZAS Y CONTRALORIA"], ca = ["DIRECTOR", "COORDINADOR", "ANALISTA", "AUXILIAR"];
    const marcas = ["Lenovo", "HP", "Dell"], mo = ["ThinkPad X13 Gen 5", "ProBook 440 G10", "OptiPlex 7010"];
    const estList = ["INSTALADO", "INSTALADO", "INSTALADO", "DISPONIBLE", "PENDIENTE", "GARANTIA", "INSTALADO PRESTAMO", "DE BAJA"];
    for (let i = 1; i <= 16; i++) {
      const est = estList[i % estList.length];
      const esDisp = est === "DISPONIBLE";
      const esBaja = est === "DE BAJA";
      db.equipos.push({
        sede: esDisp ? "BODEGA" : esBaja ? "" : s[i % 3],
        area: esDisp ? "BODEGA" : esBaja ? "" : a[i % 4],
        cargo: (esDisp || esBaja) ? "" : ca[i % 4],
        cedula: (esDisp || esBaja) ? "" : "102030" + String(100 + i),
        estado: est, grupo: "INVENTARIO", acta: CON_ACTA.includes(est) ? (i % 3 ? "SI" : "NO") : "",
        usuario: "USUARIO EJEMPLO " + i, tipo: i % 3 === 2 ? "Escritorio" : "Laptop", marca: marcas[i % 3], modelo: mo[i % 3], producto: "21LV000KLM",
        serial: "SGM0S3C" + String(i).padStart(2, "0"), activo: String(5930 + i),
        mac: `C4EFBB3AA6${String(10 + i).padStart(2, "0")}`,
        ram: i % 3 ? "16" : "8", disco: i % 4 === 0 ? "1" : "512", discoUnidad: i % 4 === 0 ? "TB" : "GB", so: "Windows 11 Pro",
        productocargador: i % 3 === 2 ? "" : "5A10W86255", sncargador: i % 3 === 2 ? "" : "8SSA10R16922" + i,
        accesorios: i % 2 ? [{ nombre: "Mouse", cant: 1 }, { nombre: "Maletín / Morral", cant: 1 }] : [],
        hardware: i % 5 === 0 ? ["Adición RAM: 8 GB", "Adición Disco: 1 TB"] : [],
        bodegaHist: esDisp ? [`Equipo pertenecía al área ${a[i % 4]} de la sede ${s[i % 3]} del usuario USUARIO EJEMPLO ${i} y pasó a BODEGA; se realizó backup en la fecha 01/12/2026 09:30 y formateo en la fecha 01/12/2026 11:15.`] : [],
        demo: true
      });
    }
    guardar();
    if (window.refrescarTodo) window.refrescarTodo();
    if (window.verVista) window.verVista("inventario");
  };

  $("vaciar").onclick = () => {
    if (!(esAdmin() && state.modoEdicion)) return;
    if (prompt("Esto borra TODO (equipos, novedades e historial) de la base de datos para todos los usuarios. Escribe BORRAR para confirmar.") === "BORRAR") {
      state.db = { equipos: [], historial: [], novedades: [], respaldo: state.db.respaldo, cambios: false, areas: [] };
      resetFiltroEstado(); resetFiltroEstadoNov(); limpiarSeleccionHist();
      guardar();
      if (window.refrescarTodo) window.refrescarTodo();
    }
  };
}
