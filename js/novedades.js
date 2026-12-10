import {
  CAMPOS_NOVEDAD, ESTADOS_NOVEDAD, ESTADOS_PENDIENTE_NOV, ESTADOS_TODOS_CAMPOS_NOV,
  CAMPOS_NO_OBLIGATORIOS_NOV, TIPOS_NOVEDAD, ESTADOS_USUARIO_NOV, ICONO_OJO, ICONO_COPIAR
} from "./config.js";
import {
  $, el, plano, hoy, formatoFechaCorta, escHtml, state, esAdmin, esTecnico,
  puedeEditarAlgo, genId, grupoDe, nombreGrupo, guardar, cambio,
  copiarHtmlYTexto, copiarFilaHorizontal
} from "./state.js";

let editandoNov = null, filtroEstadoNov = null, equipoEncontradoCrearNov = null;
let tempPartesNov = [], plantillaOrbeActiva = null;

export function resetFiltroEstadoNov() {
  filtroEstadoNov = null;
}

export function resumenPartesNov(n) {
  const partes = Array.isArray(n.partes) && n.partes.length
    ? n.partes
    : (n.nombreParte || n.numeroParte) ? [{ nombre: n.nombreParte || "", numero: n.numeroParte || "" }] : [];
  return {
    nombres: partes.map(p => p.nombre).filter(Boolean).join(" / "),
    numeros: partes.map(p => p.numero).filter(Boolean).join(" / "),
    lista: partes
  };
}

export function novedadesFiltradas() {
  const q = plano($("buscarNov").value).split(/\s+/).filter(Boolean);
  const tipo = $("fNovTipo").value;
  return state.db.novedades.filter(n => {
    const rp = resumenPartesNov(n);
    return (!filtroEstadoNov || n.estado === filtroEstadoNov)
      && (!tipo || n.novedad === tipo)
      && q.every(p => CAMPOS_NOVEDAD.some(([k]) => plano(n[k]).includes(p)) || plano(n.notaPendiente).includes(p) || plano(rp.nombres).includes(p) || plano(rp.numeros).includes(p));
  });
}

