/**
 * Bitácora El Jaragual — backend en Google Apps Script.
 *
 * Es el ÚNICO que escribe en la hoja. Se publica como aplicación web
 * ("Ejecutar como: yo", "Acceso: cualquier persona").
 *
 * Propiedades del script (Configuración del proyecto → Propiedades del script):
 *   PIN                 obligatorio. El mismo PIN que se pone en la app.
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
    const chequeo = verificarPin_(d.pin);
    if (chequeo) return json_({ ok: false, error: chequeo, pin: false });
    const acciones = {
      enviar: accionEnviar_, leer: accionLeer_, responder: accionResponder_, glosario: accionGlosario_,
      pendientes: accionPendientes_, resultados: accionResultados_, estado: accionEstado_,
    };
    const f = acciones[d.accion];
    if (!f) return json_({ ok: false, error: 'Acción desconocida: ' + d.accion });
    return json_(f(d));
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err && err.message || err) });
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
  const a = String(pin || ''), b = String(real);
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  if (dif !== 0) { cache.put('fallos_pin', String(fallos + 1), 600); return 'PIN incorrecto'; }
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
  const datos = leerPendientes_();
  return {
    ok: true,
    pendientes: datos.pendientes,
    glosario: datos.glosario,
    respuestas: datos.respuestas,
    instrucciones: construirInstrucciones(datos.glosario),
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
  const res = conLock_(function () { return aplicarResultados(repoHoja_(), d.resultados || [], zonaHoja_()); });
  const u = d.uso || {};
  registrarUso_(u.modo || 'computador', res.escritos.length, u.tokensEntrada, u.tokensSalida, u.costo,
    res.errores.length ? res.errores.length + ' con error' : 'ok');
  fijarEstado_('ok', '');
  return { ok: true, escritos: res.escritos, omitidos: res.omitidos, errores: res.errores };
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
  const pin = PropertiesService.getScriptProperties().getProperty('PIN');
  return pin ? 'Listo.' : 'Listo. FALTA definir la propiedad PIN.';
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
  const datos = leerPendientes_();
  if (!datos.pendientes.length) return 'Sin pendientes';

  const resp = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': clave, 'anthropic-version': '2026-10-21' },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      model: CFG.MODELO_NUBE,
      max_tokens: 16000,
      system: construirInstrucciones(datos.glosario),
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
