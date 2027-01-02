/**
 * Bitácora El Jaragual — backend en Google Apps Script.
 *
 * Es el ÚNICO que escribe en la hoja. Se publica como aplicación web
 * ("Ejecutar como: yo", "Acceso: cualquier persona").
 *
 * Propiedades del script (Configuración del proyecto → Propiedades del script):
 *   PIN                 obligatorio. El mismo PIN que se pone en la app.
 *   PIN_ADMIN           solo Carlos: aprobar novedades, sensores y borrar.
 *   FINCA_LAT, FINCA_LON  coordenadas, solo para el pronóstico.
 *   ANTHROPIC_API_KEY   solo para el modo nube (opcional, apagado por defecto).
 *
 * Todas las peticiones son POST con Content-Type text/plain y cuerpo JSON:
 *   { "accion": "...", "pin": "...", ...datos }
 * text/plain es una "petición simple" de CORS: el navegador no manda preflight
 * (OPTIONS), que Apps Script no sabe responder. La respuesta de Apps Script
 * siempre lleva Access-Control-Allow-Origin: *, así que la PWA puede leerla.
 */

const CFG = {
  BITACORA: 'Bitácora 2026 en adelante',
  FILA_ENC: 3,
  FILA_DATOS: 4,
  BANDEJA: 'Bandeja',
  GLOSARIO: 'Glosario',
  PALABRAS: 'Palabras por confirmar',
  USO: 'Uso',
  CELDA_ESTADO: 'E1',
  MAX_TANDA: 10,
  MAX_RELATO: 20000,
  ULTIMOS: 8,
  MODELO_NUBE: 'claude-haiku-5-5',
  ZONA: 'America/Bogota',
  PERSONAS: ['Carlos', 'Joan', 'Johnny'],
  MSG_DETENIDO: 'Procesador detenido: hay que volver a iniciar sesión en Claude Code en el computador de Carlos',
};

const ENC = {
  BITACORA_IJ: ['Relato original', 'Dudas de la IA'],
  BANDEJA: ['ID', 'Recibido', 'Fecha visita', 'Registra', 'Quiénes estaban', 'Relato', 'Estado', 'Visita asignada', 'Error'],
  GLOSARIO: ['Término correcto', 'Variantes mal transcritas', 'Qué es', 'Agregado por', 'Fecha'],
  PALABRAS: ['ID', 'Visita', 'Registra', 'Palabra como salió', 'Frase donde aparece', 'Sugerencias', 'Estado', 'Respuesta', 'Respondió', 'Fecha'],
  USO: ['Fecha', 'Modo', 'Relatos procesados', 'Tokens entrada', 'Tokens salida', 'Costo estimado (USD)', 'Resultado'],
};

/* Glosario inicial: solo términos que aparecen en "cuarto trimestre 2024 " y
   "Bitácora 2026 en adelante". Las variantes son las grafías que ya salieron
   en la hoja (o "sardinaza", que Carlos reportó como transcripción típica). */
const GLOSARIO_INICIAL = [
  ['cerdaza', 'sardinaza', 'Estiércol de cerdo; se usa en la pila de compost.'],
  ['lixiviado', '', 'Líquido que escurre del compost o de las lombrices; se usa para fertilizar.'],
  ['chagualo', '', 'Árbol que se siembra en la finca (portada, sectores).'],
  ['guadaña', '', 'Máquina de gasolina para cortar la hierba; "guadañar" es cortar con ella.'],
  ['tierra capote', '', 'Madera descompuesta que parece tierra; se usa en el compost.'],
  ['naranja agria', '', 'Fruta abundante en la finca; se usa en el compost.'],
  ['banano', '', 'Cultivo de la finca; se cosecha por racimos y manos.'],
  ['plátano', 'platano', 'Cultivo de la finca; se cosecha por manos.'],
  ['albahaca genovesa', '', 'Variedad de albahaca del huerto.'],
  ['albahaca morada', '', 'Variedad de albahaca del huerto.'],
  ['albahaca rústica', 'albahaca rustica', 'Variedad de albahaca del huerto.'],
  ['maracuyá', 'maracuya', 'Planta frutal sembrada en la finca.'],
  ['tomate de árbol', 'tomate de arbol', 'Frutal sembrado en la finca.'],
  ['tomate cherry', '', 'Se hicieron semilleros en el huerto.'],
  ['limón Tahití', 'limon tahití, limon tahiti', 'Árbol de limón sembrado en la finca.'],
  ['limoncillo', '', 'Planta sembrada al fondo de las tierras para retener el agua.'],
  ['ruda', '', 'Planta aromática sembrada en el huerto.'],
  ['hierbabuena', 'hierba buena', 'Planta aromática del huerto.'],
  ['frijol', 'frijo', 'Cultivo de las terrazas; lleva tutores.'],
  ['pimentón', 'pimenton', 'Cultivo del huerto.'],
  ['cebolla puerro', '', 'Planta sembrada en el huerto.'],
  ['hormiga arriera', 'harriera, hormiga harriera', 'Hormiga que ataca los cultivos; tiene nidos en la finca.'],
  ['oruga', 'horrugas', 'Larva que se vio en los frijoles.'],
  ['lombrices', '', 'Lombrices del lombricultivo; reciben parte de los residuos.'],
  ['compost', '', 'Pila o caja de compostaje (90 × 90 × 90 cm).'],
  ['panales de huevo', '', 'Bandejas de cartón de huevos; se usan para tapar el compost.'],
  ['hojarasca', '', 'Hojas secas; se usan en el compost.'],
  ['terraza', '', 'Terrazas construidas con muro de piedra (tercera, cuarta…).'],
  ['tutores', '', 'Palos que sostienen las plantas de frijol.'],
  ['semilleros', '', 'Bandejas o camas donde se siembran semillas antes de trasplantar.'],
  ['cafetal', '', 'Zona de café de la finca.'],
  ['orquídeas', 'orquideas', 'Se piensa sembrarlas en una zona de la finca.'],
  ['vertedero', '', 'Estructura con tapa en construcción en la finca.'],
  ['Mirley', '', 'Persona a quien se le pagó por guadañar el cafetal.'],
];

/* ===================================================================
   Funciones puras (sin servicios de Google): se prueban en Pruebas.gs
   y también en el navegador (pruebas/index.html).
   =================================================================== */

function dos_(n) { return (n < 10 ? '0' : '') + n; }

/** Normaliza una fecha de la hoja a 'AAAA-MM-DD'. Acepta Date, número de serie de
 *  Sheets, 'AAAA-MM-DD', 'AAAA/MM/DD' y 'D/M/AAAA' (formato colombiano). */
function normFecha(v, zona) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    if (typeof Utilities !== 'undefined' && zona) return Utilities.formatDate(v, zona, 'yyyy-MM-dd');
    return v.getFullYear() + '-' + dos_(v.getMonth() + 1) + '-' + dos_(v.getDate());
  }
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return '';
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
    return d.getUTCFullYear() + '-' + dos_(d.getUTCMonth() + 1) + '-' + dos_(d.getUTCDate());
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if (m) return valida_(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
  if (m) return valida_(+m[3], +m[2], +m[1]);
  return '';
}
function valida_(a, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCMonth() !== m - 1) return '';
  return a + '-' + dos_(m) + '-' + dos_(d);
}

/** '#3.2' → {n:3, k:2}. Acepta '3.2', '#3,2', '# 3 . 2'. */
function parseVisita(v) {
  const m = String(v === null || v === undefined ? '' : v).match(/#?\s*(\d+)\s*[.,]\s*(\d+)/);
  return m ? { n: +m[1], k: +m[2] } : null;
}

/** Calcula '#N.k' para una fecha nueva.
 *  filas: [[visita, fecha], ...] tal como vienen de la hoja (fecha cruda).
 *  Todas las filas con la misma fecha comparten N; una fecha nueva toma max(N)+1;
 *  k es el siguiente relato dentro de esa visita. */
function calcularVisita(filas, fecha, zona) {
  const f = normFecha(fecha, zona);
  if (!f) throw new Error('Fecha de visita inválida: ' + fecha);
  let max = 0, n = null, k = 0;
  (filas || []).forEach(function (r) {
    const p = parseVisita(r[0]);
    if (!p) return;
    if (p.n > max) max = p.n;
    if (normFecha(r[1], zona) === f) {
      if (n === null || p.n === n) { n = p.n; if (p.k > k) k = p.k; }
    }
  });
  if (n === null) return '#' + (max + 1) + '.1';
  return '#' + n + '.' + (k + 1);
}

/** Saca el primer objeto JSON de un texto (tolera ```json ... ``` y texto alrededor). */
function extraerJSON(texto) {
  const s = String(texto || '').trim();
  try { return JSON.parse(s); } catch (e) { /* sigue */ }
  const sinCerca = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  try { return JSON.parse(sinCerca); } catch (e) { /* sigue */ }
  const i = s.indexOf('{'), j = s.lastIndexOf('}');
  if (i >= 0 && j > i) {
    try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { /* sigue */ }
  }
  throw new Error('La respuesta de la IA no es JSON legible');
}

function texto_(v) {
  if (Array.isArray(v)) v = v.filter(function (x) { return x !== null && x !== undefined && String(x).trim(); }).join('\n');
  if (v === null || v === undefined) return '—';
  const s = String(v).trim();
  return s ? s : '—';
}
function lista_(v) {
  if (!Array.isArray(v)) return (v && String(v).trim()) ? [String(v).trim()] : [];
  return v.map(function (x) { return typeof x === 'string' ? x.trim() : x; }).filter(function (x) { return x; });
}

/** Valida y limpia un resultado de la IA. Devuelve {ok:true, r} o {ok:false, error}. */
function normalizarResultado(o) {
  if (!o || typeof o !== 'object') return { ok: false, error: 'Resultado vacío' };
  if (o.error) return { ok: false, error: String(o.error).slice(0, 500) };
  const r = {
    id: String(o.id || ''),
    hecho: texto_(o.hecho),
    compras: texto_(o.compras),
    cosecha: texto_(o.cosecha),
    observaciones: texto_(o.observaciones),
    dudas: lista_(o.dudas).map(String),
    correcciones: [],
    palabras: [],
  };
  lista_(o.correcciones).forEach(function (c) {
    if (c && typeof c === 'object' && c.original && c.correcto) {
      r.correcciones.push({ original: String(c.original).trim(), correcto: String(c.correcto).trim() });
    } else if (typeof c === 'string') {
      r.dudas.push(c);
    }
  });
  lista_(o.palabras_por_confirmar || o.palabras).forEach(function (p) {
    if (!p || typeof p !== 'object' || !p.palabra) return;
    r.palabras.push({
      palabra: String(p.palabra).trim().slice(0, 80),
      frase: String(p.frase || '').trim().slice(0, 400),
      sugerencias: lista_(p.sugerencias).map(String).filter(function (x) { return x.trim() && x.trim() !== '—' && x.trim() !== '-'; }).slice(0, 3),
    });
  });
  if (r.hecho === '—' && r.compras === '—' && r.cosecha === '—' && r.observaciones === '—') {
    return { ok: false, error: 'La IA devolvió todos los campos vacíos' };
  }
  return { ok: true, r: r };
}

/** Texto de la columna J ("Dudas de la IA"). */
function textoDudas(r) {
  const l = [];
  r.correcciones.forEach(function (c) { l.push("'" + c.original + "' → '" + c.correcto + "'"); });
  r.dudas.forEach(function (d) { l.push(d); });
  r.palabras.forEach(function (p) { l.push("Por confirmar: '" + p.palabra + "'"); });
  return l.length ? l.map(function (x) { return '• ' + x; }).join('\n') : '—';
}

/** Guarda un relato nuevo en la Bandeja. Idempotente por ID. */
function recibirRelato(repo, reg, recibido) {
  if (repo.bandejaBuscar(reg.id)) return { ok: true, duplicado: true };
  repo.bandejaAgregar([reg.id, recibido, reg.fechaVisita, reg.registra, reg.estaban.join(', '), reg.relato, 'pendiente', '', '']);
  return { ok: true, duplicado: false };
}

/** Aplica los resultados del procesador. Nunca escribe dos veces el mismo ID:
 *  solo toca registros cuyo estado en la Bandeja sigue siendo "pendiente". */
function aplicarResultados(repo, resultados, zona) {
  const escritos = [], omitidos = [], errores = [];
  (resultados || []).forEach(function (o) {
    const id = String((o && o.id) || '');
    const b = id ? repo.bandejaBuscar(id) : null;
    if (!b) { omitidos.push({ id: id, motivo: 'no existe en la Bandeja' }); return; }
    if (b.estado !== 'pendiente') { omitidos.push({ id: id, motivo: 'ya estaba ' + b.estado }); return; }
    const n = normalizarResultado(o);
    if (!n.ok) {
      repo.bandejaMarcar(b, 'error', '', n.error);
      errores.push({ id: id, error: n.error });
      return;
    }
    const r = n.r;
    const visita = calcularVisita(repo.bitacoraFilas(), b.fechaVisita, zona);
    repo.bitacoraAgregar([visita, normFecha(b.fechaVisita, zona), b.registra, b.estaban,
      r.hecho, r.compras, r.cosecha, r.observaciones, b.relato, textoDudas(r)]);
    repo.bandejaMarcar(b, 'procesado', visita, '');
    r.palabras.forEach(function (p) {
      repo.consultaAgregar([id, visita, b.registra, p.palabra, p.frase, p.sugerencias.join(' | '), 'pendiente', '', '', '']);
    });
    if (repo.extraidosAgregar) repo.extraidosAgregar(o, { id: 'rel-' + id, fecha: normFecha(b.fechaVisita, zona), visita: visita, registra: b.registra });
    escritos.push({ id: id, visita: visita });
  });
  return { escritos: escritos, omitidos: omitidos, errores: errores };
}

/** Reemplaza una palabra completa (sin tocar partes de otras palabras). */
function reemplazarPalabra(texto, palabra, nueva) {
  const esc = palabra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|[^\\p{L}\\p{N}])' + esc + '(?=$|[^\\p{L}\\p{N}])', 'giu');
  return String(texto).replace(re, function (m, pre) { return pre + nueva; });
}

/** Instrucciones para la IA (las usan el procesador del computador y el modo nube). */
function construirInstrucciones(glosario) {
  const g = (glosario || []).map(function (t) {
    let l = '- ' + t.termino;
    if (t.variantes) l += ' (variantes mal transcritas: ' + t.variantes + ')';
    if (t.que) l += ' — ' + t.que;
    return l;
  }).join('\n');
  return [
    'Llevas la bitácora de campo de la finca El Jaragual: una finca orgánica del Valle del Cauca (zona alta de Sonso, Guacarí), sin agroquímicos.',
    'Las personas son Carlos, Joan (hermano de Carlos) y Johnny (el papá).',
    'Recibes relatos dictados por voz o escritos de corrido. Cada relato cuenta una visita: qué se hizo, qué se compró, qué se cosechó y qué se notó.',
    '',
    'Reglas:',
    '1. No inventes nada. Usa solo lo que dice el relato.',
    '2. Conserva cantidades y medidas exactamente como se dijeron ("4 manos", "unos 5 limones", "6 metros").',
    '3. Lo que no se dijo queda como "—".',
    '4. Escribe en español de Colombia, claro y breve, en frases cortas.',
    '5. Glosario de la finca: si una palabra del relato coincide con un término o con una variante del glosario, usa el término correcto y anótalo en "correcciones" (por ejemplo {"original":"sardinaza","correcto":"cerdaza"}). Nunca cambies un término que ya está escrito correctamente según el glosario.',
    '6. Si una palabra no tiene sentido en el contexto y NO está en el glosario, NO la cambies: déjala tal como salió y agrégala a "palabras_por_confirmar" con la frase donde aparece y de 1 a 3 sugerencias reales (primero términos del glosario que se parezcan; si no hay, términos agrícolas o de herramientas comunes que encajen en la frase). Nunca uses "—" como sugerencia.',
    '7. No cambies plurales, conjugaciones ni diminutivos de una palabra correcta ("frijoles", "guadañamos" y "bananos" quedan tal cual).',
    '8. Nunca corrijas en silencio: toda corrección va en "correcciones" y toda duda en "dudas" (fechas confusas, cantidades contradictorias, nombres que no se entienden).',
    '9. Responde SOLO con un objeto JSON válido, sin texto antes ni después y sin bloques de código.',
    '',
    'Formato de la respuesta:',
    '{"resultados":[{"id":"<el id recibido>","hecho":"...","compras":"...","cosecha":"...","observaciones":"... (observaciones y pendientes)","correcciones":[{"original":"...","correcto":"..."}],"dudas":["..."],"palabras_por_confirmar":[{"palabra":"...","frase":"...","sugerencias":["...","..."]}]}]}',
    'Devuelve exactamente un resultado por cada relato recibido, con el mismo id.',
    '',
    'Glosario de la finca:',
    g || '(vacío)',
  ].join('\n');
}

/** Mensaje de usuario con los relatos (lo mismo para computador y nube). */
function construirMensaje(pendientes, respuestas) {
  const rel = pendientes.map(function (p) {
    return { id: p.id, fecha_visita: p.fechaVisita, registra: p.registra, quienes_estaban: p.estaban, relato: p.relato };
  });
  let s = 'Ordena estos ' + rel.length + ' relatos:\n' + JSON.stringify(rel, null, 1);
  if (respuestas && respuestas.length) {
    s += '\n\nRespuestas recientes de la familia a palabras dudosas (úsalas como referencia):\n' +
      respuestas.map(function (r) { return "- '" + r.palabra + "' → " + r.respuesta; }).join('\n');
  }
  return s;
}