export function pintarNovedades() {
  const db = state.db;
  const sTipo = $("fNovTipo"), vTipo = sTipo.value;
  const tiposPresentes = [...new Set([...TIPOS_NOVEDAD, ...db.novedades.map(n => n.novedad).filter(Boolean)])];
  sTipo.replaceChildren(new Option("Novedad: todas", ""), ...tiposPresentes.map(x => new Option(x, x)));
  sTipo.value = tiposPresentes.includes(vTipo) ? vTipo : "";

  const tarjetas = [["Total", "#1f2933", null], ...Object.entries(ESTADOS_NOVEDAD).map(([k, [c]]) => [k, c, k])];
  $("cardsNov").replaceChildren(...tarjetas.map(([t, c, k]) => {
    const b = el("button", undefined, "card" + (filtroEstadoNov === k && k ? " activa" : ""));
    b.style.setProperty("--c", c);
    b.append(el("b", db.novedades.filter(n => !k || n.estado === k).length), el("span", t));
    b.onclick = () => { filtroEstadoNov = filtroEstadoNov === k ? null : k; pintarNovedades(); };
    return b;
  }));

  $("cabNov").replaceChildren(el("th", ""), ...CAMPOS_NOVEDAD.map(([, t]) => el("th", t)));
  const lista = novedadesFiltradas();
  $("cuerpoNov").replaceChildren(...lista.map(n => {
    const tr = el("tr");
    const notaHover = (n.notaPendiente || n.observacion || "").trim();
    const esPendiente = ESTADOS_PENDIENTE_NOV.includes(n.estado);
    if (esPendiente && notaHover) tr.title = `Nota (${n.estado}): ${notaHover}`;
    const rp = resumenPartesNov(n);

    const tdAcc = el("td"), wrap = el("div", undefined, "acciones-fila");
    const btnEdit = el("button", undefined, "btn-mini btn-ico ver-ico");
    btnEdit.type = "button"; btnEdit.innerHTML = ICONO_OJO;
    btnEdit.title = puedeEditarAlgo() ? "Ver / Gestionar novedad" : "Ver detalle de la novedad";
    btnEdit.onclick = () => abrirModalNovedad(n);

    const btnCopiar = el("button", undefined, "btn-mini btn-ico");
    btnCopiar.type = "button"; btnCopiar.innerHTML = ICONO_COPIAR; btnCopiar.title = "Copiar novedad (horizontal)";
    btnCopiar.onclick = () => copiarFilaHorizontal(CAMPOS_NOVEDAD.map(([k]) => {
      if (k === "nombreParte") return rp.nombres || "-";
      if (k === "numeroParte") return rp.numeros || "-";
      return n[k] || "-";
    }), btnCopiar);
    wrap.append(btnEdit, btnCopiar);
    tdAcc.append(wrap);
    tr.append(tdAcc);

    CAMPOS_NOVEDAD.forEach(([k]) => {
      const td = el("td");
      if (k === "estado") {
        const estActual = n.estado || "ABIERTO";
        const t = el("span", estActual, "tag"), [c, f] = ESTADOS_NOVEDAD[estActual] || ["#1f2933", "#e4e7eb"];
        t.style.setProperty("--c", c); t.style.setProperty("--f", f);
        if (esPendiente) {
          const txtNota = notaHover || "Sin anotación registrada";
          t.classList.add("tag-hover");
          t.dataset.nota = txtNota;
          t.title = txtNota;
        }
        td.append(t);
      } else if (k === "actaFirmada") {
        const val = n.actaFirmada || "-";
        if (val === "SI" || val === "NO") {
          const t = el("span", val, "tag"), [c, f] = val === "SI" ? ["#1e7b34", "#dcf5e0"] : ["#b42318", "#fee2e2"];
          t.style.setProperty("--c", c); t.style.setProperty("--f", f);
          td.append(t);
        } else {
          td.textContent = val;
        }
      } else if (k === "nombreParte") {
        td.textContent = rp.nombres || "-";
      } else if (k === "numeroParte") {
        td.textContent = rp.numeros || "-";
      } else if (k === "observacion") {
        const valObs = n.observacion || n.notaPendiente || "-";
        td.textContent = valObs;
        td.className = "celda-larga";
        if (valObs !== "-") td.title = valObs;
      } else if (k === "solucion") {
        td.textContent = n.solucion || "-";
        td.className = "celda-larga";
        if (n.solucion) td.title = n.solucion;
      } else {
        td.textContent = n[k] || "-";
      }
      tr.append(td);
    });
    return tr;
  }));

  $("vacioNov").hidden = lista.length > 0;
  $("vacioNov").textContent = db.novedades.length ? "Ninguna novedad coincide con los filtros aplicados." : "Aún no hay novedades o garantías registradas.";
  $("cuentaNov").textContent = `Mostrando ${lista.length} de ${db.novedades.length} novedades registradas.`;
}

function pintarPartesNov() {
  const editable = puedeEditarAlgo();
  $("titPartesNov").textContent = `Partes / Componentes afectados o cambiados (${tempPartesNov.length})`;
  $("formAddParteNov").hidden = !editable;
  $("listaPartesNov").replaceChildren(...tempPartesNov.map((p, idx) => {
    const chip = el("span", undefined, "chip");
    const txt = [p.nombre ? `Nombre: ${p.nombre}` : "", p.numero ? `N° Parte: ${p.numero}` : ""].filter(Boolean).join(" | ");
    chip.append(txt);
    if (editable) {
      const b = el("button", "×");
      b.type = "button"; b.title = "Quitar parte";
      b.onclick = () => {
        tempPartesNov.splice(idx, 1);
        pintarPartesNov();
        if (plantillaOrbeActiva) renderizarPlantillaOrbe(plantillaOrbeActiva);
      };
      chip.append(b);
    }
    return chip;
  }));
}

function obtenerDatosFormularioNov() {
  const f = new FormData($("formaNovedad"));
  const getVal = name => {
    const elInput = $("formaNovedad").querySelector(`[name="${name}"]`);
    return elInput ? elInput.value.trim() : String(f.get(name) || "").trim();
  };
  const placa = getVal("placa");
  const serial = getVal("serial");
  const eqInv = state.db.equipos.find(e => (serial && plano(e.serial) === plano(serial)) || (placa && plano(e.activo) === plano(placa)));
  return {
    placa: placa || (eqInv?.activo || "-"),
    serial: serial || (eqInv?.serial || "-"),
    ticketColtanques: getVal("ticketColtanques") || "Sin ticket",
    usuario: getVal("usuario") || (eqInv?.usuario || "Sin usuario"),
    area: getVal("area") || (eqInv?.area || "Sin área"),
    sede: eqInv?.sede || "Sin sede registrada",
    actaFirmada: getVal("actaFirmada") || (eqInv?.acta || "NO"),
    estadoUsuario: getVal("estadoUsuario") || "Activo",
    fechaReporte: getVal("fechaReporte") || hoy(),
    observacion: getVal("observacion") || "Pérdida total del equipo",
    partes: tempPartesNov.length ? [...tempPartesNov] : [{ nombre: "-", numero: "-" }]
  };
}

