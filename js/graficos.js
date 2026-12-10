import { CAMPOS, CON_ACTA, ESTADOS } from "./config.js";
import {
  $, el, escHtml, inventario, textoRamCompleto, textoDiscoCompleto,
  textoAccesorios, textoHardware, copiarHtmlYTexto
} from "./state.js";

let vistaGraficoActual = null;

function obtenerCategoriasAdiciones(e) {
  if (!Array.isArray(e.hardware) || !e.hardware.length) return ["Sin adiciones"];
  const cats = new Set();
  e.hardware.forEach(h => {
    if (h.startsWith("Adición RAM:")) cats.add("Adición de Memoria RAM");
    else if (h.startsWith("Adición Disco:")) cats.add("Adición de Disco");
    else cats.add("Otro hardware");
  });
  return [...cats];
}

const COLS_DETALLE = [
  ...CAMPOS.filter(([k]) => k !== "ram" && k !== "disco").map(([k, t]) => ({ key: k, label: t })),
  { key: "_ram", label: "RAM (Principal / Adic.)" },
  { key: "_disco", label: "Disco (Principal / Adic.)" },
  { key: "_acc", label: "Accesorios" },
  { key: "_hw", label: "Detalle de Adiciones" }
];

const COLS_GRAFICO = {
  "Por estado": ["activo", "serial", "usuario", "estado"],
  "Actas": ["activo", "serial", "usuario", "acta"],
  "Adiciones de Hardware": ["activo", "serial", "marca", "modelo", "_ram", "_disco", "_hw"],
  "Por Tipo de equipo": ["activo", "serial", "usuario", "tipo"],
  "Por Ubicación o Sede": ["activo", "serial", "usuario", "sede"],
  "Por Area": ["activo", "serial", "usuario", "area"],
  "Por Marca": ["activo", "serial", "usuario", "marca"],
  "Por Modelo del equipo": ["activo", "serial", "usuario", "modelo"]
};
const COLS_POR_DEFECTO = ["activo", "serial", "usuario", "estado"];

function extraerValorDetalle(eq, key) {
  if (key === "_ram") return textoRamCompleto(eq);
  if (key === "_disco") return textoDiscoCompleto(eq);
  if (key === "_acc") return textoAccesorios(eq);
  if (key === "_hw") return textoHardware(eq);
  if (key === "acta") return CON_ACTA.includes(eq.estado) ? (eq.acta || "SIN DATO") : "-";
  return eq[key] || "-";
}

function columnasVisibles() {
  const v = vistaGraficoActual;
  return v.visibles.map(k => COLS_DETALLE.find(c => c.key === k)).filter(Boolean);
}

function pintarTablaDetalle() {
  const v = vistaGraficoActual, cols = columnasVisibles();
  $("cabDetalleGraf").replaceChildren(...cols.map(c => el("th", c.label)));

  $("cuerpoDetalleGraf").replaceChildren(...v.equipos.map(eq => {
    const tr = el("tr");
    cols.forEach(c => {
      const td = el("td");
      if (c.key === "estado") {
        const t = el("span", eq.estado, "tag"), [col, f] = ESTADOS[eq.estado] || ["#1f2933", "#e4e7eb"];
        t.style.setProperty("--c", col); t.style.setProperty("--f", f);
        td.append(t);
      } else if (c.key === "acta" && CON_ACTA.includes(eq.estado)) {
        const val = extraerValorDetalle(eq, "acta"), t = el("span", val, "tag"), [col, f] = val === "SI" ? ["#1e7b34", "#dcf5e0"] : val === "NO" ? ["#b42318", "#fee2e2"] : ["#93670a", "#fef3c7"];
        t.style.setProperty("--c", col); t.style.setProperty("--f", f);
        td.append(t);
      } else {
        const val = extraerValorDetalle(eq, c.key);
        td.textContent = val;
        if ((c.key === "_ram" || c.key === "_disco" || c.key === "_hw") && val !== "-" && val !== "Ninguna") td.className = "hw-extra";
      }
      tr.append(td);
    });
    return tr;
  }));
}

function pintarFiltrosDetalle() {
  const v = vistaGraficoActual;
  $("listaFiltrosGraf").replaceChildren(...COLS_DETALLE.map(c => {
    const l = el("label"), i = el("input");
    i.type = "checkbox"; i.checked = v.visibles.includes(c.key);
    i.onchange = () => {
      if (i.checked) { if (!v.visibles.includes(c.key)) v.visibles.push(c.key); }
      else {
        if (v.visibles.length === 1) { i.checked = true; return alert("Debe quedar al menos una columna."); }
        v.visibles = v.visibles.filter(k => k !== c.key);
      }
      pintarTablaDetalle();
    };
    l.append(i, c.label);
    return l;
  }));
}

function restablecerDetalle() {
  if (!vistaGraficoActual) return;
  vistaGraficoActual.visibles = [...vistaGraficoActual.porDefecto];
  $("panelFiltrosGraf").hidden = true;
  pintarFiltrosDetalle(); pintarTablaDetalle();
}

function abrirDetalleGrafico(tipoGrafico, etiquetaGrupo, equiposGrupo) {
  $("tituloDetalleGraf").textContent = `${tipoGrafico}: ${etiquetaGrupo}`;
  $("subDetalleGraf").textContent = `${equiposGrupo.length} ${equiposGrupo.length === 1 ? "equipo encontrado" : "equipos encontrados"}`;
  const porDefecto = COLS_GRAFICO[tipoGrafico] || COLS_POR_DEFECTO;
  vistaGraficoActual = { equipos: equiposGrupo, porDefecto, visibles: [...porDefecto] };
  $("panelFiltrosGraf").hidden = true;
  pintarFiltrosDetalle();
  pintarTablaDetalle();
  $("modalDetalleGrafico").showModal();
}