/* ===================================================================
   Entrada web
   =================================================================== */

function doGet() {
  return json_({ ok: true, app: 'bitacora-jaragual', mensaje: 'Usa POST.' });
}

function doPost(e) {
  let d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, error: 'JSON inválido' }); }
  try {
    if (d.accion === 'lectura') return json_(accionLectura_(d)); // equipos con wifi: clave propia, sin PIN
    const chequeo = verificarPin_(d.pin);
    if (chequeo) return json_({ ok: false, error: chequeo, pin: false });
    const acciones = {
      enviar: accionEnviar_, leer: accionLeer_, responder: accionResponder_, glosario: accionGlosario_,
      pendientes: accionPendientes_, resultados: accionResultados_, estado: accionEstado_,
    };
    const f = Object.prototype.hasOwnProperty.call(acciones, d.accion) ? acciones[d.accion]
      : Object.prototype.hasOwnProperty.call(ACCIONES, d.accion) ? ACCIONES[d.accion] : null;
    if (!f) return json_({ ok: false, error: 'Acción desconocida: ' + d.accion });
    return json_(f(d));
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err && err.message || err), admin: err && err.admin ? false : undefined });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function verificarPin_(pin) {
  const real = PropertiesService.getScriptProperties().getProperty('PIN');
  if (!real) return 'Falta definir el PIN en las Propiedades del script';
  const cache = CacheService.getScriptCache();
  const fallos = +(cache.get('fallos_pin') || 0);
  if (fallos >= 20) return 'Demasiados intentos con PIN equivocado. Espera 10 minutos.';
  if (!iguales_(pin, real)) { cache.put('fallos_pin', String(fallos + 1), 600); return 'PIN incorrecto'; }
  return '';
}

function conLock_(f) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return f(); } finally { lock.releaseLock(); }
}

function ahora_() { return Utilities.formatDate(new Date(), CFG.ZONA, 'yyyy-MM-dd HH:mm'); }
function hoy_() { return Utilities.formatDate(new Date(), CFG.ZONA, 'yyyy-MM-dd'); }
function zonaHoja_() { return SpreadsheetApp.getActive().getSpreadsheetTimeZone(); }

/* ---------- acciones de la PWA ---------- */

function accionEnviar_(d) {
  const r = d.registro || {};
  const reg = {
    id: String(r.id || ''),
    fechaVisita: normFecha(r.fechaVisita),
    registra: String(r.registra || ''),
    estaban: (Array.isArray(r.estaban) ? r.estaban : []).map(String).filter(function (p) { return CFG.PERSONAS.indexOf(p) >= 0; }),
    relato: String(r.relato || '').trim(),
  };
  if (!/^[A-Za-z0-9-]{8,64}$/.test(reg.id)) throw new Error('ID inválido');
  if (!reg.fechaVisita) throw new Error('Fecha de visita inválida');
  if (CFG.PERSONAS.indexOf(reg.registra) < 0) throw new Error('Persona desconocida: ' + reg.registra);
  if (!reg.relato) throw new Error('El relato está vacío');
  if (reg.relato.length > CFG.MAX_RELATO) throw new Error('El relato es demasiado largo');
  return conLock_(function () { return recibirRelato(repoHoja_(), reg, ahora_()); });
}

function accionLeer_() {
  const ss = SpreadsheetApp.getActive();
  const zona = ss.getSpreadsheetTimeZone();
  const hb = ss.getSheetByName(CFG.BITACORA);
  let ultimos = [];
  if (hb && hb.getLastRow() >= CFG.FILA_DATOS) {
    const v = hb.getRange(CFG.FILA_DATOS, 1, hb.getLastRow() - CFG.FILA_DATOS + 1, 8).getValues();
    ultimos = v.map(function (r, i) { return { r: r, i: i, p: parseVisita(r[0]) }; })
      .filter(function (x) { return x.r[0] || x.r[4]; })
      .sort(function (a, b) {
        if (a.p && b.p) return (b.p.n - a.p.n) || (b.p.k - a.p.k);
        return b.i - a.i;
      })
      .slice(0, CFG.ULTIMOS)
      .map(function (x) {
        const r = x.r;
        return { visita: String(r[0]), fecha: normFecha(r[1], zona) || String(r[1]), registra: String(r[2]), estaban: String(r[3]),
          hecho: corto_(r[4], 260), compras: corto_(r[5], 160), cosecha: corto_(r[6], 200) };
      });
  }
  const bandeja = [], procesados = [];
  const hq = ss.getSheetByName(CFG.BANDEJA);
  if (hq && hq.getLastRow() > 1) {
    const v = hq.getRange(2, 1, hq.getLastRow() - 1, 9).getValues();
    v.forEach(function (r) {
      const est = String(r[6]);
      if (est === 'pendiente' || est === 'error') {
        bandeja.push({ id: String(r[0]), fechaVisita: normFecha(r[2], zona), registra: String(r[3]), resumen: corto_(r[5], 200), estado: est, error: String(r[8] || '') });
      }
    });
    v.slice(-40).forEach(function (r) { if (String(r[6]) === 'procesado') procesados.push({ id: String(r[0]), visita: String(r[7]) }); });
  }
  const palabras = [];
  const hp = ss.getSheetByName(CFG.PALABRAS);
  if (hp && hp.getLastRow() > 1) {
    hp.getRange(2, 1, hp.getLastRow() - 1, 10).getValues().forEach(function (r) {
      if (String(r[6]) !== 'pendiente') return;
      palabras.push({ id: String(r[0]), visita: String(r[1]), registra: String(r[2]), palabra: String(r[3]), frase: String(r[4]),
        sugerencias: String(r[5] || '').split('|').map(function (s) { return s.trim(); }).filter(String) });
    });
  }
  return { ok: true, ultimos: ultimos, bandeja: bandeja, procesados: procesados, palabras: palabras, procesador: estadoProcesador_(), actualizado: ahora_() };
}

function corto_(v, n) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

function accionResponder_(d) {
  const id = String(d.id || ''), palabra = String(d.palabra || '').trim();
  const tipo = String(d.tipo || ''), respondio = String(d.respondio || '');
  if (!id || !palabra) throw new Error('Falta la consulta');
  if (['sugerencia', 'asi', 'explica'].indexOf(tipo) < 0) throw new Error('Tipo de respuesta inválido');
  if (CFG.PERSONAS.indexOf(respondio) < 0) throw new Error('Persona desconocida');
  let correcto = palabra;
  if (tipo === 'sugerencia' || tipo === 'explica') correcto = String(d.valor || '').trim() || palabra;
  const significado = String(d.significado || '').trim().slice(0, 500);

  return conLock_(function () {
    const ss = SpreadsheetApp.getActive();
    const hp = ss.getSheetByName(CFG.PALABRAS);
    if (!hp || hp.getLastRow() < 2) return { ok: true, yaRespondida: true };
    const v = hp.getRange(2, 1, hp.getLastRow() - 1, 10).getValues();
    let fila = -1, c = null;
    for (let i = 0; i < v.length; i++) {
      if (String(v[i][0]) === id && String(v[i][3]) === palabra && String(v[i][6]) === 'pendiente') { fila = i + 2; c = v[i]; break; }
    }
    if (fila < 0) return { ok: true, yaRespondida: true };
    const cambia = correcto.toLowerCase() !== palabra.toLowerCase();
    const fecha = hoy_();
    const nota = cambia
      ? "'" + palabra + "' → '" + correcto + "' (confirmó " + respondio + ', ' + fecha + ')'
      : "'" + palabra + "' se deja así (confirmó " + respondio + ', ' + fecha + ')';
    corregirBitacora_(String(c[1]), String(c[2]), cambia ? palabra : null, correcto, nota);
    hp.getRange(fila, 7, 1, 4).setValues([[cambia ? 'resuelta' : 'se deja así', correcto + (significado ? ' — ' + significado : ''), respondio, fecha]]);
    agregarAlGlosario_(correcto, cambia ? palabra : '', significado || (cambia ? '' : 'Confirmada como correcta'), respondio);
    return { ok: true };
  });
}

/** Corrige la palabra en la fila de la bitácora (columnas E–H) y anota en J. */
function corregirBitacora_(visita, registra, palabra, nueva, nota) {
  const h = SpreadsheetApp.getActive().getSheetByName(CFG.BITACORA);
  if (!h || h.getLastRow() < CFG.FILA_DATOS) return;
  asegurarColumnasIJ_(h);
  const n = h.getLastRow() - CFG.FILA_DATOS + 1;
  const v = h.getRange(CFG.FILA_DATOS, 1, n, 10).getValues();
  for (let i = 0; i < v.length; i++) {
    if (String(v[i][0]) !== visita) continue;
    const fila = CFG.FILA_DATOS + i;
    if (palabra) {
      const nuevos = v[i].slice(4, 8).map(function (t) { return reemplazarPalabra(t, palabra, nueva); });
      h.getRange(fila, 5, 1, 4).setValues([nuevos]);
    }
    const j = String(v[i][9] || '').trim();
    h.getRange(fila, 10).setValue((j && j !== '—' ? j + '\n' : '') + '• ' + nota);
    return;
  }
}

function accionGlosario_(d) {
  const termino = String(d.termino || '').trim().slice(0, 80);
  if (!termino) throw new Error('Falta el término');
  const quien = String(d.agregadoPor || '');
  if (CFG.PERSONAS.indexOf(quien) < 0) throw new Error('Persona desconocida');
  return conLock_(function () {
    agregarAlGlosario_(termino, String(d.variantes || '').trim().slice(0, 200), String(d.que || '').trim().slice(0, 500), quien);
    return { ok: true };
  });
}

function agregarAlGlosario_(termino, variantes, que, quien) {
  const h = hoja_(CFG.GLOSARIO, ENC.GLOSARIO);
  const n = h.getLastRow() - 1;
  const v = n > 0 ? h.getRange(2, 1, n, 5).getValues() : [];
  for (let i = 0; i < v.length; i++) {
    if (String(v[i][0]).trim().toLowerCase() !== termino.toLowerCase()) continue;
    const vs = String(v[i][1] || '').split(',').map(function (s) { return s.trim(); }).filter(String);
    variantes.split(',').map(function (s) { return s.trim(); }).filter(String).forEach(function (x) {
      if (vs.map(function (y) { return y.toLowerCase(); }).indexOf(x.toLowerCase()) < 0 && x.toLowerCase() !== termino.toLowerCase()) vs.push(x);
    });
    const por = String(v[i][3] || '');
    h.getRange(i + 2, 2, 1, 3).setValues([[vs.join(', '), String(v[i][2] || '') || que, por.indexOf(quien) >= 0 ? por : (por ? por + ', ' : '') + quien]]);
    return;
  }
  h.appendRow([termino, variantes, que, quien, hoy_()]);
}

/* ---------- acciones del procesador ---------- */

function accionPendientes_(d) {
  PropertiesService.getScriptProperties().setProperty('ULTIMA_REVISION', ahora_());
  const datos = leerPendientes_(), c = contexto_(), listo = props_().getProperty('SEMILLA') === 'si',
    directas = listo ? directas_(marcas_()).slice(0, CFG.MAX_TANDA) : []; // antes de configurar no se sabe qué filas ya estaban
  return {
    ok: true,
    directas: directas.map(function (f) { return f.id; }),
    mensajeDirectas: mensajeDirectas_(directas),
    pendientes: datos.pendientes,
    glosario: datos.glosario,
    respuestas: datos.respuestas,
    instrucciones: construirInstrucciones(datos.glosario) + '\n' + reglasDatos_(c.nombres, c.cultivos),
    mensaje: datos.pendientes.length ? construirMensaje(datos.pendientes, datos.respuestas) : '',
    procesador: estadoProcesador_(),
  };
}

function leerPendientes_() {
  const ss = SpreadsheetApp.getActive();
  const zona = ss.getSpreadsheetTimeZone();
  const pendientes = [];
  const hq = ss.getSheetByName(CFG.BANDEJA);
  if (hq && hq.getLastRow() > 1) {
    const v = hq.getRange(2, 1, hq.getLastRow() - 1, 9).getValues();
    for (let i = 0; i < v.length && pendientes.length < CFG.MAX_TANDA; i++) {
      if (String(v[i][6]) !== 'pendiente') continue;
      pendientes.push({ id: String(v[i][0]), fechaVisita: normFecha(v[i][2], zona), registra: String(v[i][3]), estaban: String(v[i][4]), relato: String(v[i][5]) });
    }
  }
  const glosario = [];
  const hg = ss.getSheetByName(CFG.GLOSARIO);
  if (hg && hg.getLastRow() > 1) {
    hg.getRange(2, 1, hg.getLastRow() - 1, 3).getValues().forEach(function (r) {
      if (String(r[0]).trim()) glosario.push({ termino: String(r[0]).trim(), variantes: String(r[1] || '').trim(), que: String(r[2] || '').trim() });
    });
  }
  const respuestas = [];
  const hp = ss.getSheetByName(CFG.PALABRAS);
  if (hp && hp.getLastRow() > 1) {
    const limite = Utilities.formatDate(new Date(Date.now() - 30 * 86400000), CFG.ZONA, 'yyyy-MM-dd');
    hp.getRange(2, 1, hp.getLastRow() - 1, 10).getValues().forEach(function (r) {
      const est = String(r[6]);
      if ((est === 'resuelta' || est === 'se deja así') && normFecha(r[9], zona) >= limite) respuestas.push({ palabra: String(r[3]), respuesta: String(r[7]) });
    });
  }
  return { pendientes: pendientes, glosario: glosario, respuestas: respuestas.slice(-30) };
}

function accionResultados_(d) {
  const res = conLock_(function () {
    const x = aplicarResultados(repoHoja_(), d.resultados || [], zonaHoja_());
    x.directas = Array.isArray(d.directas) && d.directas.length ? aplicarDirectas_(d.directas) : { hechas: 0, omitidas: 0 };
    return x;
  });
  const u = d.uso || {};
  registrarUso_(u.modo || 'computador', res.escritos.length, u.tokensEntrada, u.tokensSalida, u.costo,
    res.errores.length ? res.errores.length + ' con error' : 'ok');
  fijarEstado_('ok', '');
  return { ok: true, escritos: res.escritos, omitidos: res.omitidos, errores: res.errores, directas: res.directas };
}

function accionEstado_(d) {
  const estado = ['ok', 'detenido', 'error'].indexOf(d.estado) >= 0 ? d.estado : 'error';
  fijarEstado_(estado, String(d.mensaje || '').slice(0, 300));
  if (d.uso) registrarUso_(d.uso.modo || 'computador', 0, d.uso.tokensEntrada, d.uso.tokensSalida, d.uso.costo, d.uso.resultado || estado);
  return { ok: true };
}

function fijarEstado_(estado, mensaje) {
  const p = PropertiesService.getScriptProperties();
  p.setProperties({ ESTADO_PROCESADOR: estado, MENSAJE_PROCESADOR: estado === 'detenido' ? CFG.MSG_DETENIDO : mensaje, ESTADO_DESDE: ahora_() });
  const h = SpreadsheetApp.getActive().getSheetByName(CFG.BITACORA);
  if (!h) return;
  const c = h.getRange(CFG.CELDA_ESTADO);
  const actual = String(c.getValue() || '');
  if (actual && actual.indexOf('Procesador') !== 0) return; // nunca pisa contenido ajeno
  if (estado === 'detenido') {
    c.setValue(CFG.MSG_DETENIDO).setBackground('#f8d7d3').setFontColor('#a3332a').setFontWeight('bold');
  } else if (estado === 'error') {
    c.setValue('Procesador con error: ' + mensaje).setBackground('#fff1c2').setFontColor('#6b4a2f').setFontWeight('bold');
  } else {
    c.setValue('Procesador funcionando · ' + ahora_()).setBackground(null).setFontColor('#2f5d3a').setFontWeight('normal');
  }
}

function estadoProcesador_() {
  const p = PropertiesService.getScriptProperties().getProperties();
  return { estado: p.ESTADO_PROCESADOR || 'ok', mensaje: p.MENSAJE_PROCESADOR || '', desde: p.ESTADO_DESDE || '',
    ultimaRevision: p.ULTIMA_REVISION || '', modoNube: p.MODO_NUBE === 'si' };
}

function registrarUso_(modo, relatos, tin, tout, costo, resultado) {
  hoja_(CFG.USO, ENC.USO).appendRow([ahora_(), modo, relatos || 0, tin || '', tout || '', costo || '', resultado || '']);
}

/* ---------- acceso a la hoja ---------- */

function hoja_(nombre, encabezados) {
  const ss = SpreadsheetApp.getActive();
  let h = ss.getSheetByName(nombre);
  if (!h) {
    h = ss.insertSheet(nombre);
    h.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold').setBackground('#2f5d3a').setFontColor('#ffffff');
    h.setFrozenRows(1);
    h.getRange(2, 1, h.getMaxRows() - 1, encabezados.length).setNumberFormat('@').setVerticalAlignment('top');
  }
  return h;
}

function asegurarColumnasIJ_(h) {
  if (h.getMaxColumns() < 10) h.insertColumnsAfter(h.getMaxColumns(), 10 - h.getMaxColumns());
  const enc = h.getRange(CFG.FILA_ENC, 9, 1, 2);
  const v = enc.getValues()[0];
  if (!v[0] && !v[1]) {
    enc.setValues([ENC.BITACORA_IJ]);
    h.getRange(CFG.FILA_ENC, 8).copyFormatToRange(h, 9, 10, CFG.FILA_ENC, CFG.FILA_ENC);
    h.setColumnWidth(9, 360); h.setColumnWidth(10, 280);
  }
}

