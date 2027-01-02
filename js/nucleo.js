/* Núcleo de la app: utilidades, configuración, datos guardados, cola, imágenes y navegación.
   Cada pantalla vive en su archivo y se registra con J.pantalla('ruta', {...}). */
var J = (function () {
  'use strict';
  var J = { config: null, datos: null, viejo: false, cola: [], pantallas: {}, sinSW: !!window.SIN_SW };
  J.PERSONAS = [['Carlos', 'Carlos'], ['Johnny', 'Papá'], ['Joan', 'Joan']];
  J.NOMBRE = { Carlos: 'Carlos', Joan: 'Joan', Johnny: 'Papá' };
  J.MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var $ = J.$ = function (id) { return document.getElementById(id); };

  /* ---------- utilidades ---------- */
  J.lsGet = function (k, def) { try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } };
  J.lsSet = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
  J.lsDel = function (k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } };
  J.quien = function () { var q = J.lsGet('bj_quien', 'Carlos'); return J.NOMBRE[q] ? q : 'Carlos'; };
  J.dos = function (n) { return String(n).padStart(2, '0'); };
  J.hoy = function (off) { var d = new Date(); d.setDate(d.getDate() + (off || 0)); return d.getFullYear() + '-' + J.dos(d.getMonth() + 1) + '-' + J.dos(d.getDate()); };
  J.ahora = function () { var d = new Date(); return J.hoy() + ' ' + J.dos(d.getHours()) + ':' + J.dos(d.getMinutes()); };
  /** '2026-12-12 10:00' → '12 dic' (con el año si no es el actual). */
  J.fecha = function (s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? +m[3] + ' ' + J.MESES[+m[2] - 1].slice(0, 3) + (+m[1] !== new Date().getFullYear() ? ' ' + m[1] : '') : String(s || '');
  };
  J.num = function (v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v === null || v === undefined ? '' : v).trim();
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    return /^[-+]?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
  };
  J.cifra = function (n, dec) { return n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('es-CO', { maximumFractionDigits: dec === undefined ? 1 : dec }); };
  J.uuid = function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  };
  J.plano = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  J.mayus = function (s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); };
  /** Crea un elemento. El texto siempre entra como texto, nunca como HTML. */
  function crear(e, attrs, hijos) {
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.setAttribute('class', v);
      else if (k.indexOf('on') === 0 && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (Array.isArray(hijos) ? hijos : hijos ? [hijos] : []).forEach(function (h) { if (h || h === 0) e.appendChild(h.nodeType ? h : document.createTextNode(String(h))); });
    return e;
  }
  var el = J.el = function (tag, attrs, hijos) { return crear(document.createElement(tag), attrs, hijos); };
  J.svg = function (tag, attrs, hijos) { return crear(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, hijos); };
  J.vaciar = function (e) { while (e.firstChild) e.removeChild(e.firstChild); return e; };
  J.enLinea = function () { return navigator.onLine !== false; };
  J.enlaceSeguro = function (u) { return /^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? u : ''; };

  /* ---------- piezas que se repiten ---------- */
  J.boton = function (texto, f, clase, attrs) { return el('button', Object.assign({ type: 'button', class: 'btn ' + (clase || ''), text: texto, onclick: f }, attrs)); };
  /** Botones redondeados para escoger. opciones: [[valor, texto]] o textos. */
  J.opciones = function (opciones, actual, f, attrs) {
    var g = el('div', Object.assign({ class: 'ops', role: 'group' }, attrs));
    opciones.forEach(function (o) {
      var v = Array.isArray(o) ? o[0] : o, on = Array.isArray(actual) ? actual.indexOf(v) >= 0 : v === actual;
      g.appendChild(el('button', { type: 'button', 'aria-pressed': String(on), text: Array.isArray(o) ? o[1] : o, onclick: function () { f(v); } }));
    });
    return g;
  };
  var nCampo = 0;
  J.campo = function (rotulo, attrs, valor) {
    var id = 'c' + (++nCampo), a = Object.assign({ id: id, autocomplete: 'off' }, attrs), tag = a.tag || 'input';
    delete a.tag; if (tag === 'input' && !a.type) a.type = 'text';
    var i = el(tag, a);
    if (valor !== undefined && valor !== null) i.value = valor;
    var d = el('div', { class: 'campo' }, [el('label', { class: 'lab', for: id, text: rotulo }), i]); d.i = i; return d;
  };
  J.lista = function (rotulo, opciones, valor) {
    var c = J.campo(rotulo, { tag: 'select' });
    opciones.forEach(function (o) { c.i.appendChild(el('option', { value: Array.isArray(o) ? o[0] : o, text: Array.isArray(o) ? o[1] : o })); });
    if (valor !== undefined) c.i.value = valor;
    return c;
  };
  /** Espacio vacío con su forma final y un solo botón que lo llena. */
  J.vacio = function (titulo, boton, f, clase) { return el('div', { class: 'vacio ' + (clase || '') }, [el('div', { class: 'vt', text: titulo }), boton ? J.boton(boton, f, 'peq') : null]); };
  J.h2 = function (t) { return el('h2', { text: t }); };
  J.caja = function (titulo, texto, clase) { return el('div', { class: 'caja ' + (clase || '') }, [titulo ? el('b', { text: titulo }) : null, texto && texto.nodeType ? texto : el('div', { text: texto })]); };

  /** Hoja que sube desde abajo. Devuelve {cerrar, cuerpo, msg}. */
  J.hoja = function (titulo, hijos) {
    var m = el('div', { class: 'msg', 'aria-live': 'polite' }), cuerpo = el('div', {}, hijos);
    var d = el('dialog', { class: 'hoja' }, [el('div', { class: 'hojacab' }, [J.h2(titulo), el('button', { type: 'button', class: 'cerrar', 'aria-label': 'Cerrar', text: '×', onclick: function () { h.cerrar(); } })]), cuerpo, m]);
    var h = { d: d, cuerpo: cuerpo, msg: function (t, tipo) { m.textContent = t || ''; m.className = 'msg ' + (tipo || ''); }, cerrar: function () { if (d.open) d.close(); } };
    d.addEventListener('close', function () { d.remove(); if (h.alCerrar) h.alCerrar(); });
    document.body.appendChild(d); d.showModal();
    return h;
  };
  var relojAviso;
  J.aviso = function (t, tipo) {
    var a = $('avisito'); a.textContent = t; a.className = 'on ' + (tipo || ''); clearTimeout(relojAviso);
    relojAviso = setTimeout(function () { a.className = ''; }, tipo === 'err' ? 6000 : 3000);
  };
  /** Pide el PIN de Carlos y corre f(pin). Se recuerda solo mientras la app esté abierta. */
  var pinAdmin = '';
  J.conAdmin = function (f) {
    if (!J.enLinea()) { J.aviso('Esto necesita señal.', 'err'); return; }
    if (pinAdmin) { f(pinAdmin); return; }
    var c = J.campo('PIN de Carlos', { type: 'password', inputmode: 'numeric' });
    var h = J.hoja('Solo Carlos', [c, J.boton('Seguir', async function () {
      if (!c.i.value) return;
      h.msg('Revisando…');
      try { await J.pedir('admin', { pinAdmin: c.i.value }); pinAdmin = c.i.value; h.cerrar(); f(pinAdmin); } catch (e) { h.msg(e.message, 'err'); }
    })]);
    c.i.focus();
  };

  /** Corre f(pin) solo si Carlos ya puso su PIN desde que abrió la app. No pregunta nada. */
  J.siAdmin = function (f) { if (pinAdmin && J.enLinea()) f(pinAdmin); };

  /* ---------- segunda base: datos e imágenes. La cola sigue en la suya, intacta ---------- */
  var db;
  function abrir() {
    return db || (db = new Promise(function (res, rej) {
      var r = indexedDB.open('jaragual-datos', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('datos'); r.result.createObjectStore('fotos'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { db = null; rej(r.error); };
    }));
  }
  function dbPedir(tienda, modo, f) {
    return abrir().then(function (d) { return new Promise(function (res, rej) {
      var t = d.transaction(tienda, modo), q = f(t.objectStore(tienda));
      t.oncomplete = function () { res(q && q.result); }; t.onerror = t.onabort = function () { rej(t.error); };
    }); });
  }
  J.local = {
    leer: function (t, k) { return dbPedir(t, 'readonly', function (s) { return s.get(k); }).catch(function () { return undefined; }); },
    poner: function (t, k, v) { return dbPedir(t, 'readwrite', function (s) { return s.put(v, k); }).catch(function () { /* teléfono sin espacio: sigue sin guardar */ }); },
    quitar: function (t, k) { return dbPedir(t, 'readwrite', function (s) { return s.delete(k); }).catch(function () {}); },
    claves: function (t) { return dbPedir(t, 'readonly', function (s) { return s.getAllKeys(); }).catch(function () { return []; }); },
  };

  /* ---------- servidor ---------- */
  var FALTA = 'Falta actualizar el Apps Script';
  /** Llama una acción; lanza Error con mensaje listo para mostrar. */
  J.pedir = async function (accion, datos, ms) {
    var r;
    try { r = await BJ.llamar(J.config, accion, datos || {}, ms); } catch (e) { if (e.red) e.message = 'Sin señal.'; throw e; }
    if (r && r.ok) return r;
    var t = String((r && r.error) || 'No funcionó.');
    if (/^Acción desconocida/.test(t)) { J.viejo = true; t = FALTA; }
    if (r && r.pin === false) t = r.error === 'PIN incorrecto' ? 'El PIN no coincide. Pídele a Carlos un enlace nuevo.' : r.error;
    throw Object.assign(new Error(t), { admin: r && r.admin });
  };

  var VACIOS = ['Sistemas', 'Tareas', 'Cultivos', 'Cosechas', 'Sectores', 'Plantas', 'Metas', 'Insectos', 'Sensores', 'Mediciones', 'Novedades', 'Clima', 'Fotos', 'Consultas', 'Hallazgos', 'Conclusiones'];
  J.t = function (tabla) { return ((J.datos && J.datos[tabla]) || []).filter(function (f) { return f.Estado !== 'Archivado'; }); };
  J.uno = function (tabla, id) { return J.t(tabla).filter(function (f) { return f.ID === id; })[0] || null; };

  /** Pone sobre los datos guardados lo que todavía espera en la cola. */
  function aplicar(it) {
    if (!J.datos) return;
    if (it.accion === 'guardar') it.datos.filas.forEach(function (x) {
      var l = J.datos[x.tabla] = J.datos[x.tabla] || [], v = l.filter(function (f) { return f.ID === x.fila.ID; })[0];
      if (v) Object.assign(v, x.fila); else l.push(Object.assign({}, x.fila));
    });
    else if (it.accion === 'avance') { var m = J.uno('Metas', it.datos.meta); if (m) m.Actual = String(Math.max(0, (J.num(m.Actual) || 0) + it.datos.suma)); }
    else if (it.accion === 'carpeta_crear') { if (J.datos.carpetas.indexOf(it.datos.nombre) < 0) J.datos.carpetas.push(it.datos.nombre); }
    else if (/^(foto|video)_subir$/.test(it.accion) && !J.datos.Fotos.some(function (f) { return f.ID === it.datos.id; })) {
      J.datos.Fotos.push({ ID: it.datos.id, Carpeta: it.datos.carpeta, 'Fecha de la foto': it.datos.fecha, 'Subida por': it.datos.quien, Sistema: it.datos.sistema || '', 'Descripción': it.datos.descripcion || '' });
    }
  }
  function normalizar(d) { d = d || {}; VACIOS.forEach(function (t) { d[t] = Array.isArray(d[t]) ? d[t] : []; }); d.carpetas = d.carpetas || []; d.enlaces = d.enlaces || {}; return d; }

  /** Trae los datos si cambiaron. La pantalla se vuelve a pintar sola si nadie está escribiendo. */
  var leyendo = null;
  J.leerDatos = function () {
    if (leyendo || !J.config) return leyendo || Promise.resolve();
    leyendo = (async function () {
      try {
        var r = await J.pedir('datos', { huella: J.huella || '' }, 40000);
        J.viejo = false; J.sinSenal = false;
        if (!r.igual) {
          J.huella = r.huella; await J.local.poner('datos', 'todo', r);
          J.datos = normalizar(JSON.parse(JSON.stringify(r))); J.cola.forEach(aplicar);
        }
        J.leidoEn = Date.now(); await J.local.poner('datos', 'leido', J.leidoEn);
        J.refrescar();
      } catch (e) { J.sinSenal = !!e.red; if (e.message === FALTA) J.refrescar(); J.errorDatos = e.red ? '' : e.message; }
      J.pintarEstado();
    })().finally(function () { leyendo = null; });
    return leyendo;
  };

  /* ---------- cola: todo lo que se llena pasa por aquí ---------- */
  J.encolar = async function (accion, datos, tipo, clave) {
    var it = { clave: clave || J.uuid(), tipo: tipo || accion, accion: accion, datos: datos, creado: new Date().toISOString(), intentos: 0 };
    await BJ.colaPoner(it); // primero al teléfono: nunca se pierde
    J.cola.push(it); aplicar(it); J.pintarEstado();
    if ('serviceWorker' in navigator && !J.sinSW) navigator.serviceWorker.ready.then(function (reg) { if (reg.sync) return reg.sync.register('enviar-cola'); }).catch(function () { /* sin envío en segundo plano */ });
    return it;
  };
  /** Guarda filas en la hoja (o en el teléfono si no hay señal) y repinta. */
  J.guardar = async function (filas, texto) {
    filas = Array.isArray(filas) ? filas : [filas];
    try { await J.encolar('guardar', { filas: filas }); } catch (e) { J.aviso('No se pudo guardar en el teléfono.', 'err'); throw e; }
    J.aviso(texto || (J.enLinea() ? 'Guardado' : 'Guardado en el teléfono. Se manda al volver la señal.'));
    J.repintar(); J.enviar();
  };
  var enviando = false;
  J.enviar = async function (manual) {
    if (enviando || !J.config) return null;
    enviando = true;
    var r = null, habia = J.cola.length;
    try { r = await BJ.enviarCola(); } catch (e) { /* se reintenta luego */ }
    enviando = false;
    await J.leerCola();
    if (manual && r) J.aviso(r.sinRed ? 'Sigue sin señal. Todo está guardado en el teléfono.' : r.quedan ? 'Quedan ' + r.quedan + ' por enviar.' : 'Todo enviado.', r.sinRed ? 'err' : '');
    if (r && r.enviados) { J.leerDatos(); if (J.alEnviar) J.alEnviar(); }
    else if (habia !== J.cola.length) J.pintarEstado();
    if (r && r.quedan && !r.sinRed && J.cola.some(function (i) { return !i.intentos; })) J.enviar(); // entró algo mientras se enviaba
    return r;
  };
  J.leerCola = async function () { try { J.cola = await BJ.colaTodos(); } catch (e) { J.cola = []; } J.pintarEstado(); };
  J.verCola = function () {
    var h, ul = el('ul', { class: 'list' });
    var NOM = { enviar: 'Relato', guardar: 'Datos', foto_subir: 'Foto', video_subir: 'Video', avance: 'Avance de una meta', responder: 'Palabra confirmada', glosario: 'Palabra del glosario', carpeta_crear: 'Carpeta', programa_guardar: 'Programa' };
    J.cola.forEach(function (i) {
      var f = i.datos.filas && i.datos.filas[0], det = f ? f.tabla : i.datos.carpeta || i.datos.nombre || '', err = /^Acción desconocida/.test(i.ultimoError || '') ? FALTA : i.ultimoError;
      ul.appendChild(el('li', {}, [el('b', { text: (NOM[i.accion] || i.accion) + (det ? ': ' + det : '') }), el('div', { class: 'small', text: err ? 'El servidor respondió: ' + err : J.avance && J.avance.clave === i.clave ? 'Va en ' + J.avance.por + ' %.' : 'Espera la señal.' }),
        err && err !== FALTA ? J.boton('Quitar de la lista', async function () { if (!confirm('Esto no se va a enviar. ¿Quitarlo?')) return; await BJ.colaQuitar(i.clave); h.cerrar(); await J.leerCola(); J.huella = ''; J.leerDatos(); }, 'alt peq') : null]));
    });
    h = J.hoja('Pendiente de enviar', [ul, J.boton('Enviar ahora', function () { h.cerrar(); J.enviar(true); })]);
  };
  /** Un video va por partes: se muestra cuánto lleva. */
  BJ.alAvanzar = function (it, parte) { J.avance = { clave: it.clave, por: Math.min(99, Math.round(parte * 100)) }; J.leerCola(); };
  J.pintarEstado = function () {
    if (J.avance && !J.cola.some(function (i) { return i.clave === J.avance.clave; })) J.avance = null;
    var n = J.cola.length, a = $('avisoCola'), on = J.enLinea();
    a.hidden = !n;
    $('avisoColaTxt').textContent = 'Pendiente de enviar (' + n + ')' + (J.avance ? '. Video: ' + J.avance.por + ' %' : '') + (J.cola.some(function (i) { return i.ultimoError; }) ? '. Algo no entró: toca para ver.' : '');
    var s = $('avisoSenal'), t = '';
    if (J.viejo) t = FALTA + '. La bitácora sigue funcionando.';
    else if (J.errorDatos) t = J.errorDatos;
    else if (!on || J.sinSenal) t = 'Sin señal.' + (J.leidoEn ? ' Datos del ' + new Date(J.leidoEn).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).replace(/\.$/, '') + '.' : '');
    s.hidden = !t; s.textContent = t;
    if (J.pintarBitacora) J.pintarBitacora();
  };

  /* ---------- imágenes: se piden con el PIN y se guardan en el teléfono ---------- */
  var urls = {}, espera = {}, reloj = {};
  function deB64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: 'image/jpeg' }); }
  J.esVideo = function (id) { return String(id).indexOf('v-') === 0; };
  J.fotoUrl = async function (id, tam) {
    if (J.esVideo(id)) tam = 'mini'; // de un video, la imagen es la miniatura
    var k = tam + ':' + id;
    if (urls[k]) return urls[k];
    var b = await J.local.leer('fotos', k);
    if (!b) b = await new Promise(function (res) {
      if (!J.enLinea() || J.viejo) { res(null); return; }
      (espera[tam] = espera[tam] || {})[id] = (espera[tam][id] || []).concat(res);
      clearTimeout(reloj[tam]); reloj[tam] = setTimeout(function () { pedirFotos(tam); }, 60);
    });
    if (!b) return '';
    return urls[k] || (urls[k] = URL.createObjectURL(b));
  };
  async function pedirFotos(tam) {
    var todos = espera[tam] || {}; espera[tam] = {};
    var ids = Object.keys(todos), paso = tam === 'grande' ? 2 : 10, grupos = [];
    while (ids.length) grupos.push(ids.splice(0, paso));
    async function obrero() {
      while (grupos.length) {
        var g = grupos.shift(), r = null;
        try { r = await J.pedir('foto_ver', { ids: g, tam: tam }, 60000); } catch (e) { /* sin foto por ahora */ }
        g.forEach(function (id) {
          var s = r && r.fotos[id], b = s ? deB64(s) : null;
          if (b) J.local.poner('fotos', tam + ':' + id, b);
          todos[id].forEach(function (f) { f(b); });
        });
      }
    }
    await Promise.all([obrero(), obrero(), obrero()]);
    if (tam === 'grande') limpiarFotos();
  }
  /** Trae un video por partes, tres a la vez. avisa(0 a 1); sigue() falso lo detiene. */
  J.traerVideo = async function (id, avisa, sigue) {
    var b = await J.local.leer('fotos', 'video:' + id); if (b) return b;
    var r = await J.pedir('video_ver', { id: id, desde: 0 }, 120000), partes = [deB64(r.parte)], n = Math.ceil(r.tam / r.paso), i = 1, van = 1;
    avisa(van / n);
    async function obrero() { while (i < n && sigue()) { var k = i++, x; try { x = await J.pedir('video_ver', { id: id, desde: k * r.paso }, 120000); } catch (e) { x = await J.pedir('video_ver', { id: id, desde: k * r.paso }, 120000); } partes[k] = deB64(x.parte); avisa(++van / n); } }
    await Promise.all([obrero(), obrero(), obrero()]);
    if (!sigue()) return null;
    b = new Blob(partes, { type: 'video/mp4' });
    if (b.size !== r.tam) throw new Error('El video llegó incompleto.');
    await J.local.poner('fotos', 'video:' + id, b); J.limpiarVideos(id);
    return b;
  };
  /** En el teléfono quedan los cinco últimos videos vistos o subidos y los que faltan por enviar. */
  J.limpiarVideos = async function (id) {
    var uso = J.lsGet('jg_usoVideos', []).filter(function (x) { return x !== id; }); uso.push(id); uso = uso.slice(-5); J.lsSet('jg_usoVideos', uso);
    var pend = J.cola.filter(function (i) { return i.accion === 'video_subir'; }).map(function (i) { return i.datos.id; });
    (await J.local.claves('fotos')).forEach(function (k) { if (k.indexOf('video:') === 0 && uso.concat(pend).indexOf(k.slice(6)) < 0) J.local.quitar('fotos', k); });
  };
  async function limpiarFotos() { // las grandes que ya no caben entre las últimas 80 se vuelven a pedir si hacen falta
    var uso = J.lsGet('jg_usoFotos', []), g = (await J.local.claves('fotos')).filter(function (k) { return k.indexOf('grande:') === 0; });
    var pend = J.cola.filter(function (i) { return i.accion === 'foto_subir'; }).map(function (i) { return 'grande:' + i.datos.id; });
    g.sort(function (a, b) { return uso.indexOf(b) - uso.indexOf(a); }).slice(80).forEach(function (k) { if (pend.indexOf(k) < 0) J.local.quitar('fotos', k); });
  }
  J.ponerFoto = function (img, id, tam) {
    if (tam === 'grande') { var u = J.lsGet('jg_usoFotos', []).filter(function (k) { return k !== 'grande:' + id; }); u.push('grande:' + id); J.lsSet('jg_usoFotos', u.slice(-200)); }
    return J.fotoUrl(id, tam).then(function (u) { if (u) { img.src = u; img.classList.add('lista'); } else img.classList.add('nohay'); return u; });
  };
  J.img = function (id, tam, clase, alt) { var i = el('img', { class: 'foto ' + (clase || ''), alt: alt || '' }); J.ponerFoto(i, id, tam || 'mini'); return i; };
  J.fotosDe = function (f) { return J.t('Fotos').filter(f || Boolean).sort(function (a, b) { return a['Fecha de la foto'] < b['Fecha de la foto'] ? 1 : a['Fecha de la foto'] > b['Fecha de la foto'] ? -1 : a.ID < b.ID ? 1 : -1; }); };

  /* ---------- navegación: #/ruta/parametro ---------- */
  var actual = null, subidas = {};
  J.ir = function (r) { location.hash = '#/' + r; };
  J.pantalla = function (ruta, p) { J.pantallas[ruta] = p; };
  J.ruta = function () { var p = location.hash.replace(/^#\/?/, '').split('/').map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ''; } }); return { r: J.pantallas[p[0]] ? p[0] : 'inicio', p: p.slice(1) }; };
  /** Encabezado verde. volver: ruta a la que regresa si no hay atrás. */
  J.cabeza = function (titulo, sub, volver, extra) {
    return el('header', { class: 'cab' }, [el('div', { class: 'in' }, [
      volver === undefined ? null : el('a', { class: 'volver', href: '#/' + volver, text: volver ? 'Volver' : 'Volver al inicio' }),
      el('div', { class: 'cabfila' }, [el('h1', { text: titulo }), extra]), sub ? el('p', { text: sub }) : null])]);
  };
  function pintar() {
    var r = J.ruta(), p = J.pantallas[r.r], c = $('pantalla');
    $('bitacora').hidden = r.r !== 'bitacora'; c.hidden = r.r === 'bitacora';
    J.vaciar(c);
    try { p.pintar(c, r.p); } catch (e) { console.error(e); J.vaciar(c).appendChild(J.vacio('Esta pantalla tuvo un problema.', 'Volver al inicio', function () { J.ir('inicio'); })); }
    if (J.viejo && p.nueva !== false && !(J.datos && J.datos.huella)) { var m = c.querySelector('main'); if (m) J.vaciar(m).appendChild(J.vacio(FALTA)); }
    document.querySelectorAll('#barra a').forEach(function (a) { var on = a.getAttribute('data-r') === (p.barra || 'inicio'); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = (p.titulo || 'Inicio') + ' · El Jaragual';
  }
  J.repintar = function () { var y = scrollY; pintar(); scrollTo(0, y); };
  /** Repinta solo si nadie está escribiendo ni en medio de algo. */
  J.refrescar = function () {
    var a = document.activeElement, p = J.pantallas[J.ruta().r];
    if (document.querySelector('dialog[open]') || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || p.ocupada) { J.pendientePintar = true; return; }
    J.repintar();
  };
  J.navegar = function () {
    var r = location.hash || '#/inicio';
    document.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
    if (actual) { var v = J.pantallas[actual.replace(/^#\/?/, '').split('/')[0]]; if (v && v.salir) v.salir(); }
    actual = r; pintar(); scrollTo(0, subidas[r] || 0);
  };
  addEventListener('scroll', function () { if (actual) subidas[actual] = scrollY; }, { passive: true });
  J.arrancar = async function () {
    J.datos = normalizar(await J.local.leer('datos', 'todo')); J.huella = J.datos.huella; J.leidoEn = await J.local.leer('datos', 'leido');
    J.datos = JSON.parse(JSON.stringify(J.datos));
    await J.leerCola(); J.cola.forEach(aplicar);
    if (!J.oyendo) { addEventListener('hashchange', J.navegar); J.oyendo = true; }
    J.navegar();
    J.enviar().then(J.leerDatos);
  };
  return J;
})();
