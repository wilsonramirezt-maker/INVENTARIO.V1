// =========================================================================
// 1. CONFIGURACIÓN DE SUPABASE (Pega aquí tu URL y ANON KEY cuando las tengas)
// =========================================================================
export const SUPABASE_URL = "https://vuvhwsuhtedatngxhwsn.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ1dmh3c3VodGVkYXRuZ3hod3NuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NzI2MTcsImV4cCI6MjExMjI0ODYxN30.PQP4J-PugLlOCvcahL8VtQDH5nImgQOc4Xm1yG6HrSs";

// La ANON KEY es pública por diseño: por sí sola NO da acceso a nada. Los datos solo se ven
// con una sesión iniciada (ver sql/01_esquema.sql). NUNCA pegues aquí la llave "service_role".
export const usaSupabase = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase);
export const sb = usaSupabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// =========================================================================
// 2. CONSTANTES Y CATÁLOGOS DEL SISTEMA
// =========================================================================
// Solo se guarda en este navegador la fecha del último respaldo descargado (ningún dato del inventario)
export const CLAVE_RESPALDO = "inventario-ultimo-respaldo";

export const CAMPOS = [
  ["sede", "Ubicación o Sede"],
  ["area", "Area"],
  ["cargo", "Cargo"],
  ["cedula", "Cédula"],
  ["estado", "Estado"],
  ["usuario", "Usuario"],
  ["tipo", "Tipo de equipo"],
  ["marca", "Marca"],
  ["modelo", "Modelo del equipo"],
  ["producto", "Número de Producto o parte"],
  ["serial", "Serie"],
  ["activo", "Placa"],
  ["mac", "MAC"],
  ["ram", "RAM (GB)"],
  ["disco", "Disco"],
  ["so", "Sistema operativo"],
  ["productocargador", "Número de Producto Cargador"],
  ["sncargador", "Serie Cargador"],
  ["obs", "Observaciones"],
  ["acta", "Acta firmada"]
];

export const NOMBRE = Object.fromEntries(CAMPOS);

export const AREAS = [
  "ADMINISTRACION", "ALMACENAMIENTO Y DISTRIBUCION", "BODEGA", "COLCONSTRUC",
  "COMPRAS Y ALMACEN", "FINANZAS Y CONTRALORIA", "GESTION COMERCIAL", "HSEQ",
  "MANTENIMIENTO", "OPERACIONES", "OPERACIONES CARGA SECA",
  "OPERACIONES FLOTA PROPIA", "OPERACIONES TERCEROS", "PRESIDENCIA",
  "SERVICIO AL CLIENTE", "TALENTO HUMANO", "TECNOLOGÍA", "TRÁFICO Y SEGURIDAD"
];

export const CON_ACTA = ["INSTALADO", "INSTALADO PRESTAMO"];
export const CAMPOS_BACKUP = ["marca", "modelo", "producto", "serial", "activo", "mac", "productocargador", "sncargador", "ram", "disco"];
export const CAMPOS_FIJOS_EQUIPO = new Set(["serial", "activo", "mac", "marca", "modelo", "tipo", "producto", "productocargador", "sncargador"]);
export const CAMPOS_BLOQUEADOS_ADMIN = new Set(["serial", "activo", "mac", "marca", "modelo", "tipo"]);

export const ESTADOS = {
  "INSTALADO": ["#1e7b34", "#dcf5e0"],
  "INSTALADO PRESTAMO": ["#0284c7", "#e0f2fe"],
  "PENDIENTE": ["#d97706", "#fef3c7"],
  "DISPONIBLE": ["#1d4ed8", "#dbeafe"],
  "GARANTIA": ["#7c3aed", "#ede9fe"],
  "HURTADO": ["#991b1b", "#fee2e2"],
  "DAÑO INDUCIDO": ["#c2410c", "#ffedd5"],
  "DE BAJA": ["#475569", "#f1f5f9"]
};

export const CAMPOS_NOVEDAD = [
  ["placa", "Placa"],
  ["serial", "Serial"],
  ["modelo", "Modelo"],
  ["ticketColtanques", "Ticket Coltanques"],
  ["estadoUsuario", "Estado Usuario"],
  ["novedad", "Novedad"],
  ["observacion", "Observación"],
  ["numeroParte", "Número de Parte"],
  ["nombreParte", "Nombre de Parte"],
  ["casoLenovo", "Caso Lenovo"],
  ["fechaReporte", "Fecha Reporte"],
  ["usuario", "Usuario"],
  ["area", "Área"],
  ["actaFirmada", "Acta Firmada"],
  ["estado", "Estado"],
  ["solucion", "Solución"]
];

export const ESTADOS_NOVEDAD = {
  "ABIERTO": ["#1d4ed8", "#dbeafe"],
  "EN GARANTIA LENOVO": ["#7c3aed", "#ede9fe"],
  "ESCALADO ORBE": ["#0284c7", "#e0f2fe"],
  "PENDIENTE USUARIO": ["#d97706", "#fef3c7"],
  "PENDIENTE COLTANQUES": ["#c2410c", "#ffedd5"],
  "SOLUCIONADO": ["#1e7b34", "#dcf5e0"]
};

export const ESTADOS_PENDIENTE_NOV = ["PENDIENTE USUARIO", "PENDIENTE COLTANQUES"];
export const ESTADOS_TODOS_CAMPOS_NOV = ["EN GARANTIA LENOVO", "ESCALADO ORBE"];
export const CAMPOS_NO_OBLIGATORIOS_NOV = new Set(["solucion", "nombreParte", "numeroParte", "ticketColtanques"]);

export const TIPOS_NOVEDAD = ["Garantía de fábrica", "Daño inducido", "Falla de hardware", "Falla de software", "Hurto", "Mantenimiento preventivo / correctivo", "Otro"];
export const ESTADOS_USUARIO_NOV = ["Activo", "En préstamo", "Retirado", "Vacaciones / Incapacidad", "Sin asignar"];

export const TIPOS = ["Laptop", "Escritorio", "Todo en uno (AIO)", "Monitor", "Impresora / Escáner", "Tablet / Celular", "Otro"];
export const COLUMNAS = ["serial", "activo", "usuario", "sede", "area", "marca", "modelo", "estado"];
export const COLUMNAS_EXTRA = ["serial", "activo", "usuario", "tipo", "marca", "modelo", "estado", "acta"];

export const ICONO_COPIAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
export const ICONO_OJO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
export const ICONO_LAPIZ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>';
export const ICONO_CANECA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';

// Iconos de la barra superior
export const ICONO_NUBE_OK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/><polyline points="9 14.5 11.5 17 16 12"/></svg>';
export const ICONO_NUBE_ERROR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/><line x1="10" y1="12" x2="15" y2="17"/><line x1="15" y1="12" x2="10" y2="17"/></svg>';
export const ICONO_NUBE_TRABAJANDO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>';
export const ICONO_NUBE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';
export const ICONO_LAPIZ_ACTIVO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>';
export const ICONO_LAPIZ_TACHADO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';
export const ICONO_REFRESCAR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>';
export const ICONO_CANDADO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