/** Implementación real del "repo" que usan recibirRelato y aplicarResultados. */
function repoHoja_() {
  const ss = SpreadsheetApp.getActive();
  const zona = ss.getSpreadsheetTimeZone();
  const hq = hoja_(CFG.BANDEJA, ENC.BANDEJA);
  return {
    bandejaBuscar: function (id) {
      const n = hq.getLastRow() - 1;
      if (n < 1) return null;
      const ids = hq.getRange(2, 1, n, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === id) {
          const r = hq.getRange(i + 2, 1, 1, 9).getValues()[0];
          return { fila: i + 2, id: id, fechaVisita: normFecha(r[2], zona), registra: String(r[3]), estaban: String(r[4]), relato: String(r[5]), estado: String(r[6]) };
        }
      }
      return null;
    },
    bandejaAgregar: function (fila) {
      const f = hq.getLastRow() + 1;
      hq.getRange(f, 1, 1, fila.length).setNumberFormat('@').setValues([fila]);
    },
    bandejaMarcar: function (b, estado, visita, error) {
      hq.getRange(b.fila, 7, 1, 3).setNumberFormat('@').setValues([[estado, visita, error]]);
      b.estado = estado;
    },
    bitacoraFilas: function () {
      const h = ss.getSheetByName(CFG.BITACORA);
      if (h.getLastRow() < CFG.FILA_DATOS) return [];
      return h.getRange(CFG.FILA_DATOS, 1, h.getLastRow() - CFG.FILA_DATOS + 1, 2).getValues();
    },
    bitacoraAgregar: function (fila) {
      const h = ss.getSheetByName(CFG.BITACORA);
      asegurarColumnasIJ_(h);
      const f = Math.max(h.getLastRow() + 1, CFG.FILA_DATOS);
      if (f > h.getMaxRows()) h.insertRowsAfter(h.getMaxRows(), 50);
      const r = h.getRange(f, 1, 1, fila.length);
      r.setNumberFormat('@').setValues([fila]).setWrap(true).setVerticalAlignment('top');
    },
    extraidosAgregar: function (o, base) {
      try { guardarExtraidos_(o, base, contexto_().sistemas); } catch (e) { console.error(e); } // el relato ya quedó escrito: esto no lo puede dañar
    },
    consultaAgregar: function (fila) {
      const h = hoja_(CFG.PALABRAS, ENC.PALABRAS);
      h.getRange(h.getLastRow() + 1, 1, 1, fila.length).setNumberFormat('@').setValues([fila]);
    },
  };
}

/* ===================================================================
   Configuración (se corre una vez desde el editor) y menú
   =================================================================== */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Bitácora')
    .addItem('Configurar pestañas (una vez)', 'configurar')
    .addItem('Procesar con la nube ahora', 'procesarEnNubeAhora')
    .addSeparator()
    .addItem('Activar modo nube', 'activarModoNube')
    .addItem('Desactivar modo nube', 'desactivarModoNube')
    .addToUi();
}

/** Crea las pestañas nuevas, agrega las columnas I y J y precarga el glosario.
 *  No borra ni reordena nada. Se puede correr varias veces sin duplicar. */
function configurar() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL); // si falta algún permiso, vuelve a pedirlo
  const ss = SpreadsheetApp.getActive();
  const h = ss.getSheetByName(CFG.BITACORA);
  if (!h) throw new Error('No encuentro la pestaña "' + CFG.BITACORA + '"');
  asegurarColumnasIJ_(h);
  hoja_(CFG.BANDEJA, ENC.BANDEJA);
  hoja_(CFG.PALABRAS, ENC.PALABRAS);
  hoja_(CFG.USO, ENC.USO);
  const g = hoja_(CFG.GLOSARIO, ENC.GLOSARIO);
  if (g.getLastRow() < 2) {
    const filas = GLOSARIO_INICIAL.map(function (t) { return [t[0], t[1], t[2], 'Precargado', hoy_()]; });
    g.getRange(2, 1, filas.length, 5).setValues(filas);
  }
  if (!PropertiesService.getScriptProperties().getProperty('ESTADO_PROCESADOR')) fijarEstado_('ok', '');
  const avisos = configurarPagina_();
  if (!PropertiesService.getScriptProperties().getProperty('PIN')) avisos.unshift('FALTA definir la propiedad PIN');
  const r = avisos.length ? 'Listo, pero revisa: ' + avisos.join(' · ') : 'Listo.';
  console.log(r);
  return r;
}

/* ===================================================================
   Modo nube (respaldo, apagado por defecto)
   =================================================================== */

function activarModoNube() {
  if (!PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY')) throw new Error('Primero agrega la propiedad ANTHROPIC_API_KEY');
  desactivarModoNube();
  ScriptApp.newTrigger('procesarEnNube').timeBased().everyHours(1).create();
  PropertiesService.getScriptProperties().setProperty('MODO_NUBE', 'si');
}

function desactivarModoNube() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'procesarEnNube') ScriptApp.deleteTrigger(t); });
  PropertiesService.getScriptProperties().setProperty('MODO_NUBE', 'no');
}

function procesarEnNubeAhora() { return procesarEnNube(true); }

/** Activador cada hora. Sin pendientes no hace ninguna llamada a la API. */
function procesarEnNube(forzar) {
  const props = PropertiesService.getScriptProperties();
  if (forzar !== true && props.getProperty('MODO_NUBE') !== 'si') return 'Modo nube apagado';
  const clave = props.getProperty('ANTHROPIC_API_KEY');
  if (!clave) throw new Error('Falta ANTHROPIC_API_KEY');
  const datos = leerPendientes_(), c = contexto_();
  if (!datos.pendientes.length) return 'Sin pendientes';

  const resp = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': clave, 'anthropic-version': '2026-10-21' },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      model: CFG.MODELO_NUBE,
      max_tokens: 16000,
      system: construirInstrucciones(datos.glosario) + '\n' + reglasDatos_(c.nombres, c.cultivos),
      messages: [{ role: 'user', content: construirMensaje(datos.pendientes, datos.respuestas) }],
    }),
  });
  const code = resp.getResponseCode();
  const cuerpo = JSON.parse(resp.getContentText() || '{}');
  if (code !== 200) {
    registrarUso_('nube', 0, '', '', '', 'HTTP ' + code + ': ' + corto_(cuerpo.error && cuerpo.error.message, 200));
    return 'Error HTTP ' + code; // los registros siguen pendientes; se reintenta en la próxima hora
  }
  const uso = cuerpo.usage || {};
  const tin = (uso.input_tokens || 0) + (uso.cache_read_input_tokens || 0) + (uso.cache_creation_input_tokens || 0);
  const costo = ((tin * 0.10) + ((uso.output_tokens || 0) * 0.50)) / 1e6;
  let resultados;
  if (cuerpo.stop_reason === 'refusal' || cuerpo.stop_reason === 'max_tokens') {
    resultados = datos.pendientes.map(function (p) { return { id: p.id, error: 'La IA no terminó (' + cuerpo.stop_reason + ')' }; });
  } else {
    const texto = (cuerpo.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
    resultados = resultadosDeTexto(texto, datos.pendientes.map(function (p) { return p.id; }));
  }
  const res = conLock_(function () { return aplicarResultados(repoHoja_(), resultados, zonaHoja_()); });
  registrarUso_('nube', res.escritos.length, tin, uso.output_tokens || 0, costo.toFixed(5), res.errores.length ? res.errores.length + ' con error' : 'ok');
  return 'Procesados: ' + res.escritos.length;
}

/** Convierte el texto de la IA en resultados; si no se puede leer, todos quedan en error. */
function resultadosDeTexto(texto, ids) {
  let o;
  try { o = extraerJSON(texto); } catch (e) {
    return ids.map(function (id) { return { id: id, error: 'JSON ilegible de la IA' }; });
  }
  const lista = Array.isArray(o) ? o : (o && Array.isArray(o.resultados) ? o.resultados : []);
  const porId = {};
  lista.forEach(function (r) { if (r && r.id) porId[String(r.id)] = r; });
  return ids.map(function (id) { return porId[id] || { id: id, error: 'La IA no devolvió este registro' }; });
}

/* ===================================================================
   PÁGINA COMPLETA
   Propiedades del script que usa esta parte:
     PIN_ADMIN               solo Carlos: aprobar, sensores y borrar.
     FINCA_LAT, FINCA_LON    coordenadas para el pronóstico.
     RAIZ_ID, FOTOS_ID       carpetas de Drive (configurar las encuentra solas).
     IA_TOPE_REV, IA_TOPE_PREG  topes por día de Claude. Se cambian en Ajustes; 0 lo apaga.
   Las filas se buscan por ID (primera columna) y las columnas por encabezado.
   =================================================================== */

const TABLAS = {
  'Sistemas': ['ID', 'Nombre', 'Tipo', 'Sector', 'Desde', 'Medidas', 'Foto', 'Estado', 'Notas'],
  'Mediciones': ['ID', 'Fecha y hora', 'Sistema', 'Medida', 'Valor', 'Unidad', 'Punto', 'Origen', 'Registra', 'Visita', 'Estado'],
  'Tareas': ['ID', 'Título', 'Por qué', 'Sistema', 'Para', 'Estado', 'Creada por', 'Hecha por', 'Fecha'],
  'Cultivos': ['ID', 'Nombre', 'Sector', 'Meses de referencia', 'Fuente', 'Señales de cosecha', 'Señales confirmadas por', 'Notas', 'Meses anotados', 'Estado'],
  'Cosechas': ['ID', 'Fecha', 'Cultivo', 'Cantidad', 'Unidad', 'Visita', 'Registra', 'Origen', 'Estado'],
  'Sectores': ['ID', 'Nombre', 'Color', 'Polígono', 'Área m²', 'Plantas', 'Detalle', 'Muestra', 'Estado'],
  'Plantas': ['ID', 'Sector', 'Especie', 'Cantidad', 'X', 'Y', 'Fecha', 'Notas', 'Estado'],
  'Metas': ['ID', 'Nombre', 'Unidad', 'Actual', 'Total', 'Estado', 'Notas'],
  'Insectos': ['ID', 'Nombre', 'Nombre científico', 'Grupo', 'Identificación', 'Comportamiento', 'Importancia ecológica', 'Importancia para la gente', 'Fuentes', 'Fotos', 'Estado'],
  'Novedades': ['ID', 'Fecha', 'Origen', 'Título', 'Resumen', 'En la finca', 'Enlace', 'Tipo', 'Estado'],
  'Clima': ['Mes', 'Titular', 'Lluvia mín %', 'Lluvia máx %', 'Temperatura', 'Recomendaciones', 'Fuente', 'Enlace', 'Fecha del informe', 'Estado'],
  'Fotos': ['ID', 'Carpeta', 'ID en Drive', 'ID miniatura', 'Fecha de la foto', 'Subida por', 'Sistema', 'Descripción', 'Estado'],
  'Sensores': ['ID', 'Nombre', 'Sistema', 'Equipo', 'Canales', 'Cada cuántos min', 'Última señal', 'Estado'],
  'Operaciones': ['ID', 'Fecha', 'Acción'],
  'Consultas': ['ID', 'Fecha', 'Pantalla', 'Sistema', 'Pregunta', 'Estado', 'Respuesta', 'Enlaces', 'Basado en', 'Terminada'],
  'Hallazgos': ['ID', 'Fecha', 'Tipo', 'Sistema', 'Qué vio', 'Basado en', 'Qué hacer', 'Seguridad', 'Estado', 'Motivo'],
  'Conclusiones': ['Sistema', 'Texto', 'Basado en', 'Fecha'],
};
/** Tablas que la app puede llenar con "guardar" y las columnas que acepta. */
const EDITABLES = ['Sistemas', 'Mediciones', 'Tareas', 'Cultivos', 'Cosechas', 'Sectores', 'Plantas', 'Metas', 'Insectos'];
const OBLIGA = { 'Sistemas': 'Nombre', 'Mediciones': 'Medida', 'Tareas': 'Título', 'Cultivos': 'Nombre', 'Cosechas': 'Cultivo', 'Sectores': 'Nombre', 'Plantas': 'Especie', 'Metas': 'Nombre', 'Insectos': 'Nombre' };
const NUMERICAS = ['Área m²', 'Plantas', 'X', 'Y', 'Actual', 'Total'];
const DE_PERSONA = ['Registra', 'Creada por', 'Hecha por', 'Señales confirmadas por'];
const LECT = { HOJA: 'Lecturas', RESUMEN: 'Resumen',
  ENC: ['Sensor', 'Fecha y hora', 'Canal', 'Valor', 'Marca'], ENC_R: ['Sensor', 'Día', 'Canal', 'Mínimo', 'Promedio', 'Máximo', 'Lecturas'] };

/* ---------- funciones puras de la página ---------- */

function iguales_(a, b) {
  a = String(a || ''); b = String(b || '');
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return dif === 0;
}
function sinTildes_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }

/** '1.234,5', '1234.5', '31,2' → número; '' si no es un número. */
function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : '';
  let s = String(v === null || v === undefined ? '' : v).trim();
  if (!s) return '';
  if (s.indexOf(',') >= 0) s = s.indexOf('.') >= 0 && s.lastIndexOf('.') > s.lastIndexOf(',') ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  return /^[-+]?\d+(\.\d+)?$/.test(s) ? Number(s) : '';
}

/** Evita que un texto se vuelva fórmula al escribirlo en la hoja. */
function seguro_(v) { const s = String(v === null || v === undefined ? '' : v); return /^[=+]/.test(s) ? "'" + s : s; }

/** Limpia una fila que manda la app. Lanza error si algo no se acepta. */
function limpiarFila(tabla, fila, nueva) {
  if (EDITABLES.indexOf(tabla) < 0) throw new Error('No se puede escribir en ' + tabla);
  const id = String((fila && fila.ID) || '');
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(id)) throw new Error('ID inválido');
  const r = { ID: id };
  TABLAS[tabla].slice(1).forEach(function (c) {
    if (fila[c] === undefined || fila[c] === null) return;
    let v = String(fila[c]).trim();
    if (v.length > 4000) throw new Error('Texto demasiado largo en ' + c);
    if (NUMERICAS.indexOf(c) >= 0 && v !== '') { const n = num_(v); if (n === '') throw new Error(c + ' debe ser un número'); v = String(n); }
    if (DE_PERSONA.indexOf(c) >= 0 && v !== '' && CFG.PERSONAS.indexOf(v) < 0) throw new Error('Persona desconocida: ' + v);
    if (c === 'Color' && v !== '' && !/^#[0-9a-fA-F]{6}$/.test(v)) throw new Error('Color inválido');
    if (c === 'Polígono' && v !== '' && !/^(-?\d+(\.\d+)?,-?\d+(\.\d+)?)( -?\d+(\.\d+)?,-?\d+(\.\d+)?){2,}$/.test(v)) throw new Error('Dibujo inválido');
    if (c === 'Estado' && v === 'Archivado') throw new Error('Para borrar se necesita el PIN de Carlos');
    r[c] = v;
  });
  const ob = OBLIGA[tabla];
  if ((nueva && !r[ob]) || r[ob] === '') throw new Error('Falta ' + ob);
  if (tabla === 'Mediciones' && ((nueva && !r.Valor) || r.Valor === '')) throw new Error('Falta el valor');
  return r;
}

/** Quita EXIF, GPS, XMP y comentarios de un JPEG sin volver a comprimirlo.
 *  Recibe y devuelve bytes (con signo, como los de Apps Script, o sin signo). */
function limpiarJpeg(b) {
  const u = function (i) { return b[i] & 255; };
  if (!b || b.length < 4 || u(0) !== 255 || u(1) !== 216) throw new Error('La foto no es un JPEG válido');
  const partes = [[0, 2]];
  let i = 2, fin = false;
  while (i + 4 <= b.length) {
    if (u(i) !== 255) throw new Error('La foto está dañada');
    const m = u(i + 1);
    if (m === 255) { i++; continue; }
    if (m === 218) { partes.push([i, b.length]); fin = true; break; } // SOS: de aquí en adelante es la imagen
    const largo = u(i + 2) * 256 + u(i + 3);
    if (largo < 2 || i + 2 + largo > b.length) throw new Error('La foto está dañada');
    // APP1 (EXIF/XMP), APP3–APP13 y comentarios se van; APP0, ICC (APP2) y APP14 se quedan
    if (!(m === 225 || (m >= 227 && m <= 237) || m === 239 || m === 254)) partes.push([i, i + 2 + largo]);
    i += 2 + largo;
  }
  if (!fin) throw new Error('La foto está dañada');
  let out = [];
  partes.forEach(function (p) { out = out.concat(Array.prototype.slice.call(b, p[0], p[1])); });
  return out;
}

/** ¿El programa lleva una clave, un PIN o la dirección /exec escritos adentro? */
function pareceSecreto(t) {
  t = String(t || '').replace(/\/\*[\s\S]*?\*\//g, ' ');
  if (/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}/.test(t)) return true;
  if (/WiFi(Multi)?\s*\.\s*(begin|addAP)\s*\(\s*"[^"]+"\s*,\s*"[^"]+"/i.test(t)) return true;
  return /\b\w*(pass|passwd|password|contrasen|clave|token|secret|pin_app|ssid)\w*\s*(\[\s*\d*\s*\])?\s*(=\s*|\s)"[^"]{4,}"/i.test(t);
}

