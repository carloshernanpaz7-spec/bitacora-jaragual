/* Cola local (IndexedDB) y llamadas al Apps Script.
   Se carga en la página y en el service worker (importScripts), para que
   Android pueda enviar los pendientes en segundo plano. */
var BJ = (function () {
  'use strict';
  var DB = 'bitacora-jaragual', VERSION = 1;
  var dbPromesa = null;

  function abrir() {
    if (dbPromesa) return dbPromesa;
    dbPromesa = new Promise(function (res, rej) {
      var r = indexedDB.open(DB, VERSION);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains('cola')) db.createObjectStore('cola', { keyPath: 'clave' });
        if (!db.objectStoreNames.contains('ajustes')) db.createObjectStore('ajustes');
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { dbPromesa = null; rej(r.error); };
    });
    return dbPromesa;
  }

  function pedir(store, modo, f) {
    return abrir().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, modo);
        var req = f(t.objectStore(store));
        var valor;
        if (req) req.onsuccess = function () { valor = req.result; };
        t.oncomplete = function () { res(valor); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('Transacción abortada')); };
      });
    });
  }

  var api = {
    leerAjuste: function (k) { return pedir('ajustes', 'readonly', function (s) { return s.get(k); }); },
    guardarAjuste: function (k, v) { return pedir('ajustes', 'readwrite', function (s) { return s.put(v, k); }); },
    borrarAjuste: function (k) { return pedir('ajustes', 'readwrite', function (s) { return s.delete(k); }); },
    colaPoner: function (item) { return pedir('cola', 'readwrite', function (s) { return s.put(item); }); },
    colaQuitar: function (clave) { return pedir('cola', 'readwrite', function (s) { return s.delete(clave); }); },
    colaTodos: function () {
      return pedir('cola', 'readonly', function (s) { return s.getAll(); }).then(function (l) {
        return (l || []).sort(function (a, b) { return a.creado < b.creado ? -1 : 1; });
      });
    },
  };

  /** Llama al Apps Script. Lanza Error con .red=true si es un problema de conexión. */
  api.llamar = function (config, accion, datos, msTimeout) {
    if (!config || !config.url || !config.pin) return Promise.reject(Object.assign(new Error('La app no está configurada'), { config: true }));
    var cuerpo = { accion: accion, pin: config.pin };
    Object.keys(datos || {}).forEach(function (k) { cuerpo[k] = datos[k]; });
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var reloj = setTimeout(function () { if (ctl) ctl.abort(); }, msTimeout || 25000);
    return fetch(config.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // petición simple: sin preflight CORS
      body: JSON.stringify(cuerpo),
      redirect: 'follow',
      cache: 'no-store',
      signal: ctl ? ctl.signal : undefined,
    }).then(function (r) {
      clearTimeout(reloj);
      if (!r.ok) throw Object.assign(new Error('El servidor respondió ' + r.status), { red: true });
      return r.text().then(function (t) {
        var j;
        try { j = JSON.parse(t); } catch (e) {
          throw Object.assign(new Error('Respuesta inesperada del servidor (¿URL equivocada o script sin publicar para "cualquier persona"?)'), { red: false });
        }
        return j;
      });
    }, function (e) {
      clearTimeout(reloj);
      throw Object.assign(new Error('Sin conexión con la bitácora'), { red: true, causa: e });
    });
  };

  /* ---------- videos: van por partes y siguen donde quedaron ---------- */
  var PARTE = 2097152;
  function leerVideo(id) {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('jaragual-datos', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('datos'); r.result.createObjectStore('fotos'); };
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () { var d = r.result, q = d.transaction('fotos', 'readonly').objectStore('fotos').get('video:' + id); q.onsuccess = function () { d.close(); res(q.result); }; q.onerror = function () { d.close(); rej(q.error); }; };
    });
  }
  function aB64(b) { return new Promise(function (res, rej) { var f = new FileReader(); f.onload = function () { res(String(f.result).split(',')[1] || ''); }; f.onerror = function () { rej(f.error); }; f.readAsDataURL(b); }); }
  async function subirVideo(config, it, entretanto) {
    var v = await leerVideo(it.datos.id), desde = -1, quieto = 0;
    if (!v) return { ok: false, error: 'El video ya no está en el teléfono' };
    for (;;) {
      var d = Object.assign({}, it.datos, { tam: v.size, desde: Math.max(0, desde), parte: desde < 0 ? '' : await aB64(v.slice(desde, desde + PARTE)) }); // la primera solo pregunta por dónde va
      if (desde >= 0 && desde + PARTE < v.size) delete d.mini;
      var r = await api.llamar(config, 'video_subir', d, 180000);
      if (!r || !r.ok || r.listo) return r;
      if (!(r.sigue >= 0)) return { ok: false, error: 'El servidor no recibió el video' };
      if (r.sigue <= desde && ++quieto > 4) return { ok: false, error: 'El video no avanza' };
      desde = r.sigue;
      if (api.alAvanzar) api.alAvanzar(it, desde / v.size);
      await entretanto();
    }
  }

  var enviando = null;
  /** Envía todo lo que haya en la cola. Nunca borra un elemento que no confirmó el servidor. */
  api.enviarCola = function () {
    if (enviando) return enviando;
    enviando = (async function () {
      var config = await api.leerAjuste('config');
      var enviados = 0, fallidos = 0, sinRed = false, parar = false, vistos = {};
      function esVideo(it) { return it.accion === 'video_subir'; }
      /** Manda lo que falte. Los videos van de últimos, y entre parte y parte sale lo que haya entrado. */
      async function tanda(conVideos) {
        var items = (await api.colaTodos()).filter(function (it) { return !vistos[it.clave] && (conVideos || !esVideo(it)); });
        items.sort(function (a, b) { return esVideo(a) - esVideo(b); });
        for (var i = 0; i < items.length && !parar; i++) if (!vistos[items[i].clave]) { vistos[items[i].clave] = 1; await uno(items[i]); }
      }
      async function uno(it) {
        try {
          var r = esVideo(it) ? await subirVideo(config, it, function () { return tanda(false); }) : await api.llamar(config, it.accion, it.datos, it.accion === 'foto_subir' ? 120000 : 40000);
          if (r && r.ok) { await api.colaQuitar(it.clave); enviados++; if (api.alConfirmar) api.alConfirmar(it, r); return; }
          it.intentos = (it.intentos || 0) + 1;
          it.ultimoError = (r && r.error) || 'Error desconocido';
          await api.colaPoner(it);
          fallidos++;
          if (r && r.pin === false) parar = true; // PIN malo: no tiene sentido seguir
        } catch (e) {
          if (e.red || e.config) { sinRed = parar = true; return; }
          it.intentos = (it.intentos || 0) + 1;
          it.ultimoError = e.message;
          await api.colaPoner(it);
          fallidos++;
        }
      }
      await tanda(true);
      var quedan = (await api.colaTodos()).length;
      return { enviados: enviados, fallidos: fallidos, sinRed: sinRed, quedan: quedan };
    })().finally(function () { enviando = null; });
    return enviando;
  };

  return api;
})();