function renderizarPlantillaOrbe(tipo) {
  plantillaOrbeActiva = tipo;
  const d = obtenerDatosFormularioNov();
  $("previewPlantillaOrbe").hidden = false;

  if (tipo === "DANO") {
    $("camposExtraHurto").hidden = true;
    const bloquePartes = d.partes.map(p => `- Nombre de Parte: ${p.nombre || "-"}\n- Número de parte de servicio: ${p.numero || "-"}`).join("\n");
    $("txtPlantillaOrbe").value = `Buen día,
Se remite la información correspondiente al equipo que presenta un golpe en la carcasa, con el fin de realizar la validación y el trámite correspondiente.
Número de caso: ${d.ticketColtanques}
Nombre del usuario: ${d.usuario}
Área: ${d.area}
Sede: ${d.sede}
Número de parte y descripción del componente afectado:
${bloquePartes}
Acta de entrega debidamente firmada: ${d.actaFirmada}
Informe o diagnóstico de la novedad: Adjunto.
Estado del colaborador: ${d.estadoUsuario}

Agradecemos de antemano su comprensión y colaboración durante este proceso. Quedamos atentos a cualquier duda o inquietud.

Cordialmente;`;
  } else if (tipo === "HURTO") {
    $("camposExtraHurto").hidden = false;
    const hora = $("hurtoHora").value.trim() || "";
    const direccion = $("hurtoDireccion").value.trim() || "";
    const celular = $("hurtoCelular").value.trim() || "";
    const correo = $("hurtoCorreo").value.trim() || "";
    const doc = $("hurtoDoc").value.trim() || "Denuncia";
    const fechaFmt = formatoFechaCorta(d.fechaReporte);
    const obsHurto = d.observacion || "Pérdida total del equipo";

    $("txtPlantillaOrbe").value = `Buen día, estimada Carolina:
De acuerdo con lo solicitado, adjunto la denuncia realizada ante la fiscalía general de la Nación, correspondiente al intento de hurto del equipo con placa ${d.placa}, reportado por la usuaria.
De acuerdo con lo manifestado por la usuaria en la denuncia, como consecuencia del intento de hurto se presentó una pérdida total del equipo.
Así mismo, adjunto la tabla con los datos requeridos para realizar el trámite correspondiente a esta solicitud.
Serial\t${d.serial}
Proyecto\tColtanques
Seguro Davivienda
Novedad\tIntento de hurto
Parte\tPérdida total del equipo
Observación\t${obsHurto}
Fecha\t${fechaFmt}
Hora\t${hora}
Dirección\t${direccion}
Nombre\t${d.usuario}
Celular\t${celular}
Correo\t${correo}
Documento con relato\t${doc}

Agradezco enormemente su apoyo y gestión con esta solicitud. Quedo atento a cualquier duda, inquietud o información adicional que pueda requerirse.

Cordialmente;`;
  }
}

function poblarDatalistPlacasNov() {
  const dl = $("dlPlacasNov");
  dl.replaceChildren(...state.db.equipos.filter(e => e.activo).map(e => {
    const desc = `${e.marca || ""} ${e.modelo || ""} | Serial: ${e.serial} | ${e.usuario || "Sin usuario"} (${e.estado})`.trim();
    return new Option(`Placa: ${e.activo} — ${desc}`, e.activo);
  }));
}