/** Lecturas que faltan por guardar: quita repetidas (contra `yaEstan` y entre sí) y errores de sonda. */
function lecturasNuevas(yaEstan, lista) {
  const r = { nuevas: [], repetidas: 0, descartadas: 0 };
  lista.forEach(function (x) {
    if (!x.marca && (x.v === '' || !isFinite(x.v) || x.v === -127)) { r.descartadas++; return; }
    const k = x.s + '|' + x.t + '|' + x.c;
    if (yaEstan[k]) { r.repetidas++; return; }
    yaEstan[k] = 1; r.nuevas.push(x);
  });
  return r;
}

/** Suma lecturas nuevas al resumen por día. resumen: { 'sensor|día|canal': {min, prom, max, n} } */
function sumarResumen(resumen, nuevas) {
  const tocadas = {};
  nuevas.forEach(function (x) {
    if (x.marca) return;
    const k = x.s + '|' + x.t.slice(0, 10) + '|' + x.c, r = resumen[k];
    tocadas[k] = 1;
    if (!r) { resumen[k] = { min: x.v, prom: x.v, max: x.v, n: 1 }; return; }
    r.prom = (r.prom * r.n + x.v) / (r.n + 1); r.n++;
    if (x.v < r.min) r.min = x.v;
    if (x.v > r.max) r.max = x.v;
  });
  return Object.keys(tocadas);
}

/** Cosechas y medidas que la IA sacó de un relato → filas para las pestañas.
 *  base: {id, fecha, visita, registra}. Lo que no se dijo queda vacío; nada se inventa. */
function filasDeRelato(o, base, sistemas) {
  const r = { Cosechas: [], Mediciones: [] };
  const lista = function (v) { return (Array.isArray(v) ? v : []).filter(function (x) { return x && typeof x === 'object'; }).slice(0, 20); };
  const t = function (v, n) { const s = String(v === null || v === undefined ? '' : v).trim(); return s === '—' ? '' : s.slice(0, n || 80); };
  lista(o && o.cosechas).forEach(function (c, i) {
    if (!t(c.cultivo)) return;
    r.Cosechas.push({ 'ID': base.id + '-c' + (i + 1), 'Fecha': base.fecha, 'Cultivo': t(c.cultivo), 'Cantidad': t(c.cantidad, 40), 'Unidad': t(c.unidad, 40),
      'Visita': base.visita, 'Registra': base.registra, 'Origen': 'relato', 'Estado': c.dudoso ? 'por confirmar' : '' });
  });
  lista(o && o.medidas).forEach(function (m, i) {
    if (!t(m.medida) || !t(m.valor)) return;
    const s = (sistemas || []).filter(function (x) { return m.sistema && (sinTildes_(x.Nombre) === sinTildes_(m.sistema) || x.ID === m.sistema); })[0];
    r.Mediciones.push({ 'ID': base.id + '-m' + (i + 1), 'Fecha y hora': base.fecha, 'Sistema': s ? s.ID : '', 'Medida': t(m.medida), 'Valor': t(m.valor, 40), 'Unidad': t(m.unidad, 20),
      'Punto': t(m.punto), 'Origen': 'relato', 'Registra': base.registra, 'Visita': base.visita, 'Estado': !s || m.dudoso ? 'por confirmar' : '' });
  });
  return r;
}

/** Marca única de una fila escrita directo en la bitácora. No depende del texto: editarlo no la repite. */
function claveDirecta(visita, fecha, registra) {
  const p = parseVisita(visita);
  return 'bit-' + (p ? p.n + '-' + p.k : 'sin') + '-' + fecha + '-' + (sinTildes_(registra).replace(/[^a-z0-9]/g, '') || 'x');
}

/** Filas de la bitácora que no pasaron por la Bandeja y a las que falta sacarles datos. */
function filasDirectas(filas, visitasBandeja, hechas, zona) {
  const vistas = {};
  return filas.map(function (r) {
    const fecha = normFecha(r[1], zona);
    return { id: claveDirecta(r[0], fecha, r[2]), visita: String(r[0] || '').trim(), fecha: fecha, registra: String(r[2] || '').trim(),
      hecho: String(r[4] || ''), compras: String(r[5] || ''), cosecha: String(r[6] || ''), observaciones: String(r[7] || '') };
  }).filter(function (f) {
    if (!f.fecha || !(f.hecho + f.cosecha + f.observaciones).trim()) return false;
    if (hechas[f.id] || vistas[f.id]) return false;
    const p = parseVisita(f.visita);
    if (p && visitasBandeja[p.n + '.' + p.k]) return false;
    vistas[f.id] = 1;
    return true;
  });
}

function reglasDatos_(sistemas, cultivos) {
  return ['', 'Además, de cada relato saca los datos sueltos, solo si se dijeron:',
    '- "cosechas": [{"cultivo":"Plátano","cantidad":"4","unidad":"manos","dudoso":false}]. Si no se dijo la cantidad, déjala "". Un cultivo por elemento.',
    '- "medidas": [{"sistema":"Compost","medida":"Temperatura","valor":"31","unidad":"°C","punto":"arriba","dudoso":false}]. Solo mediciones con un valor dicho. Si no es claro a qué sistema corresponde, deja "sistema" en "".',
    '- Marca "dudoso": true cuando el dato no tenga sentido o se pueda entender de dos maneras.',
    'Van como dos campos más de cada resultado. Si no hay, usa [].',
    'Sistemas de la finca: ' + ((sistemas || []).join(', ') || '(ninguno)') + '. Cultivos: ' + ((cultivos || []).join(', ') || '(ninguno)') + '.',
    'Si el mensaje trae "Filas ya ordenadas", no las reescribas ni las corrijas: devuelve aparte, en el mismo objeto JSON, "directas":[{"id":"<id>","cosechas":[...],"medidas":[...]}], una por fila.'].join('\n');
}
function mensajeDirectas_(directas) {
  if (!directas.length) return '';
  return '\n\nFilas ya ordenadas (solo saca cosechas y medidas; van en "directas"):\n' + JSON.stringify(directas.map(function (f) {
    return { id: f.id, fecha_visita: f.fecha, hecho: f.hecho, cosecha: f.cosecha, observaciones: f.observaciones };
  }), null, 1);
}

/* ---------- acceso por encabezado ---------- */

function props_() { return PropertiesService.getScriptProperties(); }

function hojaTabla_(nombre) {
  const h = hoja_(nombre, TABLAS[nombre]);
  const ancho = Math.max(h.getLastColumn(), 1);
  const enc = h.getRange(1, 1, 1, ancho).getValues()[0].map(function (x) { return String(x).trim(); });
  const faltan = TABLAS[nombre].filter(function (c) { return enc.indexOf(c) < 0; });
  if (faltan.length) { // alguien borró o renombró una columna: se agrega al final, no se toca lo que hay
    if (h.getMaxColumns() < ancho + faltan.length) h.insertColumnsAfter(h.getMaxColumns(), ancho + faltan.length - h.getMaxColumns());
    h.getRange(1, ancho + 1, 1, faltan.length).setValues([faltan]).setFontWeight('bold');
    faltan.forEach(function (c) { enc.push(c); });
  }
  return { h: h, enc: enc };
}

function celda_(v) {
  if (Object.prototype.toString.call(v) !== '[object Date]') return String(v === null || v === undefined ? '' : v);
  const s = Utilities.formatDate(v, zonaHoja_(), 'yyyy-MM-dd HH:mm');
  return s.slice(11) === '00:00' ? s.slice(0, 10) : s;
}

function tabla_(nombre) {
  const t = hojaTabla_(nombre), n = t.h.getLastRow() - 1, clave = TABLAS[nombre][0];
  const pos = {};
  TABLAS[nombre].forEach(function (c) { pos[c] = t.enc.indexOf(c); });
  const v = n > 0 ? t.h.getRange(2, 1, n, t.enc.length).getValues() : [];
  t.nombre = nombre; t.pos = pos;
  t.filas = v.map(function (r, i) {
    const o = { _fila: i + 2 };
    TABLAS[nombre].forEach(function (c) { o[c] = celda_(r[pos[c]]); });
    return o;
  }).filter(function (o) { return o[clave]; });
  t.buscar = function (id) { return t.filas.filter(function (o) { return o[clave] === id; })[0] || null; };
  return t;
}

/** Agrega filas en un solo bloque. */
function agregar_(t, objs) {
  if (!objs.length) return;
  const f = t.h.getLastRow() + 1;
  if (f + objs.length - 1 > t.h.getMaxRows()) t.h.insertRowsAfter(t.h.getMaxRows(), objs.length + 50);
  t.h.getRange(f, 1, objs.length, t.enc.length).setNumberFormat('@').setValues(objs.map(function (o) {
    return t.enc.map(function (c) { return seguro_(o[c]); });
  }));
  objs.forEach(function (o, i) { const x = Object.assign({}, o); x._fila = f + i; TABLAS[t.nombre].forEach(function (c) { if (x[c] === undefined) x[c] = ''; }); t.filas.push(x); });
}
function cambiar_(t, fila, cambios) {
  Object.keys(cambios).forEach(function (c) {
    if (c === '_fila' || t.pos[c] === undefined || String(cambios[c]) === fila[c]) return;
    t.h.getRange(fila._fila, t.pos[c] + 1).setNumberFormat('@').setValue(seguro_(cambios[c]));
    fila[c] = String(cambios[c]);
  });
}
function sinFila_(o) { const x = {}; Object.keys(o).forEach(function (k) { if (k !== '_fila' && o[k] !== '') x[k] = o[k]; }); return x; }
function vivas_(nombre) { return tabla_(nombre).filas.filter(function (o) { return o.Estado !== 'Archivado'; }); }

/* ---------- permisos ---------- */

function exigirAdmin_(d) {
  const real = props_().getProperty('PIN_ADMIN');
  const error = function (m) { const e = new Error(m); e.admin = true; return e; };
  if (!real) throw error('Falta definir PIN_ADMIN en las Propiedades del script');
  if (iguales_(real, props_().getProperty('PIN'))) throw error('PIN_ADMIN debe ser distinto del PIN');
  const cache = CacheService.getScriptCache(), fallos = +(cache.get('fallos_admin') || 0);
  if (fallos >= 10) throw error('Demasiados intentos. Espera 10 minutos.');
  if (!iguales_(d.pinAdmin, real)) { cache.put('fallos_admin', String(fallos + 1), 600); throw error('PIN de Carlos incorrecto'); }
}
function persona_(p) { if (CFG.PERSONAS.indexOf(String(p)) < 0) throw new Error('Persona desconocida'); return String(p); }
function idValido_(id) { if (!/^[A-Za-z0-9_-]{2,64}$/.test(String(id || ''))) throw new Error('ID inválido'); return String(id); }

/** Las acciones de la página. Las de la bitácora siguen en doPost. */
const ACCIONES = {
  datos: function (d) { return accionDatos_(d); },
  registros: function (d) { return accionRegistros_(d); },
  guardar: function (d) { return accionGuardar_(d); },
  avance: function (d) { return accionAvance_(d); },
  archivar: function (d) { exigirAdmin_(d); return accionArchivar_(d); },
  admin: function (d) { exigirAdmin_(d); return { ok: true }; },
  foto_subir: function (d) { return accionFotoSubir_(d); },
  foto_ver: function (d) { return accionFotoVer_(d); },
  video_subir: function (d) { return accionVideoSubir_(d); },
  video_ver: function (d) { return accionVideoVer_(d); },
  carpeta_crear: function (d) { return accionCarpetaCrear_(d); },
  sensor_crear: function (d) { exigirAdmin_(d); return accionSensorCrear_(d); },
  sensor_clave: function (d) { exigirAdmin_(d); return accionSensorClave_(d); },
  lecturas: function (d) { return accionLecturas_(d); },
  lecturas_subir: function (d) { return accionLecturasSubir_(d); },
  programa_guardar: function (d) { return accionProgramaGuardar_(d); },
  programa_versiones: function (d) { return accionProgramaVersiones_(d); },
  programa_leer: function (d) { return accionProgramaLeer_(d); },
  pronostico: function () { return accionPronostico_(); },
  novedades_subir: function (d) { return accionNovedadesSubir_(d); },
  por_aprobar: function (d) { exigirAdmin_(d); return accionPorAprobar_(); },
  decidir: function (d) { exigirAdmin_(d); return accionDecidir_(d); },
  llenado: function () { return accionLlenado_(); },
  ia_preguntar: function (d) { exigirAdmin_(d); return accionIaPreguntar_(d); },
  ia_ver: function (d) { exigirAdmin_(d); return accionIaVer_(); },
  ia_topes: function (d) { exigirAdmin_(d); return accionIaTopes_(d); },
  ia_pendientes: function (d) { return accionIaPendientes_(d); },
  ia_contexto: function () { return accionIaContexto_(); },
  ia_resultado: function (d) { return accionIaResultado_(d); },
  ia_revision_subir: function (d) { return accionIaRevisionSubir_(d); },
  ia_uso: function (d) { return accionIaUso_(d); },
  extraidos: function (d) { return { ok: true, directas: conLock_(function () { return aplicarDirectas_(d.directas || []); }) }; },
};

/* ---------- lectura general ---------- */

function accionDatos_(d) {
  const r = { ok: true };
  ['Sistemas', 'Tareas', 'Cultivos', 'Cosechas', 'Sectores', 'Plantas', 'Metas', 'Insectos', 'Sensores'].forEach(function (n) { r[n] = vivas_(n).map(sinFila_); });
  r.Tareas = r.Tareas.filter(function (t) { return t.Estado !== 'Hecha'; }).concat(r.Tareas.filter(function (t) { return t.Estado === 'Hecha'; }).slice(-60));
  r.Mediciones = vivas_('Mediciones').slice(-1500).map(sinFila_);
  r.Novedades = vivas_('Novedades').filter(function (n) { return n.Estado === 'aprobada'; }).slice(-60).map(sinFila_);
  r.Clima = vivas_('Clima').filter(function (n) { return n.Estado === 'aprobada'; }).map(sinFila_);
  const con = vivas_('Consultas'), hal = vivas_('Hallazgos'); // lo que falta por aprobar solo sale con el PIN de Carlos
  r.Consultas = con.filter(function (x) { return x.Estado === 'aprobada'; }).slice(-30).map(sinFila_);
  r.Hallazgos = hal.filter(function (x) { return x.Estado === 'aprobado'; }).slice(-30).map(sinFila_);
  r.Conclusiones = tabla_('Conclusiones').filas.map(sinFila_);
  r.ia = { esperando: con.filter(iaEspera_).length, porAprobar: con.concat(hal).filter(function (x) { return x.Estado === 'por aprobar'; }).length };
  r.Fotos = vivas_('Fotos').filter(function (f) { return f.Estado !== 'Falta en Drive'; }).map(function (f) {
    return sinFila_({ ID: f.ID, Carpeta: f.Carpeta, 'Fecha de la foto': f['Fecha de la foto'], 'Subida por': f['Subida por'], Sistema: f.Sistema, 'Descripción': f['Descripción'] });
  });
  try { r.carpetas = carpetas_().map(function (c) { return c.nombre; }); } catch (e) { r.carpetas = []; r.avisoFotos = String(e.message || e); }
  r.enlaces = { hoja: SpreadsheetApp.getActive().getUrl(), fotos: props_().getProperty('FOTOS_ID') ? 'https://drive.google.com/drive/folders/' + props_().getProperty('FOTOS_ID') : '' };
  const huella = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(r), Utilities.Charset.UTF_8));
  if (d.huella && d.huella === huella) return { ok: true, igual: true, actualizado: ahora_() };
  r.huella = huella; r.actualizado = ahora_();
  return r;
}

/** Registros de la bitácora, del más nuevo al más viejo. */
function registros_(registra) {
  const ss = SpreadsheetApp.getActive(), h = ss.getSheetByName(CFG.BITACORA), zona = ss.getSpreadsheetTimeZone();
  if (!h || h.getLastRow() < CFG.FILA_DATOS) return [];
  let v = h.getRange(CFG.FILA_DATOS, 1, h.getLastRow() - CFG.FILA_DATOS + 1, 8).getValues()
    .map(function (r, i) { return { r: r, i: i, p: parseVisita(r[0]) }; }).filter(function (x) { return x.r[0] || x.r[4]; });
  if (registra) v = v.filter(function (x) { return String(x.r[2]).indexOf(String(registra)) >= 0; });
  v.sort(function (a, b) { return a.p && b.p ? (b.p.n - a.p.n) || (b.p.k - a.p.k) : b.i - a.i; });
  return v.map(function (x) {
    const r = x.r;
    return { visita: String(r[0]), fecha: normFecha(r[1], zona) || String(r[1]), registra: String(r[2]), estaban: String(r[3]),
      hecho: String(r[4]), compras: String(r[5]), cosecha: String(r[6]), observaciones: String(r[7]) };
  });
}
function accionRegistros_(d) {
  const v = registros_(d.registra);
  if (!v.length) return { ok: true, total: 0, registros: [] };
  const desde = Math.max(0, +d.desde || 0), cuantos = Math.min(50, Math.max(1, +d.cuantos || 20));
  return { ok: true, total: v.length, desde: desde, registros: v.slice(desde, desde + cuantos) };
}

/* ---------- escritura general ---------- */

