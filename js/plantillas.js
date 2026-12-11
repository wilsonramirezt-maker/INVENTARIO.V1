import { sb, ICONO_LAPIZ, ICONO_CANECA } from "./config.js";
import { $, el, plano, escHtml, state, esAdmin, genId, cambio, guardar, copiarHtmlYTexto } from "./state.js";

// Plantillas que vienen incluidas en la app (solo lectura). Las mismas siguen
// disponibles, ya con los datos llenos, dentro de Novedades > Escalado ORBE.
const PLANTILLAS_BASE = [
  {
    id: "base-hurto",
    nombre: "HURTO (Escalado ORBE)",
    contenido: `Buen día, estimada Carolina:
De acuerdo con lo solicitado, adjunto la denuncia realizada ante la fiscalía general de la Nación, correspondiente al intento de hurto del equipo con placa [Placa], reportado por la usuaria.
De acuerdo con lo manifestado por la usuaria en la denuncia, como consecuencia del intento de hurto se presentó una pérdida total del equipo.
Así mismo, adjunto la tabla con los datos requeridos para realizar el trámite correspondiente a esta solicitud.

Serial\t[Serial]
Proyecto\tColtanques
Seguro Davivienda\t
Novedad\tIntento de hurto
Parte\tPérdida total del equipo
Observación\t[Observación]
Fecha\t[DD/MM/AAAA]
Hora\t[Hora]
Dirección\t[Dirección / Lugar]
Nombre\t[Nombre del usuario]
Celular\t[Celular]
Correo\t[Correo]
Documento con relato\tDenuncia

Agradezco enormemente su apoyo y gestión con esta solicitud. Quedo atento a cualquier duda, inquietud o información adicional que pueda requerirse.

Cordialmente;`
  },
  {
    id: "base-dano",
    nombre: "DAÑO INDUCIDO (Escalado ORBE)",
    contenido: `Buen día,
Se remite la información correspondiente al equipo que presenta un golpe en la carcasa, con el fin de realizar la validación y el trámite correspondiente.
Número de caso: [Número de caso]
Nombre del usuario: [Nombre del usuario]
Área: [Área]
Sede: [Sede]
Número de parte y descripción del componente afectado:
- Nombre de Parte: [Nombre de la parte]
- Número de parte de servicio: [Número de parte]
Acta de entrega debidamente firmada: [SI / NO]
Informe o diagnóstico de la novedad: Adjunto.
Estado del colaborador: [Estado del colaborador]

Agradecemos de antemano su comprensión y colaboración durante este proceso. Quedamos atentos a cualquier duda o inquietud.

Cordialmente;`
  }
];

let editandoPlantilla = null;   // null = creando una nueva

// Convierte el texto en HTML para pegarlo en un correo: las líneas con tabulaciones se vuelven tabla.
export function textoAHtml(texto) {
  let html = "", parrafo = [], tabla = [];
  const cerrarP = () => {
    if (parrafo.length) html += `<p style="margin:0 0 10px">${parrafo.map(escHtml).join("<br>")}</p>`;
    parrafo = [];
  };
  const cerrarT = () => {
    if (tabla.length) {
      html += `<table style="border-collapse:collapse;margin:10px 0">` + tabla.map(f => "<tr>" + f.map((c, i) =>
        `<td style="border:1px solid #cbd2d9;padding:5px 10px${i === 0 && f.length === 2 ? ";font-weight:600;background:#f8fafc" : ""}">${escHtml(c)}</td>`
      ).join("") + "</tr>").join("") + `</table>`;
    }
    tabla = [];
  };
  for (const linea of String(texto).replace(/\r\n?/g, "\n").split("\n")) {
    if (linea.includes("\t")) { cerrarP(); tabla.push(linea.split("\t")); }
    else if (!linea.trim()) { cerrarP(); cerrarT(); }
    else { cerrarT(); parrafo.push(linea); }
  }
  cerrarP(); cerrarT();
  return `<div style="font-family:Segoe UI,sans-serif;font-size:13px;line-height:1.5">${html}</div>`;
}

function mensajeForm(texto) {
  const m = $("plantillaMsg");
  m.hidden = !texto; m.textContent = texto || "";
}

function abrirFormulario(p) {
  if (!esAdmin() || !state.modoEdicion) return;
  editandoPlantilla = p || null;
  mensajeForm("");
  $("tituloPlantilla").textContent = p ? "Editar plantilla" : "Nueva plantilla";
  $("plantillaNombre").value = p ? p.nombre : "";
  $("plantillaContenido").value = p ? p.contenido : "";
  $("modalPlantilla").showModal();
}