function buscarPorPlacaParaCrear() {
  const q = plano($("inpPlacaCrearNov").value);
  const msg = $("msgBusqNov");
  const prev = $("previewEquipoNov");
  equipoEncontradoCrearNov = null;
  prev.hidden = true;

  if (!q) {
    msg.style.color = "#b42318";
    msg.textContent = "Ingresa la Placa del equipo para buscarlo en el inventario.";
    return;
  }

  const eq = state.db.equipos.find(e => plano(e.activo) === q) || state.db.equipos.find(e => plano(e.activo).includes(q));
  if (!eq) {
    msg.style.color = "#b42318";
    msg.textContent = `No se encontró ningún equipo con Placa "${$("inpPlacaCrearNov").value.trim()}" en el inventario.`;
    return;
  }

  equipoEncontradoCrearNov = eq;
  msg.style.color = "#1e7b34";
  msg.textContent = `Equipo encontrado en ${nombreGrupo(grupoDe(eq))}. Se creará en estado ABIERTO con los datos actuales del equipo:`;

  const datos = [
    ["Placa", eq.activo || "-"],
    ["Serial", eq.serial || "-"],
    ["Modelo", `${eq.marca || ""} ${eq.modelo || ""}`.trim() || "-"],
    ["Número de Parte", eq.producto || "-"],
    ["Usuario", eq.usuario || "Sin usuario"],
    ["Sede", eq.sede || "Sin sede"],
    ["Área", eq.area || "Sin área"],
    ["Acta Firmada", eq.acta || "NO"],
    ["Estado en Inventario", eq.estado || "-"]
  ];
  prev.replaceChildren(...datos.map(([k, v]) => {
    const d = el("div");
    d.append(el("span", k), document.createTextNode(v));
    return d;
  }));
  prev.hidden = false;
}

function actualizarReglasCamposNovedad() {
  const f = $("formaNovedad");
  const selEstado = f.querySelector('[name="estado"]');
  if (!selEstado) return;
  const est = selEstado.value;
  const esTodos = ESTADOS_TODOS_CAMPOS_NOV.includes(est);
  const esPend = ESTADOS_PENDIENTE_NOV.includes(est);
  const esSol = est === "SOLUCIONADO";
  const soloLectura = !puedeEditarAlgo();

  selEstado.disabled = soloLectura;

  $("boxPlantillasOrbe").hidden = est !== "ESCALADO ORBE";
  if (est !== "ESCALADO ORBE") {
    plantillaOrbeActiva = null;
    $("previewPlantillaOrbe").hidden = true;
  }

  $("cajaPartesNov").hidden = false;

  const lblNotaPend = f.querySelector('[data-campo="notaPendiente"]');
  const inpNotaPend = f.querySelector('[name="notaPendiente"]');
  if (lblNotaPend && inpNotaPend) {
    lblNotaPend.hidden = !esPend;
    inpNotaPend.required = esPend && !soloLectura;
    inpNotaPend.disabled = !esPend || soloLectura;
    lblNotaPend.firstChild.textContent = est === "PENDIENTE USUARIO"
      ? "Nota: ¿Por qué está pendiente de usuario? *"
      : "Nota: ¿Por qué está pendiente de Coltanques? *";
  }

  CAMPOS_NOVEDAD.forEach(([k, titulo]) => {
    if (k === "estado" || k === "numeroParte" || k === "nombreParte") return;
    const lbl = f.querySelector(`[data-campo="${k}"]`);
    const inp = f.querySelector(`[name="${k}"]`);
    if (!lbl || !inp) return;

    let visible = true;
    let obligatorio = false;

    if (est === "ABIERTO") {
      visible = ["placa", "serial", "modelo", "usuario", "area", "actaFirmada", "estadoUsuario", "fechaReporte", "novedad", "observacion"].includes(k);
      obligatorio = ["placa", "serial"].includes(k);
    } else if (esTodos) {
      visible = true;
      obligatorio = !CAMPOS_NO_OBLIGATORIOS_NOV.has(k);
    } else if (esPend) {
      visible = k !== "solucion";
      obligatorio = ["placa", "serial"].includes(k);
    } else if (esSol) {
      visible = true;
      obligatorio = ["placa", "serial", "solucion"].includes(k);
    }

    lbl.hidden = !visible;
    inp.required = visible && obligatorio && !soloLectura;
    inp.disabled = soloLectura || (esTecnico() && ["placa", "serial", "modelo"].includes(k));

    const baseTitulo = k === "solucion" ? "Solución / Anotaciones de lo que se hizo" : titulo;
    lbl.firstChild.textContent = baseTitulo + (obligatorio ? " *" : "");
  });
}