/** d.filas: [{tabla, fila:{ID, ...}}]. Solo cambia las columnas que llegan. Repetirlo no duplica. */
function accionGuardar_(d) {
  const filas = Array.isArray(d.filas) ? d.filas : [];
  if (!filas.length || filas.length > 200) throw new Error('Nada para guardar');
  return conLock_(function () {
    const tablas = {}, nuevas = {}, cambios = [];
    filas.forEach(function (x) { // primero se revisa todo: o entra completo o no entra nada
      if (EDITABLES.indexOf(x.tabla) < 0) throw new Error('No se puede escribir en ' + x.tabla);
      const t = tablas[x.tabla] || (tablas[x.tabla] = tabla_(x.tabla));
      const vieja = t.buscar(String((x.fila || {}).ID || ''));
      const f = limpiarFila(x.tabla, x.fila || {}, !vieja);
      if (!vieja) { (nuevas[x.tabla] = nuevas[x.tabla] || {})[f.ID] = Object.assign((nuevas[x.tabla] || {})[f.ID] || {}, f); return; }
      if (vieja.Estado === 'Archivado') return;
      cambios.push([t, vieja, f]);
    });
    cambios.forEach(function (c) { cambiar_(c[0], c[1], c[2]); });
    Object.keys(nuevas).forEach(function (n) { agregar_(tablas[n], Object.keys(nuevas[n]).map(function (k) { return nuevas[n][k]; })); });
    return { ok: true };
  });
}

/** Suma a una meta. Cada avance lleva su ID: dos personas sin señal no se pisan y repetirlo no suma dos veces. */
function accionAvance_(d) {
  const op = 'av-' + idValido_(d.id), suma = num_(d.suma);
  if (suma === '' || Math.abs(suma) > 1e6) throw new Error('Avance inválido');
  return conLock_(function () {
    const o = tabla_('Operaciones');
    if (o.buscar(op)) return { ok: true, duplicado: true };
    const t = tabla_('Metas'), m = t.buscar(String(d.meta));
    if (!m) throw new Error('Esa meta ya no existe');
    agregar_(o, [{ ID: op, 'Fecha': ahora_(), 'Acción': 'avance ' + m.ID }]);
    cambiar_(t, m, { 'Actual': String(Math.max(0, (num_(m.Actual) || 0) + suma)) });
    return { ok: true };
  });
}

/** Borrar = marcar "Archivado" (y mover la foto a la papelera de Drive). */
function accionArchivar_(d) {
  const tabla = String(d.tabla);
  if (EDITABLES.concat(['Fotos', 'Sensores', 'Novedades', 'Consultas', 'Hallazgos']).indexOf(tabla) < 0) throw new Error('No se puede borrar de ' + tabla);
  return conLock_(function () {
    const t = tabla_(tabla), f = t.buscar(String(d.id));
    if (!f) return { ok: true };
    if (tabla === 'Fotos') [f['ID en Drive'], f['ID miniatura']].forEach(function (id) { if (id) try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* ya no está */ } });
    if (tabla === 'Sensores') props_().deleteProperty('SENSOR_' + f.ID);
    cambiar_(t, f, { Estado: 'Archivado' });
    return { ok: true };
  });
}

/* ---------- fotos ---------- */

function raiz_() {
  const id = props_().getProperty('RAIZ_ID');
  if (id) return DriveApp.getFolderById(id);
  const p = DriveApp.getFileById(SpreadsheetApp.getActive().getId()).getParents();
  if (!p.hasNext()) throw new Error('Falta RAIZ_ID en las Propiedades del script');
  const f = p.next(); props_().setProperty('RAIZ_ID', f.getId());
  return f;
}
function subcarpeta_(padre, nombre) { const i = padre.getFoldersByName(nombre); return i.hasNext() ? i.next() : padre.createFolder(nombre); }
function carpetaFotos_() {
  const id = props_().getProperty('FOTOS_ID');
  if (id) return DriveApp.getFolderById(id);
  const f = subcarpeta_(raiz_(), 'Registro fotográfico'); props_().setProperty('FOTOS_ID', f.getId());
  return f;
}
function carpetas_() {
  const cache = CacheService.getScriptCache(), g = cache.get('carpetas');
  if (g) return JSON.parse(g);
  const l = [], i = carpetaFotos_().getFolders();
  while (i.hasNext()) { const f = i.next(); l.push({ nombre: f.getName(), id: f.getId() }); }
  l.sort(function (a, b) { return a.nombre < b.nombre ? -1 : 1; });
  cache.put('carpetas', JSON.stringify(l), 600);
  return l;
}
function nombreCarpeta_(n) {
  n = String(n || '').trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,39}$/u.test(n)) throw new Error('Nombre de carpeta inválido');
  return n;
}
function carpeta_(nombre) {
  nombre = nombreCarpeta_(nombre);
  const c = carpetas_().filter(function (x) { return sinTildes_(x.nombre) === sinTildes_(nombre); })[0];
  if (c) return { nombre: c.nombre, f: DriveApp.getFolderById(c.id) };
  const f = subcarpeta_(carpetaFotos_(), nombre);
  CacheService.getScriptCache().remove('carpetas');
  return { nombre: nombre, f: f };
}
function accionCarpetaCrear_(d) { return conLock_(function () { return { ok: true, carpeta: carpeta_(d.nombre).nombre }; }); }

function jpegDe_(b64, max) {
  const s = String(b64 || '').replace(/^data:image\/jpeg;base64,/, '');
  if (!s || s.length > max * 1.37) throw new Error('La foto es demasiado grande');
  let bytes;
  try { bytes = Utilities.base64Decode(s); } catch (e) { throw new Error('La foto está dañada'); }
  return limpiarJpeg(bytes);
}
/** Si un intento anterior alcanzó a crear el archivo, lo reutiliza. */
function archivoUnico_(carpeta, nombre, bytes) {
  const i = carpeta.getFilesByName(nombre);
  return i.hasNext() ? i.next() : carpeta.createFile(Utilities.newBlob(bytes, 'image/jpeg', nombre));
}
function accionFotoSubir_(d) {
  const id = idValido_(d.id), quien = persona_(d.quien);
  const grande = jpegDe_(d.grande, 4e6), mini = jpegDe_(d.mini, 4e5);
  const fecha = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(String(d.fecha)) ? String(d.fecha) : ahora_();
  return conLock_(function () {
    const t = tabla_('Fotos');
    if (t.buscar(id)) return { ok: true, duplicado: true };
    const c = carpeta_(d.carpeta), nombre = fecha.slice(0, 10) + '_' + id + '.jpg';
    const g = archivoUnico_(c.f, nombre, grande), m = archivoUnico_(subcarpeta_(raiz_(), 'Miniaturas El Jaragual'), nombre, mini);
    agregar_(t, [{ ID: id, Carpeta: c.nombre, 'ID en Drive': g.getId(), 'ID miniatura': m.getId(), 'Fecha de la foto': fecha, 'Subida por': quien,
      Sistema: String(d.sistema || '').slice(0, 64), 'Descripción': String(d.descripcion || '').slice(0, 300) }]);
    return { ok: true };
  });
}

/** Entrega imágenes con el PIN. De las que pusieron directo en Drive nunca sale el original. */
function accionFotoVer_(d) {
  const ids = (Array.isArray(d.ids) ? d.ids : []).slice(0, d.tam === 'grande' ? 3 : 12).map(String), t = tabla_('Fotos'), r = {};
  ids.forEach(function (id) {
    const f = t.buscar(id);
    if (!f || f.Estado === 'Archivado') { r[id] = ''; return; }
    try {
      const bytes = d.tam !== 'grande' || id.indexOf('v-') === 0 ? limpiarJpeg(DriveApp.getFileById(f['ID miniatura']).getBlob().getBytes())
        : id.indexOf('drv-') === 0 ? vista_(f['ID en Drive'], 1600).bytes : limpiarJpeg(DriveApp.getFileById(f['ID en Drive']).getBlob().getBytes());
      r[id] = Utilities.base64Encode(bytes);
    } catch (e) { console.error(e); r[id] = ''; }
  });
  return { ok: true, fotos: r };
}

/* ---------- videos ----------
   Llegan por partes: Drive guarda lo que va y VIDEO_<id> (Propiedades del script) recuerda por dónde sigue.
   El ID empieza por "v-", y así se distinguen de las fotos en la misma pestaña. */
const VIDEO_MAX = 209715200, VIDEO_VER = 4194304, VIDEO_TIPOS = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/3gpp': '3gp' };

function accionVideoSubir_(d) {
  const id = idValido_(d.id), quien = persona_(d.quien), tam = Number(d.tam), desde = Number(d.desde), ext = VIDEO_TIPOS[String(d.tipo)];
  if (id.indexOf('v-') !== 0 || !ext) throw new Error('Ese tipo de video no se puede subir');
  if (!(tam > 0 && tam <= VIDEO_MAX && tam % 1 === 0)) throw new Error('El video es demasiado grande');
  if (tabla_('Fotos').buscar(id)) return { ok: true, listo: true, duplicado: true };
  const fecha = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(String(d.fecha)) ? String(d.fecha) : ahora_(), nombre = fecha.slice(0, 10) + '_' + id;
  const p = props_(), k = 'VIDEO_' + id, mini = d.mini ? jpegDe_(d.mini, 4e5) : null;
  let s = JSON.parse(p.getProperty(k) || 'null');
  if (!s) {
    olvidarVideos_();
    const c = conLock_(function () { return carpeta_(d.carpeta); });
    s = { uri: abrirVideo_(c.f.getId(), nombre + '.' + ext, d.tipo, tam), carpeta: c.nombre, tam: tam, desde: 0, t: Date.now() };
    p.setProperty(k, JSON.stringify(s));
  }
  if (s.tam !== tam) throw new Error('El video cambió mientras subía');
  if (!s.archivo && d.parte) {
    if (desde !== s.desde) return { ok: true, sigue: s.desde };
    let bytes; try { bytes = Utilities.base64Decode(String(d.parte)); } catch (e) { throw new Error('El video llegó dañado'); }
    const fin = desde + bytes.length;
    if (!bytes.length || fin > tam || (fin < tam && bytes.length % 262144)) throw new Error('El video llegó dañado');
    if (!desde && ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].indexOf(String.fromCharCode.apply(null, bytes.slice(4, 8))) < 0) throw new Error('El archivo no es un video válido');
    let r = pedirVideo_(s.uri, 'bytes ' + desde + '-' + (fin - 1) + '/' + tam, bytes, d.tipo);
    if (!r) r = pedirVideo_(s.uri, 'bytes */' + tam); // no quedó claro: se le pregunta a Drive por dónde va
    if (!r) throw new Error('Drive no recibió esa parte. Se intenta otra vez.');
    if (r.perdido) { p.deleteProperty(k); return { ok: true, sigue: 0 }; }
    s.desde = r.desde; if (r.archivo) s.archivo = r.archivo;
    p.setProperty(k, JSON.stringify(s));
  }
  if (!s.archivo || !mini) return { ok: true, sigue: s.archivo ? tam : s.desde };
  return conLock_(function () {
    const t = tabla_('Fotos');
    if (!t.buscar(id)) {
      const m = archivoUnico_(subcarpeta_(raiz_(), 'Miniaturas El Jaragual'), nombre + '.jpg', mini);
      agregar_(t, [{ ID: id, Carpeta: s.carpeta, 'ID en Drive': s.archivo, 'ID miniatura': m.getId(), 'Fecha de la foto': fecha, 'Subida por': quien,
        Sistema: String(d.sistema || '').slice(0, 64), 'Descripción': String(d.descripcion || '').slice(0, 300) }]);
    }
    p.deleteProperty(k);
    return { ok: true, listo: true };
  });
}
function abrirVideo_(carpeta, nombre, tipo, tam) {
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', { method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': tipo, 'X-Upload-Content-Length': String(tam) }, payload: JSON.stringify({ name: nombre, parents: [carpeta], mimeType: tipo }) });
  const h = r.getHeaders(), uri = h.Location || h.location;
  if (r.getResponseCode() !== 200 || !uri) throw new Error('Drive no dejó empezar el video (' + r.getResponseCode() + ')');
  return uri;
}
/** Manda una parte (o pregunta por dónde va). Devuelve {desde, archivo}, {perdido} o null si no se sabe. */
function pedirVideo_(uri, rango, bytes, tipo) {
  const op = { method: 'put', headers: { 'Content-Range': rango }, muteHttpExceptions: true, followRedirects: false };
  if (bytes) { op.payload = bytes; op.contentType = tipo; }
  let r; try { r = UrlFetchApp.fetch(uri, op); } catch (e) { return null; }
  const c = r.getResponseCode(), h = r.getHeaders();
  if (c === 200 || c === 201) return { archivo: JSON.parse(r.getContentText()).id, desde: Number(rango.split('/')[1]) };
  if (c === 308) { const m = String(h.Range || h.range || '').match(/-(\d+)$/); return { desde: m ? Number(m[1]) + 1 : 0 }; }
  return c === 404 || c === 410 ? { perdido: true } : null;
}
/** Los que quedaron a medias: Drive los borra solo a la semana. */
function olvidarVideos_() {
  const p = props_(), l = p.getProperties();
  Object.keys(l).forEach(function (k) { if (k.indexOf('VIDEO_') === 0) { let s = {}; try { s = JSON.parse(l[k]); } catch (e) { /* se borra */ } if (!(Date.now() - s.t < 6048e5)) p.deleteProperty(k); } });
}
/** Entrega un pedazo del video con el PIN, sin enlaces públicos. */
function accionVideoVer_(d) {
  const f = tabla_('Fotos').buscar(String(d.id)), desde = Math.max(0, Math.floor(Number(d.desde) || 0));
  if (!f || f.Estado || f.ID.indexOf('v-') !== 0) throw new Error('Ese video ya no está');
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f['ID en Drive']) + '?alt=media&supportsAllDrives=true',
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + desde + '-' + (desde + VIDEO_VER - 1) }, muteHttpExceptions: true });
  const h = r.getHeaders(), m = String(h['Content-Range'] || h['content-range'] || '').match(/\/(\d+)$/);
  if (r.getResponseCode() !== 206 || !m) throw new Error('No se pudo traer el video');
  return { ok: true, tam: Number(m[1]), paso: VIDEO_VER, parte: Utilities.base64Encode(r.getContent()) };
}

/** Vista que genera Google (sirve para HEIC, PNG y JPEG). No pide la ubicación a Drive y además limpia el JPEG. */
function vista_(id, tam) {
  const op = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=thumbnailLink,imageMediaMetadata/time&supportsAllDrives=true', op);
  const m = JSON.parse(r.getContentText() || '{}');
  if (!m.thumbnailLink) throw new Error('Drive todavía no tiene vista de esa foto (' + r.getResponseCode() + ')');
  const img = UrlFetchApp.fetch(m.thumbnailLink.replace(/=s\d+[^=]*$/, '=s' + tam), op);
  if (img.getResponseCode() !== 200) throw new Error('No se pudo bajar la vista');
  let b = img.getBlob();
  if (b.getContentType() !== 'image/jpeg') b = b.getAs('image/jpeg');
  const f = String((m.imageMediaMetadata || {}).time || '').match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}:\d{2})/);
  return { bytes: limpiarJpeg(b.getBytes()), fecha: f ? f[1] + '-' + f[2] + '-' + f[3] + ' ' + f[4] : '' };
}

/** Encuentra las fotos que alguien puso directo en Drive y les hace la miniatura.
 *  Corre cada hora, con tope de 3 minutos (la cuenta gratuita da 90 minutos diarios). */
function revisarFotos() {
  const inicio = Date.now(), t = tabla_('Fotos'), conocidas = {}, vistas = {}, nuevas = [];
  t.filas.forEach(function (f) { conocidas[f['ID en Drive']] = f; });
  const raiz = carpetaFotos_(), lista = [{ nombre: 'Sin carpeta', f: raiz }];
  const c = raiz.getFolders(); while (c.hasNext()) { const f = c.next(); lista.push({ nombre: f.getName(), f: f }); }
  const mover = [];
  let completo = true;
  for (let i = 0; i < lista.length && completo; i++) {
    const a = lista[i].f.getFiles();
    while (a.hasNext()) {
      if (Date.now() - inicio > 180000) { completo = false; break; }
      const f = a.next(), id = f.getId(), ya = conocidas[id];
      if (f.isTrashed()) continue;
      if (ya) { vistas[id] = 1; if (ya.Estado === 'Falta en Drive' || (ya.Estado !== 'Archivado' && ya.Carpeta !== lista[i].nombre)) mover.push([ya.ID, lista[i].nombre]); continue; }
      if (String(f.getMimeType()).indexOf('image/') !== 0 || /_(f-[A-Za-z0-9-]+)\.jpg$/.test(f.getName())) continue; // lo segundo: una subida de la app a medio registrar
      try {
        const v = vista_(id, 400);
        nuevas.push({ id: id, carpeta: lista[i].nombre, bytes: v.bytes, fecha: v.fecha || Utilities.formatDate(f.getDateCreated(), CFG.ZONA, 'yyyy-MM-dd HH:mm') });
      } catch (e) { console.warn(f.getName() + ': ' + e.message); } // Drive demora en hacer la vista: queda para la próxima hora
    }
  }
  conLock_(function () {
    const h = tabla_('Fotos'), minis = subcarpeta_(raiz_(), 'Miniaturas El Jaragual'), filas = [];
    nuevas.forEach(function (n) {
      if (h.buscar('drv-' + n.id)) return;
      const m = archivoUnico_(minis, 'drv_' + n.id + '.jpg', n.bytes);
      filas.push({ ID: 'drv-' + n.id, Carpeta: n.carpeta, 'ID en Drive': n.id, 'ID miniatura': m.getId(), 'Fecha de la foto': n.fecha, 'Subida por': 'Drive' });
    });
    mover.forEach(function (m) { const f = h.buscar(m[0]); if (f) cambiar_(h, f, { Carpeta: m[1], Estado: '' }); });
    if (completo) t.filas.forEach(function (f) { if (!f.Estado && !vistas[f['ID en Drive']]) { const x = h.buscar(f.ID); if (x) cambiar_(h, x, { Estado: 'Falta en Drive' }); } });
    agregar_(h, filas);
  });
  return nuevas.length + ' fotos nuevas';
}