function tarjeta(p, esBase, puedeEditar) {
  const caja = el("div", undefined, "grafico plantilla-card");
  const cab = el("div", undefined, "plantilla-card-cab");
  const titulo = el("h3", p.nombre);
  if (esBase) titulo.append(el("span", "Predeterminada", "tag-base"));
  const acciones = el("div", undefined, "acciones-fila");

  const btnCopiar = el("button", "Copiar plantilla", "btn-mini");
  btnCopiar.type = "button";
  btnCopiar.onclick = () => copiarHtmlYTexto(textoAHtml(p.contenido), p.contenido, btnCopiar);
  acciones.append(btnCopiar);

  if (puedeEditar && !esBase) {
    const btnEdit = el("button", undefined, "btn-mini btn-ico ver-ico");
    btnEdit.type = "button"; btnEdit.innerHTML = ICONO_LAPIZ; btnEdit.title = "Editar plantilla";
    btnEdit.onclick = () => abrirFormulario(p);
    const btnDel = el("button", undefined, "btn-mini btn-ico del-ico");
    btnDel.type = "button"; btnDel.innerHTML = ICONO_CANECA; btnDel.title = "Eliminar plantilla";
    btnDel.onclick = () => eliminar(p);
    acciones.append(btnEdit, btnDel);
  }
  cab.append(titulo, acciones);
  caja.append(cab, el("pre", p.contenido, "plantilla-cuerpo"));
  return caja;
}

export function pintarPlantillas() {
  const puedeEditar = esAdmin() && state.modoEdicion;
  $("btnNuevaPlantilla").hidden = !puedeEditar;
  $("notaPlantillas").textContent = esAdmin()
    ? (state.modoEdicion
        ? "Puedes crear, editar y eliminar plantillas. Las predeterminadas no se pueden modificar."
        : "Activa el Modo Edición para crear o modificar plantillas.")
    : "Copia la plantilla y completa los datos entre corchetes antes de enviarla.";
  if (state.errorPlantillas) {
    $("notaPlantillas").textContent = "No se pudieron cargar las plantillas creadas por el administrador (¿falta ejecutar sql/05_plantillas.sql?): " + state.errorPlantillas;
  }

  const q = plano($("buscarPlantilla").value).split(/\s+/).filter(Boolean);
  const coincide = p => q.every(t => plano(`${p.nombre} ${p.contenido}`).includes(t));
  const tarjetas = [
    ...state.plantillas.filter(coincide).map(p => tarjeta(p, false, puedeEditar)),
    ...PLANTILLAS_BASE.filter(coincide).map(p => tarjeta(p, true, puedeEditar))
  ];
  $("listaPlantillas").replaceChildren(...tarjetas);
  $("vacioPlantillas").hidden = tarjetas.length > 0;
}

async function eliminar(p) {
  if (!esAdmin() || !state.modoEdicion) return;
  if (!confirm(`¿Eliminar la plantilla "${p.nombre}"?`)) return;
  const { data, error } = await sb.from("plantillas").delete().eq("id", p.id).select("id");
  if (error || !data || !data.length) return alert(`No se pudo eliminar: ${error ? error.message : "sin permiso"}`);
  state.plantillas = state.plantillas.filter(x => x.id !== p.id);
  cambio("PLANTILLAS", `Eliminó la plantilla "${p.nombre}"`);
  guardar();
  pintarPlantillas();
}

export function initPlantillas() {
  $("buscarPlantilla").addEventListener("input", pintarPlantillas);
  $("btnNuevaPlantilla").onclick = () => abrirFormulario(null);
  $("cancelarPlantilla").onclick = () => { editandoPlantilla = null; $("modalPlantilla").close(); };

  $("formPlantilla").onsubmit = async ev => {
    ev.preventDefault();
    if (!esAdmin() || !state.modoEdicion) return;
    const nombre = $("plantillaNombre").value.trim();
    const contenido = $("plantillaContenido").value.replace(/\s+$/, "");
    if (!nombre || !contenido.trim()) return mensajeForm("Escribe el nombre y el contenido.");
    const boton = $("btnGuardarPlantilla");
    boton.disabled = true; mensajeForm("");
    try {
      if (editandoPlantilla) {
        const { data, error } = await sb.from("plantillas")
          .update({ nombre, contenido, actualizado: new Date().toISOString() })
          .eq("id", editandoPlantilla.id).select("id");
        if (error || !data || !data.length) throw new Error(error ? error.message : "sin permiso");
        Object.assign(editandoPlantilla, { nombre, contenido });
        cambio("PLANTILLAS", `Editó la plantilla "${nombre}"`);
      } else {
        const nueva = { id: genId(), nombre, contenido };
        const { error } = await sb.from("plantillas").insert(nueva);
        if (error) throw new Error(error.message);
        state.plantillas.push(nueva);
        cambio("PLANTILLAS", `Creó la plantilla "${nombre}"`);
      }
      guardar();
      editandoPlantilla = null;
      $("modalPlantilla").close();
      pintarPlantillas();
    } catch (e) {
      const m = e.message || String(e);
      mensajeForm(/relation .*plantillas|schema cache/i.test(m) ? "Falta ejecutar sql/05_plantillas.sql en Supabase." : `No se pudo guardar: ${m}`);
    } finally {
      boton.disabled = false;
    }
  };
}