export function abrirModalNovedad(n) {
  if (!n && !puedeEditarAlgo()) return;
  editandoNov = n || null;
  equipoEncontradoCrearNov = null;
  plantillaOrbeActiva = null;
  $("previewPlantillaOrbe").hidden = true;

  if (!n) {
    $("tituloModalNov").textContent = "Registrar nueva novedad (Estado: ABIERTO)";
    $("bloqueCreacionNov").hidden = false;
    $("camposNovedad").hidden = true;
    $("camposNovedad").replaceChildren();
    $("cajaPartesNov").hidden = true;
    $("boxPlantillasOrbe").hidden = true;
    $("btnEliminarNov").hidden = true;
    $("btnGuardarNov").hidden = false;
    $("btnGuardarNov").textContent = "Crear en estado ABIERTO";
    $("inpPlacaCrearNov").value = "";
    $("msgBusqNov").style.color = "#616e7c";
    $("msgBusqNov").textContent = "El caso se creará inicialmente en estado ABIERTO. Luego podrás editarlo para cambiar su estado.";
    $("previewEquipoNov").hidden = true;
    poblarDatalistPlacasNov();
    $("modalNovedad").showModal();
    $("inpPlacaCrearNov").focus();
    return;
  }

  $("tituloModalNov").textContent = `${puedeEditarAlgo() ? "Gestionar" : "Detalle de"} novedad — Placa ${n.placa || "N/A"} (${n.serial})`;
  $("bloqueCreacionNov").hidden = true;
  $("camposNovedad").hidden = false;
  $("btnEliminarNov").hidden = !(esAdmin() && state.modoEdicion);
  $("btnGuardarNov").hidden = !puedeEditarAlgo();
  $("btnGuardarNov").textContent = "Guardar cambios";

  tempPartesNov = resumenPartesNov(n).lista.map(p => ({ ...p }));
  $("inpNombreParteNov").value = "";
  $("inpNumeroParteNov").value = "";
  pintarPartesNov();

  const nodos = [];

  const lEst = el("label", "Estado del caso *");
  lEst.dataset.campo = "estado";
  const sEst = el("select");
  sEst.name = "estado";
  sEst.append(...Object.keys(ESTADOS_NOVEDAD).map(x => new Option(x, x)));
  sEst.value = ESTADOS_NOVEDAD[n.estado] ? n.estado : "ABIERTO";
  sEst.onchange = actualizarReglasCamposNovedad;
  lEst.append(sEst);
  nodos.push(lEst);

  const lNota = el("label", "Nota: ¿Por qué está pendiente? *");
  lNota.dataset.campo = "notaPendiente";
  lNota.className = "ancho";
  const tNota = el("textarea");
  tNota.name = "notaPendiente";
  tNota.rows = 2;
  tNota.placeholder = "Escribe el motivo por el cual el caso queda pendiente...";
  tNota.value = n.notaPendiente || "";
  lNota.append(tNota);
  nodos.push(lNota);

  CAMPOS_NOVEDAD.forEach(([k, titulo]) => {
    if (k === "estado" || k === "numeroParte" || k === "nombreParte") return;
    const l = el("label", titulo);
    l.dataset.campo = k;
    let i;
    if (k === "novedad") {
      i = el("select");
      i.append(...TIPOS_NOVEDAD.map(x => new Option(x, x)));
      if (n.novedad && !TIPOS_NOVEDAD.includes(n.novedad)) i.append(new Option(n.novedad, n.novedad));
    } else if (k === "estadoUsuario") {
      i = el("select");
      i.append(...ESTADOS_USUARIO_NOV.map(x => new Option(x, x)));
      if (n.estadoUsuario && !ESTADOS_USUARIO_NOV.includes(n.estadoUsuario)) i.append(new Option(n.estadoUsuario, n.estadoUsuario));
    } else if (k === "actaFirmada") {
      i = el("select");
      i.append(new Option("SI", "SI"), new Option("NO", "NO"), new Option("N/A", "N/A"));
    } else if (k === "fechaReporte") {
      i = el("input");
      i.type = "date";
    } else if (k === "observacion" || k === "solucion") {
      i = el("textarea");
      i.rows = 2;
      l.className = "ancho";
    } else {
      i = el("input");
    }
    i.name = k;
    i.value = n[k] || "";
    l.append(i);
    nodos.push(l);
  });

  $("camposNovedad").replaceChildren(...nodos);
  actualizarReglasCamposNovedad();
  $("modalNovedad").showModal();
}