/* ---------- sensores ---------- */

function claveNueva_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); }
function hash_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
/** La clave se entrega una sola vez; aquí solo queda su hash. */
function ponerClave_(id) { const c = claveNueva_(), sal = Utilities.getUuid(); props_().setProperty('SENSOR_' + id, sal + ':' + hash_(sal + c)); return c; }

function canales_(texto) {
  return String(texto || '').split('\n').map(function (l) { const p = l.split('|').map(function (x) { return x.trim(); }); return { n: p[0], u: p[1] || '', p: p[2] || '' }; })
    .filter(function (c) { return /^[A-Za-z0-9_]{1,30}$/.test(c.n); });
}
function accionSensorCrear_(d) {
  const id = idValido_(d.id), s = d.sensor || {}, nombre = nombreCarpeta_(s.Nombre), equipo = String(s.Equipo);
  if (['wifi', 'memoria'].indexOf(equipo) < 0) throw new Error('Equipo desconocido');
  const cs = canales_(s.Canales), min = num_(s['Cada cuántos min']);
  if (!cs.length || cs.length > 8) throw new Error('Pon entre 1 y 8 canales');
  if (min === '' || min < 1 || min > 1440) throw new Error('El intervalo va de 1 a 1.440 minutos');
  return conLock_(function () {
    const t = tabla_('Sensores');
    if (!t.buscar(id)) agregar_(t, [{ ID: id, Nombre: nombre, Sistema: String(s.Sistema || '').slice(0, 64), Equipo: equipo,
      Canales: cs.map(function (c) { return [c.n, c.u, c.p].join(' | '); }).join('\n'), 'Cada cuántos min': String(min) }]);
    return { ok: true, clave: equipo === 'wifi' ? ponerClave_(id) : '' };
  });
}
function sensor_(id) { const s = tabla_('Sensores').buscar(String(id || '')); if (!s || s.Estado === 'Archivado') throw new Error('Ese sensor no existe'); return s; }
function accionSensorClave_(d) {
  const s = sensor_(d.sensor);
  if (d.anular) { props_().deleteProperty('SENSOR_' + s.ID); return { ok: true, anulada: true }; }
  return { ok: true, clave: ponerClave_(s.ID) };
}

/** Lo único que puede hacer un equipo con su clave: escribir lecturas de ese sensor. No usa el PIN. */
function accionLectura_(d) {
  const id = String(d.sensor || '').slice(0, 64), cache = CacheService.getScriptCache();
  const fallos = +(cache.get('fs_' + id) || 0), guardada = props_().getProperty('SENSOR_' + id);
  if (fallos >= 20) return { ok: false, error: 'Demasiados intentos' };
  const p = String(guardada || ':').split(':');
  if (!guardada || !iguales_(hash_(p[0] + String(d.clave || '')), p.slice(1).join(':'))) { cache.put('fs_' + id, String(fallos + 1), 600); return { ok: false, error: 'Clave de sensor inválida' }; }
  const usos = +(cache.get('us_' + id) || 0);
  if (usos >= 30) return { ok: false, error: 'Demasiadas lecturas seguidas', espera: 600 };
  cache.put('us_' + id, String(usos + 1), 600);
  const s = sensor_(id), cs = canales_(s.Canales), filas = Array.isArray(d.lecturas) ? d.lecturas : [];
  if (!filas.length || filas.length > 200) return { ok: false, error: 'Manda entre 1 y 200 lecturas' };
  const lista = [];
  filas.forEach(function (l) {
    const t = l && l.t ? fechaHora_(l.t) : ahora_() + ':00';
    if (!t) return;
    cs.forEach(function (c) { const v = l.v && l.v[c.n]; if (v !== undefined && v !== null) lista.push({ s: id, t: t, c: c.n, v: num_(v), marca: '' }); });
  });
  return guardarLecturas_(s, lista);
}

function fechaHora_(t) {
  const m = String(t || '').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2})?$/);
  if (!m || !normFecha(m[1]) || m[1] < '2020-01-01' || +m[2].slice(0, 2) > 23 || +m[2].slice(3) > 59) return '';
  const manana = Utilities.formatDate(new Date(Date.now() + 86400000), CFG.ZONA, 'yyyy-MM-dd');
  return m[1] > manana ? '' : m[1] + ' ' + m[2] + (m[3] || ':00');
}

/** Un bloque del archivo de la microSD: lecturas [[fecha, canal, valor]], marcas [fecha]. */
function accionLecturasSubir_(d) {
  const s = sensor_(d.sensor), cs = canales_(s.Canales).map(function (c) { return c.n; });
  const l = Array.isArray(d.lecturas) ? d.lecturas : [], m = Array.isArray(d.marcas) ? d.marcas : [];
  if (l.length > 3000 || m.length > 500) throw new Error('Bloque demasiado grande');
  const lista = [];
  let malas = 0;
  l.forEach(function (x) { const t = fechaHora_(x[0]); if (!t || cs.indexOf(x[1]) < 0) { malas++; return; } lista.push({ s: s.ID, t: t, c: x[1], v: num_(x[2]), marca: '' }); });
  m.forEach(function (x) { const t = fechaHora_(x); if (t) lista.push({ s: s.ID, t: t, c: '', v: '', marca: 'REINICIO' }); });
  const r = guardarLecturas_(s, lista, +d.raras || 0);
  r.descartadas += malas;
  return r;
}

function archivoLecturas_(anio, crear) {
  const k = 'LECTURAS_' + anio, nombre = 'Lecturas El Jaragual ' + anio, id = props_().getProperty(k);
  if (id) return SpreadsheetApp.openById(id);
  const i = raiz_().getFilesByName(nombre);
  let ss;
  if (i.hasNext()) ss = SpreadsheetApp.openById(i.next().getId());
  else {
    if (!crear) return null;
    ss = SpreadsheetApp.create(nombre);
    DriveApp.getFileById(ss.getId()).moveTo(raiz_());
    const h = ss.getSheets()[0].setName(LECT.HOJA), r = ss.insertSheet(LECT.RESUMEN);
    h.getRange(1, 1, 1, 5).setValues([LECT.ENC]).setFontWeight('bold'); h.setFrozenRows(1);
    r.getRange(1, 1, 1, 7).setValues([LECT.ENC_R]).setFontWeight('bold'); r.setFrozenRows(1);
  }
  props_().setProperty(k, ss.getId());
  return ss;
}
function bloque_(h, filas, textos) {
  if (!filas.length) return;
  const f = h.getLastRow() + 1;
  if (f + filas.length - 1 > h.getMaxRows()) h.insertRowsAfter(h.getMaxRows(), filas.length + 500);
  h.getRange(f, 1, filas.length, textos).setNumberFormat('@'); // la fecha se queda como texto
  h.getRange(f, 1, filas.length, filas[0].length).setValues(filas);
}

function guardarLecturas_(sensor, lista, raras) {
  return conLock_(function () {
    const total = { ok: true, guardadas: 0, repetidas: 0, descartadas: 0 }, anios = {}, kUlt = 'ULT_' + sensor.ID;
    let ult = props_().getProperty(kUlt) || '';
    lista.forEach(function (x) { (anios[x.t.slice(0, 4)] = anios[x.t.slice(0, 4)] || []).push(x); });
    Object.keys(anios).forEach(function (a) {
      const ss = archivoLecturas_(a, true), h = ss.getSheetByName(LECT.HOJA), n = h.getLastRow() - 1, ya = {};
      // si todo es posterior a la última lectura no puede haber repetidas: no hace falta leer el año
      if (n > 0 && anios[a].some(function (x) { return x.t <= ult; })) h.getRange(2, 1, n, 3).getValues().forEach(function (r) { if (r[0] === sensor.ID) ya[r[0] + '|' + r[1] + '|' + r[2]] = 1; });
      const r = lecturasNuevas(ya, anios[a]);
      total.guardadas += r.nuevas.length; total.repetidas += r.repetidas; total.descartadas += r.descartadas;
      if (!r.nuevas.length) return;
      bloque_(h, r.nuevas.map(function (x) { return [x.s, x.t, x.c, x.v, x.marca]; }), 3);
      actualizarResumen_(ss, r.nuevas);
    });
    lista.forEach(function (x) { if (!x.marca && x.t > ult) ult = x.t; });
    if (ult) props_().setProperty(kUlt, ult);
    const t = tabla_('Sensores'), f = t.buscar(sensor.ID), malas = total.descartadas + (raras || 0);
    if (f && ult) cambiar_(t, f, { 'Última señal': ult, Estado: malas > Math.max(2, lista.length * 0.2) ? 'raras' : '' });
    return total;
  });
}
function actualizarResumen_(ss, nuevas) {
  const h = ss.getSheetByName(LECT.RESUMEN), n = h.getLastRow() - 1, v = n > 0 ? h.getRange(2, 1, n, 7).getValues() : [];
  const res = {}, fila = {};
  v.forEach(function (r, i) { const k = r[0] + '|' + r[1] + '|' + r[2]; res[k] = { min: +r[3], prom: +r[4], max: +r[5], n: +r[6] }; fila[k] = i; });
  const agregar = [];
  let desde = Infinity, hasta = -1;
  sumarResumen(res, nuevas).forEach(function (k) {
    const p = k.split('|'), x = res[k], f = [p[0], p[1], p[2], x.min, Math.round(x.prom * 1000) / 1000, x.max, x.n];
    if (fila[k] === undefined) agregar.push(f); else { v[fila[k]] = f; desde = Math.min(desde, fila[k]); hasta = Math.max(hasta, fila[k]); }
  });
  if (hasta >= 0) h.getRange(desde + 2, 1, hasta - desde + 1, 7).setValues(v.slice(desde, hasta + 1));
  bloque_(h, agregar, 3);
}
/** Por si el resumen queda corrido: lo vuelve a calcular desde las lecturas. */
function rehacerResumen(anio) {
  const ss = archivoLecturas_(String(anio || hoy_().slice(0, 4)), false);
  if (!ss) return 'No hay lecturas';
  return conLock_(function () {
    const h = ss.getSheetByName(LECT.HOJA), r = ss.getSheetByName(LECT.RESUMEN), n = h.getLastRow() - 1;
    if (r.getLastRow() > 1) r.getRange(2, 1, r.getLastRow() - 1, 7).clearContent();
    if (n > 0) actualizarResumen_(ss, h.getRange(2, 1, n, 5).getValues().map(function (x) { return { s: x[0], t: String(x[1]), c: String(x[2]), v: +x[3], marca: String(x[4] || '') }; }));
    return 'Listo';
  });
}

/** vista: semana (cada lectura) · mes y anio (resumen por día). Termina en la última lectura del sensor. */
function accionLecturas_(d) {
  const s = sensor_(d.sensor), fin = s['Última señal'].slice(0, 10), dias = { semana: 7, mes: 31, anio: 366 }[d.vista];
  if (!dias) throw new Error('Vista desconocida');
  if (!fin) return { ok: true, puntos: [], marcas: [] };
  const desde = new Date(Date.parse(fin + 'T12:00:00Z') - (dias - 1) * 86400000).toISOString().slice(0, 10), puntos = [], marcas = [];
  for (let a = +desde.slice(0, 4); a <= +fin.slice(0, 4); a++) {
    const ss = archivoLecturas_(String(a), false);
    if (!ss) continue;
    const semana = d.vista === 'semana', h = ss.getSheetByName(semana ? LECT.HOJA : LECT.RESUMEN), n = h.getLastRow() - 1;
    if (n < 1) continue;
    h.getRange(2, 1, n, semana ? 5 : 7).getValues().forEach(function (r) {
      const t = String(r[1]);
      if (r[0] !== s.ID || t.slice(0, 10) < desde || t.slice(0, 10) > fin) return;
      if (!semana) puntos.push([t, String(r[2]), r[4], r[3], r[5]]);
      else if (r[4]) marcas.push(t); else puntos.push([t, String(r[2]), r[3]]);
    });
  }
  puntos.sort(function (x, y) { return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0; });
  return { ok: true, desde: desde, hasta: fin, puntos: puntos, marcas: marcas };
}

/* ---------- programación de los equipos ---------- */

function carpetaPrograma_(s) { return subcarpeta_(subcarpeta_(raiz_(), 'Sensores'), s.Nombre); }
function accionProgramaGuardar_(d) {
  const s = sensor_(d.sensor), quien = persona_(d.quien), id = idValido_(d.id), texto = String(d.texto || '');
  if (texto.trim().length < 20 || texto.length > 200000) throw new Error('El programa está vacío o es demasiado grande');
  if (pareceSecreto(texto)) throw new Error('Ese código lleva una clave adentro. Pásala a secretos.h y vuelve a pegarlo.');
  return conLock_(function () {
    const c = carpetaPrograma_(s), i = c.getFiles();
    while (i.hasNext()) if (i.next().getName().indexOf(id + '.ino') > 0) return { ok: true, duplicado: true };
    c.createFile(ahora_().replace(' ', '_').replace(':', '') + '_' + quien + '_' + id + '.ino', texto, 'text/plain');
    return { ok: true };
  });
}
function accionProgramaVersiones_(d) {
  const i = carpetaPrograma_(sensor_(d.sensor)).getFiles(), l = [];
  while (i.hasNext()) {
    const f = i.next(), p = f.getName().match(/^(\d{4}-\d{2}-\d{2})_(\d{2})(\d{2})_([^_]+)_/);
    l.push({ id: f.getId(), fecha: p ? p[1] + ' ' + p[2] + ':' + p[3] : Utilities.formatDate(f.getDateCreated(), CFG.ZONA, 'yyyy-MM-dd HH:mm'), quien: p ? p[4] : '' });
  }
  l.sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
  return { ok: true, versiones: l };
}
function accionProgramaLeer_(d) {
  const i = carpetaPrograma_(sensor_(d.sensor)).getFiles();
  while (i.hasNext()) { const f = i.next(); if (f.getId() === d.archivo) return { ok: true, texto: f.getBlob().getDataAsString('UTF-8') }; }
  throw new Error('Esa versión ya no está');
}

/* ---------- clima y novedades ---------- */

/** Open-Meteo (CC BY 4.0). Se guarda 3 horas; si falla, devuelve lo último con su fecha. */
function accionPronostico_() {
  const cache = CacheService.getScriptCache(), g = cache.get('pronostico');
  if (g) return JSON.parse(g);
  const lat = num_(props_().getProperty('FINCA_LAT')), lon = num_(props_().getProperty('FINCA_LON'));
  if (lat === '' || lon === '') return { ok: true, falta: 'Faltan FINCA_LAT y FINCA_LON en las Propiedades del script', dias: [] };
  try {
    const r = UrlFetchApp.fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=America%2FBogota&forecast_days=7', { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('HTTP ' + r.getResponseCode());
    const x = JSON.parse(r.getContentText()).daily;
    const o = { ok: true, actualizado: ahora_(), dias: x.time.map(function (t, i) { return { d: t, max: x.temperature_2m_max[i], min: x.temperature_2m_min[i], mm: x.precipitation_sum[i], prob: x.precipitation_probability_max[i] }; }) };
    cache.put('pronostico', JSON.stringify(o), 10800); props_().setProperty('PRONOSTICO', JSON.stringify(o));
    return o;
  } catch (e) {
    console.warn(e);
    const v = props_().getProperty('PRONOSTICO');
    return v ? JSON.parse(v) : { ok: true, dias: [], falta: 'El pronóstico no respondió' };
  }
}

