/* Imita lo justo de Google (hoja, Drive, propiedades) para correr Code.gs en el navegador.
   Solo para pruebas: nunca toca la hoja real. */
var SIM = (function () {
  'use strict';
  var S = { hojas: {}, orden: [], libros: {}, archivos: {}, props: {}, cache: {}, disparadores: [], n: 0, red: null, pedidos: [] };
  var GUARDA = 'sim_estado';
  function id(p) { return p + '_' + (++S.n) + '_' + 'x'.repeat(8); }
  function esVacio(v) { return v === '' || v === null || v === undefined; }

  /* ---------- hojas ---------- */
  function Hoja(nombre, d) { this.d = d || { nombre: nombre, c: [], f: {}, filas: 1000, cols: 26, oculta: false }; }
  function convertir(v, texto) { // como Sheets: sin formato de texto, las fechas y números escritos se convierten
    if (typeof v !== 'string') return v === undefined || v === null ? '' : v;
    if (v[0] === "'") return v.slice(1);
    if (v[0] === '=') return '#FORMULA!';
    if (texto) return v;
    if (/^\d{4}-\d{2}(-\d{2})?( \d{2}:\d{2}(:\d{2})?)?$/.test(v)) { var p = v.match(/\d+/g).map(Number); return { __d: new Date(p[0], p[1] - 1, p[2] || 1, p[3] || 0, p[4] || 0, p[5] || 0).getTime() }; }
    return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  }
  function Rango(h, r, c, nr, nc) { this.h = h; this.r = r; this.c = c; this.nr = nr; this.nc = nc; if (!(nr > 0 && nc > 0)) throw new Error('El rango debe tener al menos 1 fila y 1 columna'); if (r + nr - 1 > h.d.filas || c + nc - 1 > h.d.cols) throw new Error('Rango fuera de la hoja'); }
  Rango.prototype = {
    getValues: function () { var o = []; for (var i = 0; i < this.nr; i++) { var f = this.h.d.c[this.r - 1 + i] || [], l = []; for (var j = 0; j < this.nc; j++) { var v = f[this.c - 1 + j]; l.push(esVacio(v) ? '' : v.__d ? new Date(v.__d) : v); } o.push(l); } return o; },
    getValue: function () { return this.getValues()[0][0]; },
    setValues: function (v) {
      if (v.length !== this.nr || v.some(function (x) { return x.length !== this.nc; }, this)) throw new Error('Los datos no tienen el tamaño del rango');
      for (var i = 0; i < this.nr; i++) { var k = this.r - 1 + i; var f = this.h.d.c[k] = this.h.d.c[k] || []; for (var j = 0; j < this.nc; j++) { var c = this.c - 1 + j; while (f.length < c) f.push(''); f[c] = convertir(v[i][j], this.h.texto(k, c)); } }
      return this;
    },
    setValue: function (v) { return this.setValues([[v]]); },
    setNumberFormat: function (x) { if (x === '@') (this.h.d.r = this.h.d.r || []).push([this.r - 1, this.c - 1, this.nr, this.nc]); return this; },
    clearContent: function () { for (var i = 0; i < this.nr; i++) { var f = this.h.d.c[this.r - 1 + i]; if (f) for (var j = 0; j < this.nc; j++) f[this.c - 1 + j] = ''; } return this; },
  };
  ['setFontWeight', 'setBackground', 'setFontColor', 'setVerticalAlignment', 'setWrap', 'copyFormatToRange'].forEach(function (m) { Rango.prototype[m] = function () { return this; }; });
  Hoja.prototype = {
    texto: function (r, c) { var l = this.d.r || []; for (var i = l.length - 1; i >= 0; i--) if (r >= l[i][0] && r < l[i][0] + l[i][2] && c >= l[i][1] && c < l[i][1] + l[i][3]) return true; return false; },
    getName: function () { return this.d.nombre; }, setName: function (n) { this.d.nombre = n; return this; },
    getRange: function (r, c, nr, nc) { if (typeof r === 'string') { c = r.charCodeAt(0) - 64; r = +r.slice(1); } return new Rango(this, r, c, nr === undefined ? 1 : nr, nc === undefined ? 1 : nc); },
    getLastRow: function () { for (var i = this.d.c.length; i > 0; i--) if ((this.d.c[i - 1] || []).some(function (v) { return !esVacio(v); })) return i; return 0; },
    getLastColumn: function () { return this.d.c.reduce(function (m, f) { for (var j = (f || []).length; j > m; j--) if (!esVacio(f[j - 1])) return j; return m; }, 0); },
    getMaxRows: function () { return this.d.filas; }, getMaxColumns: function () { return this.d.cols; },
    insertRowsAfter: function (a, n) { this.d.filas += n; }, insertColumnsAfter: function (a, n) { this.d.cols += n; },
    setFrozenRows: function () {}, setColumnWidth: function () {}, hideSheet: function () { this.d.oculta = true; },
    appendRow: function (f) { this.getRange(this.getLastRow() + 1, 1, 1, f.length).setValues([f]); },
  };
  function Libro(idl) { this.id = idl; }
  Libro.prototype = {
    getId: function () { return this.id; }, getUrl: function () { return 'https://docs.google.com/spreadsheets/d/' + this.id; },
    getSpreadsheetTimeZone: function () { return 'America/Bogota'; },
    getSheets: function () { return S.libros[this.id].map(function (d) { return new Hoja('', d); }); },
    getSheetByName: function (n) { return this.getSheets().filter(function (h) { return h.d.nombre === n; })[0] || null; },
    insertSheet: function (n) { var h = new Hoja(n); S.libros[this.id].push(h.d); return h; },
  };

  /* ---------- Drive ---------- */
  function Blob_(bytes, tipo, nombre) { this.b = bytes; this.t = tipo; this.n = nombre; }
  Blob_.prototype = { getBytes: function () { return this.b; }, getContentType: function () { return this.t; }, getAs: function (t) { return new Blob_(this.b, t, this.n); },
    getDataAsString: function () { return new TextDecoder().decode(Uint8Array.from(this.b)); } };
  function iter(l) { var i = 0; return { hasNext: function () { return i < l.length; }, next: function () { return l[i++]; } }; }
  function Nodo(a) { this.a = a; }
  function hijos(p, dir) { return Object.keys(S.archivos).map(function (k) { return S.archivos[k]; }).filter(function (a) { return a.padre === p && !!a.dir === dir && !(dir && a.papelera); }).map(function (a) { return new Nodo(a); }); }
  Nodo.prototype = {
    getId: function () { return this.a.id; }, getName: function () { return this.a.nombre; }, isTrashed: function () { return !!this.a.papelera; }, setTrashed: function (v) { this.a.papelera = v; return this; },
    getMimeType: function () { return this.a.tipo; }, getDateCreated: function () { return new Date(this.a.creado); }, getBlob: function () { return new Blob_(this.a.bytes, this.a.tipo, this.a.nombre); },
    getParents: function () { return iter(this.a.padre ? [new Nodo(S.archivos[this.a.padre])] : []); }, moveTo: function (f) { this.a.padre = f.a.id; return this; },
    getFolders: function () { return iter(hijos(this.a.id, true)); }, getFiles: function () { return iter(hijos(this.a.id, false)); },
    getFoldersByName: function (n) { return iter(hijos(this.a.id, true).filter(function (x) { return x.a.nombre === n; })); },
    getFilesByName: function (n) { return iter(hijos(this.a.id, false).filter(function (x) { return x.a.nombre === n && !x.a.papelera; })); },
    createFolder: function (n) { return nodo(n, this.a.id, true); },
    createFile: function (b, texto, tipo) { return typeof b === 'string' ? nodo(b, this.a.id, false, tipo, Array.from(new TextEncoder().encode(texto))) : nodo(b.n, this.a.id, false, b.t, Array.from(b.b)); },
  };
  function nodo(nombre, padre, dir, tipo, bytes) { var a = { id: id(dir ? 'carp' : 'arch'), nombre: nombre, padre: padre, dir: dir, tipo: tipo, bytes: bytes, creado: Date.now() }; S.archivos[a.id] = a; return new Nodo(a); }

  /* ---------- utilidades ---------- */
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, i, i + 8192).map(function (x) { return x & 255; })); return btoa(s); }
  function huella(t) { var r = []; for (var k = 0; k < 32; k++) { var h = 2166136261 ^ (k * 16777619); for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } r.push(((h >>> 13) & 255) - 128); } return r; }
  function fecha(d, z, f) {
    var p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
  }
  var G = {
    SpreadsheetApp: { getActive: function () { return new Libro('hoja'); }, openById: function (i) { if (!S.libros[i]) throw new Error('No existe'); return new Libro(i); },
      create: function (n) { var a = nodo(n, 'raiz', false, 'hoja'); S.libros[a.getId()] = [new Hoja('Hoja 1').d]; return new Libro(a.getId()); }, getUi: function () { throw new Error('sin menú'); } },
    DriveApp: { getFolderById: function (i) { if (!S.archivos[i]) throw new Error('No existe la carpeta'); return new Nodo(S.archivos[i]); }, getFileById: function (i) { if (!S.archivos[i]) throw new Error('No existe el archivo'); return new Nodo(S.archivos[i]); } },
    PropertiesService: { getScriptProperties: function () { return { getProperty: function (k) { return k in S.props ? S.props[k] : null; }, setProperty: function (k, v) { S.props[k] = String(v); }, deleteProperty: function (k) { delete S.props[k]; },
      getProperties: function () { return Object.assign({}, S.props); }, setProperties: function (o) { Object.keys(o).forEach(function (k) { S.props[k] = String(o[k]); }); } }; } },
    CacheService: { getScriptCache: function () { return { get: function (k) { return k in S.cache ? S.cache[k] : null; }, put: function (k, v) { S.cache[k] = String(v); }, remove: function (k) { delete S.cache[k]; } }; } },
    LockService: { getScriptLock: function () { return { waitLock: function () { if (S.candado) throw new Error('Candado dentro de candado'); S.candado = true; }, releaseLock: function () { S.candado = false; } }; } },
    ScriptApp: { AuthMode: { FULL: 'FULL' }, requireAllScopes: function () {}, getOAuthToken: function () { return 'x'; }, getProjectTriggers: function () { return S.disparadores.map(function (f) { return { getHandlerFunction: function () { return f; } }; }); }, deleteTrigger: function () {},
      newTrigger: function (f) { return { timeBased: function () { return { everyHours: function () { return { create: function () { S.disparadores.push(f); } }; } }; } }; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: function (t) { return { t: t, setMimeType: function () { return this; } }; } },
    UrlFetchApp: { fetch: function (u, op) {
      S.pedidos.push(u);
      var resp = function (cod, enc, texto, bytes) { return { getResponseCode: function () { return cod; }, getHeaders: function () { return enc || {}; }, getContentText: function () { return texto || ''; }, getContent: function () { return bytes || []; } }; };
      if (S.fallaVideo && /^https:\/\/subida\//.test(u)) { var fv = S.fallaVideo(u, op); if (fv) { if (fv === 'corte') throw new Error('se cortó'); return resp(fv); } }
      if (u.indexOf('/upload/drive/v3/files') > 0) { var q = JSON.parse(op.payload), uri = 'https://subida/' + (++S.n); (S.subidas = S.subidas || {})[uri] = { q: q, tam: +op.headers['X-Upload-Content-Length'], b: [] }; return resp(200, { Location: uri }); }
      if (u.indexOf('https://subida/') === 0) {
        var x = (S.subidas || {})[u]; if (!x) return resp(404);
        var rg = op.headers['Content-Range'].match(/^bytes (?:(\d+)-(\d+)|\*)\/(\d+)$/);
        if (rg[1] !== undefined && +rg[1] === x.b.length) { if (+rg[2] - +rg[1] + 1 !== op.payload.length) return resp(400); for (var i = 0; i < op.payload.length; i++) x.b.push(op.payload[i]); }
        if (x.b.length === x.tam) { x.id = x.id || nodo(x.q.name, x.q.parents[0], false, x.q.mimeType, x.b).getId(); return resp(200, {}, JSON.stringify({ id: x.id })); }
        return resp(308, x.b.length ? { Range: 'bytes=0-' + (x.b.length - 1) } : {});
      }
      if (/alt=media/.test(u)) { var a = S.archivos[decodeURIComponent(u.match(/files\/([^?]+)/)[1])], z = op.headers.Range.match(/(\d+)-(\d+)/), fin = Math.min(+z[2] + 1, a.bytes.length); return resp(206, { 'Content-Range': 'bytes ' + z[1] + '-' + (fin - 1) + '/' + a.bytes.length }, '', a.bytes.slice(+z[1], fin)); }
      var ok = function (cuerpo, bytes) { return { getResponseCode: function () { return 200; }, getContentText: function () { return cuerpo; }, getBlob: function () { return new Blob_(bytes, 'image/jpeg', 'v'); } }; };
      if (S.red) { var r = S.red(u, ok); if (r) return r; }
      if (u.indexOf('api.open-meteo.com') > 0) { var h = Date.now(), d = [0, 1, 2, 3, 4, 5, 6]; return ok(JSON.stringify({ daily: { time: d.map(function (i) { return fecha(new Date(h + i * 864e5), '', 'yyyy-MM-dd'); }), temperature_2m_max: [24.1, 25, 25.3, 26, 24.8, 23.9, 24.4], temperature_2m_min: [15, 14.8, 15.2, 15.9, 15, 14.7, 15.1], precipitation_sum: [0, 0.4, 2.1, 0, 6.3, 1, 0], precipitation_probability_max: [10, 25, 48, 12, 80, 40, 15] } })); }
      var m = u.match(/files\/([^?]+)/); if (m) return ok(JSON.stringify({ thumbnailLink: 'https://vista/' + decodeURIComponent(m[1]) + '=s220', imageMediaMetadata: { time: '2026:12:12 09:30:00' } }));
      m = u.match(/^https:\/\/vista\/(.+)=s\d+$/); if (m) return ok('', S.archivos[m[1]].bytes);
      throw new Error('Sin red');
    } },
    Utilities: { formatDate: fecha, getUuid: function () { return crypto.randomUUID(); }, base64Encode: b64, base64Decode: function (s) { return Array.from(atob(s), function (c) { var x = c.charCodeAt(0); return x > 127 ? x - 256 : x; }); },
      newBlob: function (b, t, n) { return new Blob_(b, t, n); }, computeDigest: function (a, t) { return huella(t); }, DigestAlgorithm: {}, Charset: {} },
    Logger: { log: function () {} },
  };

  function reiniciar(conBitacora) {
    S.libros = { hoja: [] }; S.archivos = {}; S.props = { PIN: '123456', PIN_ADMIN: '654321', FINCA_LAT: '0', FINCA_LON: '0' }; S.cache = {}; S.disparadores = []; S.candado = false; S.red = null; S.pedidos = [];
    S.archivos.raiz = { id: 'raiz', nombre: 'Finca', dir: true }; S.archivos.hoja = { id: 'hoja', nombre: 'Bitácora', padre: 'raiz', tipo: 'hoja' };
    var h = new Libro('hoja').insertSheet('Bitácora 2026 en adelante');
    h.getRange(1, 1).setValue('Bitácora'); h.getRange(3, 1, 1, 8).setValues([['Visita', 'Fecha', 'Registra', 'Quiénes', 'Hecho', 'Compras', 'Cosecha', 'Observaciones']]);
    (conBitacora || []).forEach(function (f, i) { h.getRange(4 + i, 1, 1, f.length).setValues([f]); });
  }
  function llamar(cuerpo) { return JSON.parse(window.doPost({ postData: { contents: JSON.stringify(cuerpo) } }).t); }
  Object.keys(G).forEach(function (k) { window[k] = G[k]; });
  return { S: S, reiniciar: reiniciar, llamar: llamar, nodo: nodo, Hoja: Hoja,
    hoja: function (n, l) { return new Libro(l || 'hoja').getSheetByName(n); },
    guardar: function () { localStorage.setItem(GUARDA, JSON.stringify({ libros: S.libros, archivos: S.archivos, props: S.props, disparadores: S.disparadores, n: S.n })); },
    cargar: function () { var t = localStorage.getItem(GUARDA); if (!t) return false; Object.assign(S, JSON.parse(t)); S.cache = {}; return true; },
    olvidar: function () { localStorage.removeItem(GUARDA); },
    BITACORA: [
      ['#1.1', '2026-11-28', 'Carlos', 'Carlos, Johnny', 'Se rearmó la pila de compost por capas, con ramas y troncos, dos tubos para airear y panales de huevo encima.', '—', 'Banano, plátano, albahacas y limones.', 'El centro estaba caliente. No volver a voltear.'],
      ['#2.1', '2026-12-12', 'Carlos', 'Carlos, Joan', 'Se limpiaron las escaleras y la zona de aromáticas. Se cambió la comida de las lombrices y se arregló el tanque.', '6 metros de manguera', 'Albahaca, lavanda, plátano y limón: unas cuatro manos.', '31 °C en la parte alta de la pila.'],
      ['#3.1', '2026-12-13', 'Joan', 'Joan', 'Se puso el armazón del invernadero con tubos de 2 m, anclados al suelo.', '—', '—', 'Queda en la parte de la huerta más trabajada.'],
    ] };
})();