export function initNovedades() {
  ["buscarNov", "fNovTipo"].forEach(i => $(i).addEventListener("input", pintarNovedades));
  $("btnNuevaNovedad").onclick = () => abrirModalNovedad();
  $("btnCancelarNov").onclick = () => $("modalNovedad").close();
  $("btnBuscarPlacaNov").onclick = buscarPorPlacaParaCrear;
  $("inpPlacaCrearNov").oninput = () => {
    const q = plano($("inpPlacaCrearNov").value);
    if (q && state.db.equipos.some(e => plano(e.activo) === q)) buscarPorPlacaParaCrear();
  };
  $("inpPlacaCrearNov").onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); buscarPorPlacaParaCrear(); } };

  $("btnAddParteNov").onclick = () => {
    if (!puedeEditarAlgo()) return;
    const nombre = $("inpNombreParteNov").value.trim();
    const numero = $("inpNumeroParteNov").value.trim();
    if (!nombre && !numero) return alert("Ingresa al menos el Nombre de Parte o el Número de Parte.");
    tempPartesNov.push({ nombre, numero });
    $("inpNombreParteNov").value = "";
    $("inpNumeroParteNov").value = "";
    pintarPartesNov();
    if (plantillaOrbeActiva) renderizarPlantillaOrbe(plantillaOrbeActiva);
  };

  $("btnPlantillaDano").onclick = () => renderizarPlantillaOrbe("DANO");
  $("btnPlantillaHurto").onclick = () => renderizarPlantillaOrbe("HURTO");
  $("btnCerrarPlantillaOrbe").onclick = () => { plantillaOrbeActiva = null; $("previewPlantillaOrbe").hidden = true; };
  ["hurtoHora", "hurtoDireccion", "hurtoCelular", "hurtoCorreo", "hurtoDoc"].forEach(id => {
    $(id).addEventListener("input", () => { if (plantillaOrbeActiva === "HURTO") renderizarPlantillaOrbe("HURTO"); });
  });

  $("btnCopiarPlantillaOrbe").onclick = () => {
    const texto = $("txtPlantillaOrbe").value;
    if (plantillaOrbeActiva === "HURTO") {
      const d = obtenerDatosFormularioNov();
      const hora = $("hurtoHora").value.trim() || "";
      const direccion = $("hurtoDireccion").value.trim() || "";
      const celular = $("hurtoCelular").value.trim() || "";
      const correo = $("hurtoCorreo").value.trim() || "";
      const doc = $("hurtoDoc").value.trim() || "Denuncia";
      const fechaFmt = formatoFechaCorta(d.fechaReporte);
      const obsHurto = d.observacion || "Pérdida total del equipo";

      const filasTabla = [
        ["Serial", d.serial], ["Proyecto", "Coltanques"], ["Seguro Davivienda", ""],
        ["Novedad", "Intento de hurto"], ["Parte", "Pérdida total del equipo"],
        ["Observación", obsHurto], ["Fecha", fechaFmt], ["Hora", hora],
        ["Dirección", direccion], ["Nombre", d.usuario], ["Celular", celular],
        ["Correo", correo], ["Documento con relato", doc]
      ];
      const tablaHtml = `<table style="border-collapse:collapse;margin:10px 0;font-family:Segoe UI,sans-serif;font-size:13px">`
        + filasTabla.map(([k, v]) => `<tr><td style="border:1px solid #cbd2d9;padding:5px 10px;font-weight:600;background:#f8fafc">${escHtml(k)}</td><td style="border:1px solid #cbd2d9;padding:5px 10px">${escHtml(v)}</td></tr>`).join("")
        + `</table>`;

      const html = `<div style="font-family:Segoe UI,sans-serif;font-size:13px;line-height:1.5">
        <p>Buen d&iacute;a, estimada Carolina:</p>
        <p>De acuerdo con lo solicitado, adjunto la denuncia realizada ante la fiscal&iacute;a general de la Naci&oacute;n, correspondiente al intento de hurto del equipo con placa <b>${escHtml(d.placa)}</b>, reportado por la usuaria.<br>
        De acuerdo con lo manifestado por la usuaria en la denuncia, como consecuencia del intento de hurto se present&oacute; una p&eacute;rdida total del equipo.<br>
        As&iacute; mismo, adjunto la tabla con los datos requeridos para realizar el tr&aacute;mite correspondiente a esta solicitud.</p>
        ${tablaHtml}
        <p>Agradezco enormemente su apoyo y gesti&oacute;n con esta solicitud. Quedo atento a cualquier duda, inquietud o informaci&oacute;n adicional que pueda requerirse.</p>
        <p>Cordialmente;</p>
      </div>`;
      copiarHtmlYTexto(html, texto, $("btnCopiarPlantillaOrbe"));
    } else {
      const html = `<div style="font-family:Segoe UI,sans-serif;font-size:13px;line-height:1.5;white-space:pre-line">${escHtml(texto)}</div>`;
      copiarHtmlYTexto(html, texto, $("btnCopiarPlantillaOrbe"));
    }
  };

  $("formaNovedad").onsubmit = ev => {
    ev.preventDefault();
    if (!puedeEditarAlgo()) return;
    const db = state.db;

    if (!editandoNov) {
      if (!equipoEncontradoCrearNov) {
        buscarPorPlacaParaCrear();
        if (!equipoEncontradoCrearNov) return alert("Debes ingresar una Placa válida del inventario para crear la novedad.");
      }
      const eq = equipoEncontradoCrearNov;
      const partesIni = eq.producto ? [{ nombre: "", numero: eq.producto }] : [];
      const nuevoReg = {
        id: genId(),
        placa: eq.activo || "",
        serial: eq.serial || "",
        modelo: `${eq.marca || ""} ${eq.modelo || ""}`.trim(),
        ticketColtanques: "",
        estadoUsuario: eq.usuario ? "Activo" : "Sin asignar",
        novedad: "Garantía de fábrica",
        observacion: "",
        notaPendiente: "",
        partes: partesIni,
        numeroParte: eq.producto || "",
        nombreParte: "",
        casoLenovo: "",
        fechaReporte: hoy(),
        usuario: eq.usuario || "",
        area: eq.area || "",
        actaFirmada: eq.acta || "NO",
        estado: "ABIERTO",
        solucion: ""
      };
      db.novedades.unshift(nuevoReg);
      cambio(nuevoReg.serial, `Novedad creada en estado ABIERTO (Placa: ${nuevoReg.placa})`);
      db.cambios = true;
      guardar();
      $("modalNovedad").close();
      if (window.refrescarTodo) window.refrescarTodo();
      return;
    }

    const f = new FormData($("formaNovedad"));
    const est = String(f.get("estado") || "ABIERTO").trim();
    const notaPend = String(f.get("notaPendiente") || "").trim();
    const sol = String(f.get("solucion") || "").trim();

    if (ESTADOS_PENDIENTE_NOV.includes(est) && !notaPend) {
      return alert(`Debes escribir la nota explicando por qué el caso está en estado ${est}.`);
    }
    if (est === "SOLUCIONADO" && !sol) {
      return alert("Debes registrar en Solución las anotaciones de lo que se hizo.");
    }

    const actualizado = { ...editandoNov };
    CAMPOS_NOVEDAD.forEach(([k]) => {
      if (k === "numeroParte" || k === "nombreParte") return;
      if (esTecnico() && ["placa", "serial", "modelo"].includes(k)) return;
      actualizado[k] = String(f.get(k) || "").trim();
    });

    actualizado.partes = tempPartesNov.map(p => ({ ...p }));
    const rp = resumenPartesNov(actualizado);
    actualizado.nombreParte = rp.nombres;
    actualizado.numeroParte = rp.numeros;

    actualizado.estado = est;
    actualizado.notaPendiente = ESTADOS_PENDIENTE_NOV.includes(est) ? notaPend : (editandoNov.notaPendiente || "");
    if (ESTADOS_PENDIENTE_NOV.includes(est) && !actualizado.observacion) {
      actualizado.observacion = notaPend;
    }

    Object.assign(editandoNov, actualizado);
    cambio(editandoNov.serial, `Novedad actualizada a estado ${editandoNov.estado}${editandoNov.ticketColtanques ? ` (Ticket: ${editandoNov.ticketColtanques})` : ""}`);
    db.cambios = true;
    guardar();
    $("modalNovedad").close();
    if (window.refrescarTodo) window.refrescarTodo();
  };

  $("btnEliminarNov").onclick = () => {
    if (!editandoNov || !(esAdmin() && state.modoEdicion)) return;
    if (!confirm("¿Eliminar este registro de novedad / garantía?")) return;
    state.db.novedades = state.db.novedades.filter(x => x !== editandoNov);
    cambio(editandoNov.serial, `Novedad eliminada (${editandoNov.novedad})`);
    state.db.cambios = true;
    guardar();
    $("modalNovedad").close();
    if (window.refrescarTodo) window.refrescarTodo();
  };
}