function enlaceSeguro_(u) { u = String(u || '').trim(); return /^https:\/\/[^\s"'<>]+$/.test(u) && u.length < 600 ? u : ''; }
/** Lo que trae el computador entra siempre como "por aprobar". */
function accionNovedadesSubir_(d) {
  const c = function (v, n) { return String(v === null || v === undefined ? '' : v).trim().slice(0, n); };
  return conLock_(function () {
    const t = tabla_('Novedades'), k = tabla_('Clima');
    const nov = (d.novedades || []).slice(0, 3).map(function (n) {
      return { ID: 'nov-' + hash_(c(n.enlace, 600)).replace(/[^A-Za-z0-9]/g, '').slice(0, 20), 'Fecha': c(n.fecha, 40), 'Origen': c(n.origen, 120), 'Título': c(n.titulo, 160), 'Resumen': c(n.resumen, 700),
        'En la finca': c(n.en_la_finca, 700), 'Enlace': enlaceSeguro_(n.enlace), 'Tipo': c(n.tipo, 40), 'Estado': 'por aprobar' };
    }).filter(function (n) { return n.Enlace && n['Título'] && !t.buscar(n.ID); });
    const cli = (d.clima || []).slice(0, 6).map(function (m) {
      return { 'Mes': c(m.mes, 7), 'Titular': c(m.titular, 80), 'Lluvia mín %': String(num_(m.lluvia_min)), 'Lluvia máx %': String(num_(m.lluvia_max)), 'Temperatura': c(m.temperatura, 60),
        'Recomendaciones': (Array.isArray(m.recomendaciones) ? m.recomendaciones : []).slice(0, 4).map(function (x) { return c(x, 300); }).join('\n'),
        'Fuente': c(m.fuente, 160), 'Enlace': enlaceSeguro_(m.enlace), 'Fecha del informe': normFecha(m.fecha_informe), 'Estado': 'por aprobar' };
    }).filter(function (m) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(m.Mes) && m.Enlace && m['Fecha del informe'] && !k.filas.some(function (f) { return f.Mes === m.Mes && f['Fecha del informe'] === m['Fecha del informe']; }); });
    agregar_(t, nov); agregar_(k, cli);
    return { ok: true, novedades: nov.length, clima: cli.length };
  });
}
function accionPorAprobar_() {
  const f = function (n) { return tabla_(n).filas.filter(function (x) { return x.Estado === 'por aprobar'; }).map(sinFila_); };
  return { ok: true, Novedades: f('Novedades'), Clima: f('Clima'), Hallazgos: f('Hallazgos'), Consultas: f('Consultas') };
}
function accionDecidir_(d) {
  if (['aprobada', 'descartada'].indexOf(d.estado) < 0) throw new Error('Decisión inválida');
  return conLock_(function () {
    const clima = d.tabla === 'Clima', nombre = ['Clima', 'Hallazgos', 'Consultas'].indexOf(d.tabla) >= 0 ? d.tabla : 'Novedades', t = tabla_(nombre);
    const f = t.filas.filter(function (x) { return clima ? x.Mes + '|' + x['Fecha del informe'] === d.id : x.ID === d.id; })[0];
    if (!f) throw new Error('Ya no está');
    if (nombre === 'Consultas' && ['por aprobar', 'aprobada', 'descartada'].indexOf(f.Estado) < 0) throw new Error('Esa pregunta todavía no tiene respuesta');
    cambiar_(t, f, nombre === 'Hallazgos' ? { Estado: d.estado === 'aprobada' ? 'aprobado' : 'descartado', Motivo: String(d.motivo || '').trim().slice(0, 300) } : { Estado: d.estado });
    if (d.tarea && !clima && d.estado === 'aprobada') {
      const k = tabla_('Tareas'), id = 't-' + f.ID;
      if (!k.buscar(id)) agregar_(k, [{ ID: id, 'Título': String(d.tarea).slice(0, 160), 'Por qué': String(f['Título'] || f['Qué vio'] || f.Pregunta || '').slice(0, 400), 'Sistema': f.Sistema || '', 'Estado': 'Pendiente', 'Creada por': 'Carlos', 'Fecha': hoy_() }]);
    }
    return { ok: true };
  });
}

/* ---------- Claude: preguntas, hallazgos y conclusiones ----------
   El programa del computador pide aquí el trabajo y deja aquí la respuesta. Nada de esto
   cambia registros, medidas, fotos ni metas: solo escribe en Consultas, Hallazgos, Conclusiones y Uso. */

const IA = { TIPOS: ['error', 'contradicción', 'falta un dato', 'sugerencia'], SEGURIDAD: ['alta', 'media', 'baja'], USOS: ['revisión', 'pregunta', 'búsqueda', 'novedades', 'clima'] };
function iaEspera_(x) { return x.Estado === 'en espera' || x.Estado === 'trabajando'; }
function iaTexto_(v, n) { return String(v === null || v === undefined ? '' : v).trim().slice(0, n); }
function iaTopes_() {
  const n = function (k, def) { const v = num_(props_().getProperty(k)); return v === '' ? def : v; };
  return { revisiones: n('IA_TOPE_REV', 1), preguntas: n('IA_TOPE_PREG', 10) };
}
function accionIaTopes_(d) {
  const r = num_(d.revisiones), p = num_(d.preguntas), mal = function (v, max) { return v === '' || v < 0 || v > max || v % 1; };
  if (mal(r, 5)) throw new Error('Las revisiones van de 0 a 5 por día');
  if (mal(p, 50)) throw new Error('Las preguntas van de 0 a 50 por día');
  props_().setProperties({ IA_TOPE_REV: String(r), IA_TOPE_PREG: String(p) });
  return { ok: true, topes: iaTopes_() };
}
/** Preguntas lanzadas hoy. Va aparte de la pestaña: borrar una fila no devuelve cupo. */
function iaHoy_() { const p = String(props_().getProperty('IA_DIA') || '').split('|'); return p[0] === hoy_() ? +p[1] || 0 : 0; }

/** Deja una pregunta en espera. Con {reintentar: id} vuelve a poner una que falló. */
function accionIaPreguntar_(d) {
  return conLock_(function () {
    const t = tabla_('Consultas'), topes = iaTopes_(), hoy = iaHoy_();
    const cupo = function () {
      if (!topes.preguntas) throw new Error('Las preguntas a Claude están apagadas en Ajustes');
      if (hoy >= topes.preguntas) throw new Error('Ya van ' + hoy + ' preguntas hoy, que es el tope. Mañana se puede otra vez, o cámbialo en Ajustes.');
      props_().setProperty('IA_DIA', hoy_() + '|' + (hoy + 1));
    };
    if (d.reintentar) {
      const v = t.buscar(String(d.reintentar));
      if (!v || v.Estado !== 'falló') throw new Error('Esa pregunta ya no está por reintentar');
      cupo(); cambiar_(t, v, { Estado: 'en espera', Respuesta: '', Terminada: '' });
      return { ok: true, id: v.ID };
    }
    const id = idValido_(d.id), texto = iaTexto_(d.pregunta, 2000);
    if (texto.length < 4) throw new Error('Escribe la pregunta');
    if (t.buscar(id)) return { ok: true, id: id, duplicada: true };
    const f = { ID: id, 'Fecha': ahora_(), 'Pantalla': iaTexto_(d.pantalla, 60), 'Sistema': iaTexto_(d.sistema, 64), 'Pregunta': texto, 'Estado': 'en espera' };
    const igual = t.filas.filter(function (x) { return iaEspera_(x) && x.Pantalla === f.Pantalla && x.Sistema === f.Sistema && sinTildes_(x.Pregunta) === sinTildes_(texto); })[0];
    if (igual) return { ok: true, id: igual.ID, duplicada: true };
    cupo(); agregar_(t, [f]);
    return { ok: true, id: id };
  });
}

/** Lo que ve Carlos: sus preguntas con su estado, el computador, los topes y el consumo del mes. */
function accionIaVer_() {
  const mes = hoy_().slice(0, 7), uso = {}, h = SpreadsheetApp.getActive().getSheetByName(CFG.USO), n = h ? h.getLastRow() - 1 : 0;
  if (n > 0) h.getRange(2, 1, n, 7).getValues().forEach(function (r) {
    if (celda_(r[0]).slice(0, 7) !== mes) return;
    const u = uso[r[1]] = uso[r[1]] || { tipo: String(r[1]), llamadas: 0, entrada: 0, salida: 0 };
    u.llamadas++; u.entrada += num_(r[3]) || 0; u.salida += num_(r[4]) || 0;
  });
  const latido = +(props_().getProperty('IA_LATIDO') || 0);
  return { ok: true, consultas: vivas_('Consultas').filter(function (x) { return x.Estado !== 'descartada'; }).slice(-40).map(sinFila_),
    minutos: latido ? Math.max(0, Math.round((Date.now() - latido) / 60000)) : null, aviso: props_().getProperty('IA_AVISO') || '',
    topes: iaTopes_(), hoy: iaHoy_(), mes: mes, uso: Object.keys(uso).map(function (k) { return uso[k]; }) };
}

function iaLatido_(d) { props_().setProperties({ IA_LATIDO: String(Date.now()), IA_AVISO: iaTexto_(d.aviso, 300) }); }

/** La mira el computador cada 5 minutos. Con {tomar: true} entrega una sola pregunta y la marca "trabajando".
 *  Solo un programa trabaja a la vez: si al tomar hay otra "trabajando", es que se cortó, y vuelve a la fila. */
function accionIaPendientes_(d) {
  iaLatido_(d);
  const bandeja = SpreadsheetApp.getActive().getSheetByName(CFG.BANDEJA), nb = bandeja ? bandeja.getLastRow() - 1 : 0;
  const r = { ok: true, topes: iaTopes_(), relatos: nb > 0 ? bandeja.getRange(2, 7, nb, 1).getValues().filter(function (x) { return x[0] === 'pendiente'; }).length : 0 };
  if (!d.tomar) { r.esperando = tabla_('Consultas').filas.filter(iaEspera_).length; return r; }
  return conLock_(function () {
    const t = tabla_('Consultas'), l = t.filas.filter(iaEspera_);
    l.forEach(function (x) { if (x.Estado === 'trabajando') cambiar_(t, x, { Estado: 'en espera' }); });
    if (l[0]) { cambiar_(t, l[0], { Estado: 'trabajando' }); r.consulta = sinFila_(l[0]); }
    r.esperando = l.length;
    return r;
  });
}

/** Lo que Claude puede leer. Sin PIN, sin coordenadas, sin enlaces de Drive y sin nombres de quién registra. */
function accionIaContexto_() {
  const solo = function (tabla, cols, n) {
    return vivas_(tabla).slice(-n).map(function (f) { const o = {}; cols.forEach(function (c) { if (f[c]) o[c] = f[c]; }); return o; });
  };
  const desde = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10), sensores = solo('Sensores', ['ID', 'Nombre', 'Sistema', 'Canales', 'Última señal', 'Estado'], 50), dias = [], anio = +hoy_().slice(0, 4);
  if (sensores.length) [anio - 1, anio].forEach(function (a) {
    if (String(a) < desde.slice(0, 4)) return;
    const ss = archivoLecturas_(String(a), false), h = ss && ss.getSheetByName(LECT.RESUMEN), n = h ? h.getLastRow() - 1 : 0;
    if (n > 0) h.getRange(2, 1, n, 7).getValues().forEach(function (r) { if (String(r[1]) >= desde && sensores.some(function (s) { return s.ID === r[0]; })) dias.push([String(r[0]), String(r[1]), String(r[2]), r[3], r[4], r[5]]); });
  });
  let pron = [];
  try { pron = (JSON.parse(props_().getProperty('PRONOSTICO') || '{}').dias || []).filter(function (x) { return x.d >= hoy_(); }); } catch (e) { /* sin pronóstico */ }
  return { ok: true, hoy: hoy_(),
    registros: registros_().slice(0, 300).map(function (r) { return { visita: r.visita, fecha: r.fecha, hecho: r.hecho, compras: r.compras, cosecha: r.cosecha, observaciones: r.observaciones }; }),
    Sistemas: solo('Sistemas', ['ID', 'Nombre', 'Tipo', 'Desde', 'Medidas', 'Estado', 'Notas'], 60),
    Mediciones: solo('Mediciones', ['ID', 'Fecha y hora', 'Sistema', 'Medida', 'Valor', 'Unidad', 'Punto', 'Origen', 'Visita', 'Estado'], 1500),
    Cosechas: solo('Cosechas', ['ID', 'Fecha', 'Cultivo', 'Cantidad', 'Unidad', 'Visita', 'Estado'], 500),
    Cultivos: solo('Cultivos', ['ID', 'Nombre', 'Meses de referencia', 'Señales de cosecha', 'Meses anotados'], 80),
    Tareas: solo('Tareas', ['ID', 'Título', 'Por qué', 'Sistema', 'Para', 'Estado'], 200).filter(function (t) { return t.Estado !== 'Hecha'; }),
    Clima: vivas_('Clima').filter(function (c) { return c.Estado === 'aprobada'; }).slice(-6).map(function (c) { return { Mes: c.Mes, Titular: c.Titular, 'Lluvia mín %': c['Lluvia mín %'], 'Lluvia máx %': c['Lluvia máx %'], Temperatura: c.Temperatura, Recomendaciones: c.Recomendaciones }; }),
    Novedades: vivas_('Novedades').filter(function (c) { return c.Estado === 'aprobada'; }).slice(-15).map(function (c) { return { 'Título': c['Título'], 'En la finca': c['En la finca'], Origen: c.Origen }; }),
    Hallazgos: solo('Hallazgos', TABLAS.Hallazgos, 80), Conclusiones: tabla_('Conclusiones').filas.map(sinFila_),
    sensores: sensores, dias: dias, pronostico: pron };
}

/** estado: "listo" (queda por aprobar), "falló", o "en espera" si se llegó al límite del plan. */
function accionIaResultado_(d) {
  iaLatido_(d);
  return conLock_(function () {
    const t = tabla_('Consultas'), f = t.buscar(String(d.id || ''));
    if (!f || !iaEspera_(f)) return { ok: true, omitida: true };
    if (d.estado === 'en espera') { cambiar_(t, f, { Estado: 'en espera' }); return { ok: true }; }
    const bien = d.estado === 'listo' && iaTexto_(d.respuesta, 10);
    cambiar_(t, f, { Estado: !bien ? 'falló' : f.Pantalla === 'Revisión' ? 'listo' : 'por aprobar', // los hallazgos de una revisión se aprueban uno por uno
      Respuesta: iaTexto_(d.respuesta, 6000), 'Basado en': iaTexto_(d.basado, 1500), Terminada: ahora_(),
      Enlaces: (Array.isArray(d.enlaces) ? d.enlaces : []).map(enlaceSeguro_).filter(String).slice(0, 6).join('\n') });
    return { ok: true };
  });
}

function accionIaRevisionSubir_(d) {
  iaLatido_(d);
  return conLock_(function () {
    const t = tabla_('Hallazgos'), k = tabla_('Conclusiones'), s = contexto_().sistemas, sis = function (v) { return s.some(function (x) { return x.ID === v; }) ? v : ''; };
    const hal = (Array.isArray(d.hallazgos) ? d.hallazgos : []).slice(0, 3).map(function (h) {
      return { ID: 'hal-' + hash_(iaTexto_(h.que_vio, 900) + '|' + iaTexto_(h.basado, 900)).replace(/[^A-Za-z0-9]/g, '').slice(0, 20), 'Fecha': ahora_(), 'Tipo': h.tipo, 'Sistema': sis(h.sistema), 'Qué vio': iaTexto_(h.que_vio, 900),
        'Basado en': iaTexto_(h.basado, 900), 'Qué hacer': iaTexto_(h.que_hacer, 900), 'Seguridad': IA.SEGURIDAD.indexOf(h.seguridad) >= 0 ? h.seguridad : 'baja', 'Estado': 'por aprobar' };
    }).filter(function (h) { return IA.TIPOS.indexOf(h.Tipo) >= 0 && h['Qué vio'] && h['Basado en'] && !t.buscar(h.ID); });
    agregar_(t, hal);
    let con = 0;
    (Array.isArray(d.conclusiones) ? d.conclusiones : []).slice(0, 60).forEach(function (c) {
      const id = sis(c.sistema), f = { Texto: iaTexto_(c.texto, 1500), 'Basado en': iaTexto_(c.basado, 900), Fecha: hoy_() }, ya = k.buscar(id);
      if (!id || !f.Texto) return;
      if (ya) cambiar_(k, ya, f); else agregar_(k, [Object.assign({ Sistema: id }, f)]);
      con++;
    });
    return { ok: true, hallazgos: hal.length, conclusiones: con };
  });
}

function accionIaUso_(d) {
  const u = d.uso || {}, tipo = IA.USOS.indexOf(u.tipo) >= 0 ? u.tipo : 'pregunta', n = function (v) { const x = num_(v); return x === '' ? '' : x; };
  registrarUso_(tipo, 0, n(u.tokensEntrada), n(u.tokensSalida), n(u.costo), iaTexto_(u.resultado, 200) || 'ok');
  return { ok: true };
}

/* ---------- datos que salen de los relatos ---------- */

function contexto_() {
  const s = tabla_('Sistemas').filas.filter(function (x) { return x.Estado !== 'Archivado'; });
  return { sistemas: s, nombres: s.map(function (x) { return x.Nombre; }), cultivos: vivas_('Cultivos').map(function (x) { return x.Nombre; }) };
}
function guardarExtraidos_(o, base, sistemas) {
  const f = filasDeRelato(o, base, sistemas);
  ['Cosechas', 'Mediciones'].forEach(function (n) {
    if (!f[n].length) return;
    const t = tabla_(n);
    agregar_(t, f[n].filter(function (x) { return !t.buscar(x.ID); }));
  });
}
/** Todas las filas de la bitácora que escribió el artefacto (o alguien a mano). ops: marcas de Operaciones. */
function directas_(ops) {
  const ss = SpreadsheetApp.getActive(), zona = ss.getSpreadsheetTimeZone(), h = ss.getSheetByName(CFG.BITACORA), q = ss.getSheetByName(CFG.BANDEJA);
  if (!h || h.getLastRow() < CFG.FILA_DATOS) return [];
  const deBandeja = {};
  if (q && q.getLastRow() > 1) q.getRange(2, 8, q.getLastRow() - 1, 1).getValues().forEach(function (r) { const p = parseVisita(r[0]); if (p) deBandeja[p.n + '.' + p.k] = 1; });
  return filasDirectas(h.getRange(CFG.FILA_DATOS, 1, h.getLastRow() - CFG.FILA_DATOS + 1, 8).getValues(), deBandeja, ops, zona);
}
function marcas_() { const r = {}; tabla_('Operaciones').filas.forEach(function (o) { r[o.ID] = o['Acción']; }); return r; }