export function pintarGraficos() {
  const g = [
    ["Por estado", e => [e.estado || "Sin dato"]],
    ["Actas", e => CON_ACTA.includes(e.estado) ? [e.acta === "SI" ? "Firmadas" : e.acta === "NO" ? "Faltan por firmar" : "Sin registrar"] : []],
    ["Adiciones de Hardware", e => obtenerCategoriasAdiciones(e)],
    ["Por Tipo de equipo", e => [e.tipo || "Sin dato"]],
    ["Por Ubicación o Sede", e => [e.sede || "Sin dato"]],
    ["Por Area", e => [e.area || "Sin dato"]],
    ["Por Marca", e => [e.marca || "Sin dato"]],
    ["Por Modelo del equipo", e => [e.modelo || "Sin dato"]]
  ];

  $("zonaGraficos").replaceChildren(...g.map(([titulo, obtenerKeys]) => {
    const grupos = new Map();
    inventario().forEach(e => {
      obtenerKeys(e).forEach(k => {
        if (!grupos.has(k)) grupos.set(k, []);
        grupos.get(k).push(e);
      });
    });

    const vacios = ["Sin dato", "Sin adiciones"];
    let datos = [...grupos.entries()].filter(x => !vacios.includes(x[0])).sort((a, b) => b[1].length - a[1].length);
    const sinDato = [...grupos.entries()].find(x => vacios.includes(x[0]));
    if (datos.length > 8 && titulo !== "Por Area" && titulo !== "Por estado") {
      const otrosEq = datos.slice(7).flatMap(x => x[1]);
      datos = [...datos.slice(0, 7), ["Otros", otrosEq]];
    }

    const max = Math.max(1, ...datos.map(x => x[1].length));
    const c = el("div", undefined, "grafico");
    const todos = [...new Set([...datos, ...(sinDato && sinDato[0] !== "Sin adiciones" ? [sinDato] : [])].flatMap(x => x[1]))];
    const h = el("h3", undefined, "ver"), boton = el("small", `Ver todo (${todos.length})`);
    h.append(el("span", titulo), boton); h.tabIndex = 0;
    h.onclick = () => abrirDetalleGrafico(titulo, "Todos", todos);
    h.onkeydown = ev => { if (ev.key === "Enter") h.click(); };
    c.append(h);
    if (!datos.length) c.append(el("div", titulo === "Adiciones de Hardware" ? "Ningún equipo tiene adiciones registradas." : titulo === "Actas" ? "No hay equipos instalados." : "Aún no hay información en este campo.", "sin-info"));

    datos.forEach(([k, eqs]) => {
      const fila = el("div", undefined, "fila");
      fila.title = `Clic para ver los ${eqs.length} equipos de "${k}"`;
      fila.onclick = () => abrirDetalleGrafico(titulo, k, eqs);
      const nom = el("span", k), p = el("div", undefined, "pista"), i = el("i");
      i.style.width = (eqs.length / max * 100) + "%";
      if (titulo === "Adiciones de Hardware" && k !== "Sin adiciones") i.style.background = "#1e7b34";
      if (titulo === "Actas") i.style.background = k === "Firmadas" ? "#1e7b34" : k === "Sin registrar" ? "#d97706" : "#d52b1e";
      p.append(i);
      fila.append(nom, p, el("b", eqs.length));
      c.append(fila);
    });
    if (sinDato) {
      const [k, eqs] = sinDato, n = eqs.length;
      const nota = el("button", `${n} ${n === 1 ? "equipo" : "equipos"} ${k.toLowerCase()} · ver`, "nota-sin");
      nota.type = "button"; nota.onclick = () => abrirDetalleGrafico(titulo, k, eqs);
      c.append(nota);
    }
    return c;
  }));
}

export function initGraficos() {
  $("btnFiltrosGraf").onclick = () => { $("panelFiltrosGraf").hidden = !$("panelFiltrosGraf").hidden; };
  $("restablecerFiltrosGraf").onclick = restablecerDetalle;
  $("cerrarDetalleGraf").onclick = () => $("modalDetalleGrafico").close();
  $("modalDetalleGrafico").addEventListener("close", restablecerDetalle);
  $("btnCopiarTablaGraf").onclick = () => {
    if (!vistaGraficoActual) return;
    const cols = columnasVisibles(), equipos = vistaGraficoActual.equipos;
    const thead = "<tr>" + cols.map(c => `<th style="border:1px solid #cbd2d9;padding:6px 10px;background:#f3f4f6;text-align:left;font-family:Segoe UI,sans-serif;font-size:12px">${escHtml(c.label)}</th>`).join("") + "</tr>";
    const tbody = equipos.map(eq => "<tr>" + cols.map(c => `<td style="border:1px solid #cbd2d9;padding:6px 10px;font-family:Segoe UI,sans-serif;font-size:12px">${escHtml(extraerValorDetalle(eq, c.key))}</td>`).join("") + "</tr>").join("");
    const html = `<table style="border-collapse:collapse">${thead}${tbody}</table>`;
    const textoPlano = [
      cols.map(c => c.label).join("\t"),
      ...equipos.map(eq => cols.map(c => extraerValorDetalle(eq, c.key)).join("\t"))
    ].join("\n");
    copiarHtmlYTexto(html, textoPlano, $("btnCopiarTablaGraf"));
  };
}