/** Guarda lo sacado de filas directas, una sola vez por fila. Nunca toca el texto de la bitácora. */
function aplicarDirectas_(lista) {
  const ops = tabla_('Operaciones'), hechas = {}, r = { hechas: 0, omitidas: 0 };
  ops.filas.forEach(function (o) { if (o['Acción'] !== 'llenado pendiente') hechas[o.ID] = 1; });
  const porId = {}; directas_(hechas).forEach(function (f) { porId[f.id] = f; });
  const sistemas = contexto_().sistemas;
  lista.forEach(function (o) {
    const f = porId[String((o && o.id) || '')];
    if (!f) { r.omitidas++; return; }
    if (!o.error) guardarExtraidos_(o, { id: f.id, fecha: f.fecha, visita: f.visita, registra: f.registra }, sistemas);
    const accion = o.error ? 'sin datos: ' + String(o.error).slice(0, 200) : 'datos sacados', ya = ops.buscar(f.id);
    if (ya) cambiar_(ops, ya, { 'Acción': accion, 'Fecha': ahora_() }); else agregar_(ops, [{ ID: f.id, 'Fecha': ahora_(), 'Acción': accion }]);
    delete porId[f.id]; r.hechas++;
  });
  return r;
}
/** Las filas que ya estaban cuando se instaló la página: se revisan a mano antes de guardar. */
function accionLlenado_() {
  const m = marcas_(), hechas = {};
  Object.keys(m).forEach(function (k) { if (m[k] !== 'llenado pendiente') hechas[k] = 1; });
  const l = directas_(hechas).filter(function (f) { return m[f.id] === 'llenado pendiente'; }).slice(0, 30), c = contexto_();
  return { ok: true, filas: l, instrucciones: construirInstrucciones([]) + reglasDatos_(c.nombres, c.cultivos), mensaje: 'No hay relatos nuevos: "resultados" va vacío. Aclaración de Carlos: los 31 °C del 12 de diciembre son de la pila de compost, parte de arriba.' + mensajeDirectas_(l) };
}

/* ---------- instalación de la página ---------- */

function configurarPagina_() {
  Object.keys(TABLAS).forEach(function (n) { hojaTabla_(n); });
  SpreadsheetApp.getActive().getSheetByName('Operaciones').hideSheet();
  const avisos = [];
  try { raiz_(); carpetaFotos_(); SEMILLA.carpetas.forEach(function (c) { carpeta_(c); }); } catch (e) { avisos.push('Carpetas de Drive: ' + e.message); }
  if (props_().getProperty('SEMILLA') !== 'si') {
    Object.keys(SEMILLA.tablas).forEach(function (n) { // solo llena pestañas vacías
      const t = tabla_(n), cols = SEMILLA.tablas[n].cols;
      if (!t.filas.length) agregar_(t, SEMILLA.tablas[n].filas.map(function (f) { const o = {}; cols.forEach(function (c, i) { o[c] = f[i]; }); return o; }));
    });
    const ops = tabla_('Operaciones'), ya = marcas_();
    agregar_(ops, directas_(ya).map(function (f) { return { ID: f.id, 'Fecha': ahora_(), 'Acción': 'llenado pendiente' }; }));
    agregarAlGlosario_('maracúa', 'maracua, curubina', 'Fruta que hay en la finca; también le dicen curubina. No es maracuyá.', 'Precargado');
    props_().setProperty('SEMILLA', 'si');
  }
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'cadaHora'; })) ScriptApp.newTrigger('cadaHora').timeBased().everyHours(1).create();
  ['PIN_ADMIN', 'FINCA_LAT', 'FINCA_LON'].forEach(function (p) { if (!props_().getProperty(p)) avisos.push('falta ' + p); });
  return avisos;
}
function cadaHora() {
  try { completarIds_(); } catch (e) { console.error(e); }
  try { revisarFotos(); } catch (e) { console.error(e); }
}
/** Filas que alguien escribió a mano sin ID: se les pone uno para que la app las muestre. */
function completarIds_() {
  conLock_(function () {
    EDITABLES.forEach(function (n) {
      const t = hojaTabla_(n), f = t.h.getLastRow() - 1, k = t.enc.indexOf('ID'), o = t.enc.indexOf(OBLIGA[n]);
      if (f < 1) return;
      t.h.getRange(2, 1, f, t.enc.length).getValues().forEach(function (r, i) { if (!String(r[k]).trim() && String(r[o]).trim()) t.h.getRange(i + 2, k + 1).setNumberFormat('@').setValue('m-' + Utilities.getUuid().slice(0, 13)); });
    });
  });
}

/* Datos para arrancar. Los sectores son inventados (Muestra = sí). */
const SEMILLA = {
  carpetas: ["Cosecha", "Paisaje", "La casa", "Plantas y frutos", "Bichos", "Hongos y líquenes", "Suelo"],
  tablas: {
    'Sistemas': { cols: ["ID", "Nombre", "Tipo", "Sector", "Medidas", "Estado", "Notas"], filas: [
      ["compost", "Compost", "Compost", "casa", "Temperatura | °C | 40 | 70 | Menos de 40: falta aire, nitrógeno o humedad. Más de 70: hay que airear.\nHumedad | % | | |\nVolteo | | | |", "Activo", "Caja de 90 × 90 × 90 cm"],
      ["lombrices", "Lombricompost", "Lombrices", "casa", "Temperatura | °C | 12 | 25 | Darles sombra o moverlas a un sitio más fresco.\nHumedad | % | | |\nComida | | | |\nAbono sacado | kg | | |", "Activo", "Dos camas, hasta 5 kg cada una"],
      ["invernadero", "Invernadero", "Siembra", "inv", "Plantas | | | |\nRiego | L | | |\nCosecha | kg | | |", "Activo", ""],
    ] },
    'Tareas': { cols: ["ID", "Título", "Por qué", "Sistema", "Para", "Estado", "Fecha"], filas: [
      ["t-s1", "Medir el centro de la pila", "A unos 45 cm. El 12 de diciembre marcó 31 °C, pero solo arriba.", "compost", "Próxima subida", "Pendiente", "2026-12-24"],
      ["t-s2", "Pasar a la pila el banano de las camas", "Si queda. Los estudios no coinciden en si les hace daño.", "compost", "Próxima subida", "Pendiente", "2026-12-24"],
      ["t-s3", "Guardar pulpa de café para las lombrices", "Capa de máximo 4 cm, que no esté caliente.", "lombrices", "Próxima subida", "Pendiente", "2026-12-24"],
      ["t-s4", "Repasar el cafetal", "Recoger lo que quedó en el árbol y en el suelo, por la broca.", "", "Próxima subida", "Pendiente", "2026-12-24"],
      ["t-s5", "Escoger el sitio del jardín de flores", "Cerca del café, al borde de un camino.", "", "Próxima subida", "Pendiente", "2026-12-24"],
    ] },
    'Cultivos': { cols: ["ID", "Nombre", "Sector", "Meses de referencia", "Fuente", "Señales de cosecha", "Meses anotados"], filas: [
      ["cafe", "Café", "cafe", "3, 4, 5, 8, 9, 10, 11, 12", "Cenicafé", "Cereza toda roja o amarilla, según la variedad.\nSe desprende fácil con los dedos.\nNo coger verdes. Recoger también los secos y los del suelo.", "12"],
      ["platano", "Plátano", "plat", "", "", "Dedos llenos, de bordes redondeados.\nLa flor de la punta está seca.\nSe corta verde y madura en la casa.", "11, 12"],
      ["banano", "Banano", "plat", "", "", "", "11"],
      ["limon", "Limón", "frut", "", "", "Cáscara lisa y brillante.\nCede un poco al apretarlo.\nSi amarilla en el árbol, ya va pasado.", "11, 12"],
      ["albahaca", "Albahaca", "aro", "", "", "", "11, 12"],
      ["lavanda", "Lavanda", "aro", "", "", "", "12"],
      ["maracua", "Maracúa", "frut", "", "", "", ""],
    ] },
    'Sectores': { cols: ["ID", "Nombre", "Color", "Polígono", "Plantas", "Detalle", "Muestra"], filas: [
      ["cafe", "Cafetal", "#6b4a2f", "192,28 302,16 344,92 322,168 216,160 172,112", "300", "Café en cosecha en diciembre.", "sí"],
      ["plat", "Platanera", "#d9a91c", "58,132 172,112 165,205 44,222", "60", "Plátano y banano.", "sí"],
      ["aro", "Aromáticas", "#8a72b8", "226,214 304,226 280,268 210,272", "80", "Albahaca, lavanda y poleo.", "sí"],
      ["inv", "Invernadero", "#c2512f", "216,160 322,168 304,226 226,214", "65", "El plan de 65 plantas.", "sí"],
      ["frut", "Frutales", "#e0842a", "44,222 165,205 226,214 210,272 92,276", "25", "Naranja agria, limón y maracúa.", "sí"],
      ["casa", "Casa y compost", "#7d8a80", "172,112 216,160 226,214 165,205", "0", "Pila, lombrices y tanque.", "sí"],
      ["monte", "Núcleo ambiental", "#2f5d3a", "16,62 108,14 192,28 172,112 58,132", "120", "Bosque que se conserva.", "sí"],
    ] },
    'Plantas': { cols: ["ID", "Sector", "Especie", "Cantidad", "X", "Y"], filas: [
      ["inv-1", "inv", "Capuchina", "1", "57.6", "30.7"],
      ["inv-2", "inv", "Perejil", "1", "83.2", "19.2"],
      ["inv-3", "inv", "Cilantro", "1", "108.8", "30.7"],
      ["inv-4", "inv", "Capuchina", "1", "134.4", "19.2"],
      ["inv-5", "inv", "Perejil", "1", "160.0", "30.7"],
      ["inv-6", "inv", "Cilantro", "1", "185.6", "19.2"],
      ["inv-7", "inv", "Cebolla larga", "1", "211.2", "30.7"],
      ["inv-8", "inv", "Perejil", "1", "236.8", "19.2"],
      ["inv-9", "inv", "Cebolla larga", "1", "262.4", "30.7"],
      ["inv-10", "inv", "Cilantro", "1", "288.0", "19.2"],
      ["inv-11", "inv", "Cebolla larga", "1", "313.6", "30.7"],
      ["inv-12", "inv", "Capuchina", "1", "339.2", "19.2"],
      ["inv-13", "inv", "Capuchina", "1", "57.6", "236.8"],
      ["inv-14", "inv", "Perejil", "1", "83.2", "225.3"],
      ["inv-15", "inv", "Cilantro", "1", "108.8", "236.8"],
      ["inv-16", "inv", "Capuchina", "1", "134.4", "225.3"],
      ["inv-17", "inv", "Perejil", "1", "160.0", "236.8"],
      ["inv-18", "inv", "Cilantro", "1", "185.6", "225.3"],
      ["inv-19", "inv", "Cebolla larga", "1", "211.2", "236.8"],
      ["inv-20", "inv", "Perejil", "1", "236.8", "225.3"],
      ["inv-21", "inv", "Cebolla larga", "1", "262.4", "236.8"],
      ["inv-22", "inv", "Cilantro", "1", "288.0", "225.3"],
      ["inv-23", "inv", "Cebolla larga", "1", "313.6", "236.8"],
      ["inv-24", "inv", "Capuchina", "1", "339.2", "225.3"],
      ["inv-25", "inv", "Tomate cherry", "1", "70.4", "78.4"],
      ["inv-26", "inv", "Tomate San Marzano", "1", "70.4", "177.6"],
      ["inv-27", "inv", "Tomate cherry", "1", "121.6", "78.4"],
      ["inv-28", "inv", "Tomate San Marzano", "1", "121.6", "177.6"],
      ["inv-29", "inv", "Tomate cherry", "1", "172.8", "78.4"],
      ["inv-30", "inv", "Tomate San Marzano", "1", "172.8", "177.6"],
      ["inv-31", "inv", "Tomate cherry", "1", "224.0", "78.4"],
      ["inv-32", "inv", "Tomate San Marzano", "1", "224.0", "177.6"],
      ["inv-33", "inv", "Tomate cherry", "1", "275.2", "78.4"],
      ["inv-34", "inv", "Tomate San Marzano", "1", "275.2", "177.6"],
      ["inv-35", "inv", "Tomate cherry", "1", "326.4", "78.4"],
      ["inv-36", "inv", "Tomate San Marzano", "1", "326.4", "177.6"],
      ["inv-37", "inv", "Huacatay", "1", "96.0", "66.2"],
      ["inv-38", "inv", "Huacatay", "1", "96.0", "90.6"],
      ["inv-39", "inv", "Albahaca", "1", "96.0", "165.4"],
      ["inv-40", "inv", "Albahaca", "1", "96.0", "189.8"],
      ["inv-41", "inv", "Huacatay", "1", "147.2", "66.2"],
      ["inv-42", "inv", "Huacatay", "1", "147.2", "90.6"],
      ["inv-43", "inv", "Albahaca", "1", "147.2", "165.4"],
      ["inv-44", "inv", "Albahaca", "1", "147.2", "189.8"],
      ["inv-45", "inv", "Huacatay", "1", "198.4", "66.2"],
      ["inv-46", "inv", "Huacatay", "1", "198.4", "90.6"],
      ["inv-47", "inv", "Albahaca", "1", "198.4", "165.4"],
      ["inv-48", "inv", "Albahaca", "1", "198.4", "189.8"],
      ["inv-49", "inv", "Huacatay", "1", "249.6", "66.2"],
      ["inv-50", "inv", "Huacatay", "1", "249.6", "90.6"],
      ["inv-51", "inv", "Albahaca", "1", "249.6", "165.4"],
      ["inv-52", "inv", "Albahaca", "1", "249.6", "189.8"],
      ["inv-53", "inv", "Huacatay", "1", "300.8", "66.2"],
      ["inv-54", "inv", "Huacatay", "1", "300.8", "90.6"],
      ["inv-55", "inv", "Albahaca", "1", "300.8", "165.4"],
      ["inv-56", "inv", "Albahaca", "1", "300.8", "189.8"],
      ["inv-57", "inv", "Frijol", "1", "22.4", "54.4"],
      ["inv-58", "inv", "Frijol", "1", "22.4", "85.1"],
      ["inv-59", "inv", "Frijol", "1", "22.4", "116.2"],
      ["inv-60", "inv", "Frijol", "1", "22.4", "147.2"],
      ["inv-61", "inv", "Frijol", "1", "22.4", "178.2"],
      ["inv-62", "inv", "Frijol", "1", "22.4", "209.0"],
      ["inv-63", "inv", "Frijol", "1", "22.4", "240.0"],
      ["inv-64", "inv", "Uchuva", "1", "22.4", "22.4"],
      ["inv-ruda", "inv", "Ruda (en la puerta)", "1", "", ""],
    ] },
    'Metas': { cols: ["ID", "Nombre", "Unidad", "Actual", "Total", "Estado"], filas: [
      ["meta-1", "Pila sobre 55 °C", "días seguidos", "0", "3", "Propuesta"],
      ["meta-2", "Invernadero listo", "pasos: armazón, plástico, goteo, siembra", "1", "4", "Propuesta"],
      ["meta-3", "Inventario de plantas", "zonas contadas", "0", "5", "Propuesta"],
      ["meta-4", "Jardín de polinizadores", "pasos: sitio, plantas, siembra, primera flor", "0", "4", "Propuesta"],
      ["meta-5", "Todas las visitas anotadas", "relatos ordenados, de los 3 recibidos", "3", "3", "Propuesta"],
    ] },
    'Novedades': { cols: ["ID", "Fecha", "Origen", "Título", "Resumen", "En la finca", "Tipo", "Estado"], filas: [
      ["nov-s1", "2026-12-24", "Cenicafé, 2026", "Mosca soldado en pulpa de café", "En 20 a 30 días bajó el volumen entre 65 y 80 %. El abono sale tierno y debe reposar.", "Ensayar en un balde: pulpa, luego mosca, y que las lombrices terminen. Esa mezcla Cenicafé no la reporta: sería prueba de ustedes.", "Semilla", "aprobada"],
      ["nov-s2", "2026-12-24", "CVC, 22 de diciembre", "Récord de calor en el Valle: 37,5 °C", "Fue en La Dolores, en la parte plana. Esperan más calor de enero a marzo.", "Dejar lleno el tanque y cubrir con maleza seca el pie del café joven.", "Semilla", "aprobada"],
      ["nov-s3", "2026-12-24", "Estudios de 2016 y 2024", "Banano y lombrices: no hay acuerdo", "Uno vio daño con cáscara fresca. Otro las vio reproducirse bien con ella.", "No botarlo: pasarlo primero por la pila.", "Semilla", "aprobada"],
    ] },
    'Clima': { cols: ["Mes", "Titular", "Lluvia mín %", "Lluvia máx %", "Temperatura", "Recomendaciones", "Fuente", "Fecha del informe", "Estado"], filas: [
      ["2026-12", "Menos lluvia de lo normal", "", "", "El Niño muy fuerte", "Café: recoger maduros, secos y caídos para frenar la broca.\nSuelo: dejar hojas y ramas como cobertura.\nTanque: guardar agua lluvia para el invernadero.", "IDEAM, región Andina. Café y suelo: Cenicafé.", "2026-12-17", "aprobada"],
      ["2027-01", "El mes más crítico", "-90", "-30", "+2 a +3 °C", "No sembrar sin riego asegurado.\nCafé: sombra transitoria con guandul o tefrosia en matas jóvenes.\nLombrices y compost: revisar humedad en cada subida.", "IDEAM, región Andina. Café y suelo: Cenicafé.", "2026-12-17", "aprobada"],
      ["2027-02", "Sigue seco", "-50", "-10", "+2 a +3 °C", "Café: no abonar si no han caído unos 40 mm en 10 días.\nInvernadero: buen mes para probar el goteo antes de sembrar.\nConservar las arvenses que cubren el suelo.", "IDEAM, región Andina. Café y suelo: Cenicafé.", "2026-12-17", "aprobada"],
      ["2027-03", "Vuelve la lluvia", "10", "50", "+1 a +2 °C", "Abonar cuando se cumplan los 40 mm en 10 días.\nPreparar siembras de aromáticas y huerta.\nCafé: puede empezar la traviesa, de marzo a mayo.", "IDEAM, región Andina. Café y suelo: Cenicafé.", "2026-12-17", "aprobada"],
    ] },
  },
};
