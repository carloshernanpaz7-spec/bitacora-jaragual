/* Bitácora El Jaragual — PWA. Funciona sin Claude: solo habla con el Apps Script. */
(function () {
  'use strict';

  var PERSONAS = [['Carlos', 'Carlos'], ['Joan', 'Joan'], ['Johnny', 'Papá']];
  var NOMBRE = { Carlos: 'Carlos', Joan: 'Joan', Johnny: 'Papá' };
  var LS = { quien: 'bj_quien', borrador: 'bj_borrador', cache: 'bj_cache', enviados: 'bj_enviados', respondidas: 'bj_respondidas' };
  var $ = function (id) { return document.getElementById(id); };

  var config = null;
  var quien = 'Carlos', estaban = new Set(['Carlos']), verTodas = false;
  var cache = null; // última respuesta de "leer"

  /* ---------- utilidades ---------- */
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }
  function hoyStr(off) { var d = new Date(); d.setDate(d.getDate() + (off || 0)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fechaBonita(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return s || '';
    return new Date(s + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  function haceCuanto(iso) {
    if (!iso) return '';
    var t = Date.parse(iso.replace(' ', 'T') + (iso.length <= 16 ? ':00-05:00' : ''));
    if (isNaN(t)) return iso;
    var min = Math.round((Date.now() - t) / 60000);
    if (min < 2) return 'hace un momento';
    if (min < 60) return 'hace ' + min + ' minutos';
    var h = Math.round(min / 60);
    if (h < 24) return 'hace ' + h + (h === 1 ? ' hora' : ' horas');
    var d = Math.round(h / 24);
    return 'hace ' + d + (d === 1 ? ' día' : ' días');
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  }
  function el(tag, attrs, hijos) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (hijos || []).forEach(function (h) { if (h) e.appendChild(typeof h === 'string' ? document.createTextNode(h) : h); });
    return e;
  }
  function msg(id, texto, tipo) { var m = $(id); m.textContent = texto || ''; m.className = 'msg' + (tipo ? ' ' + tipo : ''); }
  function enLinea() { return navigator.onLine !== false; }

  /* ---------- configuración (URL + PIN) ---------- */
  function codificar(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function decodificar(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return JSON.parse(decodeURIComponent(escape(atob(s)))); }
  function enlaceConfig() { return location.origin + location.pathname + '#c=' + codificar({ u: config.url, p: config.pin }); }
  function urlValida(u) { return /^https:\/\/script\.google(usercontent)?\.com\/.+/.test(u); }

  async function leerConfigDelHash() {
    var m = location.hash.match(/[#&]c=([A-Za-z0-9_-]+)/);
    if (!m) return false;
    history.replaceState(null, '', location.pathname + location.search); // que el PIN no quede en la barra
    try {
      var o = decodificar(m[1]);
      if (!urlValida(o.u) || !o.p) throw new Error('enlace incompleto');
      config = { url: o.u, pin: String(o.p) };
      await BJ.guardarAjuste('config', config);
      return true;
    } catch (e) {
      alertaSuave('El enlace de configuración no sirve. Pídele a Carlos uno nuevo.');
      return false;
    }
  }
  function alertaSuave(t) { msg('cfgMsg', t, 'err'); }

  function mostrarSetup() {
    $('app').hidden = true; $('setup').hidden = false;
    if (config) { $('cfgUrl').value = config.url; $('cfgPin').value = config.pin; }
  }
  $('cfgGuardar').addEventListener('click', async function () {
    var u = $('cfgUrl').value.trim(), p = $('cfgPin').value.trim();
    if (!urlValida(u)) { msg('cfgMsg', 'La dirección debe empezar por https://script.google.com/', 'err'); return; }
    if (!p) { msg('cfgMsg', 'Falta el PIN.', 'err'); return; }
    var prueba = { url: u, pin: p };
    msg('cfgMsg', 'Probando…');
    try {
      var r = await BJ.llamar(prueba, 'leer', {});
      if (!r.ok) { msg('cfgMsg', r.error || 'No funcionó.', 'err'); return; }
      config = prueba; await BJ.guardarAjuste('config', config);
      guardarCache(r);
      arrancarApp();
    } catch (e) {
      if (e.red) {
        config = prueba; await BJ.guardarAjuste('config', config);
        msg('cfgMsg', 'Guardado. No hay señal para probarlo ahora; se probará al volver la señal.', 'ok');
        setTimeout(arrancarApp, 1500);
      } else msg('cfgMsg', e.message, 'err');
    }
  });

  /* ---------- ajustes ---------- */
  $('abrirAjustes').addEventListener('click', function () {
    $('ajUrl').textContent = config ? config.url.replace(/(\/s\/.{6}).+(.{6}\/exec)$/, '$1…$2') : '';
    $('ajEnlace').hidden = true; msg('ajMsg', '');
    $('ajustes').showModal();
  });
  $('ajCerrar').addEventListener('click', function () { $('ajustes').close(); });
  $('ajCambiar').addEventListener('click', function () { $('ajustes').close(); mostrarSetup(); });
  $('ajCompartir').addEventListener('click', async function () {
    var link = enlaceConfig();
    $('ajEnlace').textContent = link; $('ajEnlace').hidden = false;
    if (navigator.share) {
      try { await navigator.share({ title: 'Bitácora El Jaragual', text: 'Abre este enlace para configurar la bitácora de la finca:', url: link }); return; } catch (e) { /* canceló */ }
    }
    try { await navigator.clipboard.writeText(link); msg('ajMsg', 'Enlace copiado.', 'ok'); } catch (e) { msg('ajMsg', 'Copia el enlace de arriba.'); }
  });

  /* ---------- chips y borrador ---------- */
  function chips(cont, esActivo, alTocar) {
    cont.innerHTML = '';
    PERSONAS.forEach(function (p) {
      cont.appendChild(el('button', { type: 'button', 'aria-pressed': String(esActivo(p[0])), text: p[1], onclick: function () { alTocar(p[0]); pintarChips(); guardarBorrador(); } }));
    });
  }
  function pintarChips() {
    chips($('quien'), function (v) { return v === quien; }, function (v) { quien = v; estaban.add(v); lsSet(LS.quien, v); pintarPalabras(); });
    chips($('estaban'), function (v) { return estaban.has(v); }, function (v) { if (estaban.has(v)) estaban.delete(v); else estaban.add(v); });
  }
  function guardarBorrador() { lsSet(LS.borrador, { fecha: $('fecha').value, estaban: Array.from(estaban), relato: $('relato').value }); }
  function cargarBorrador() {
    quien = lsGet(LS.quien, 'Carlos');
    if (!NOMBRE[quien]) quien = 'Carlos';
    var b = lsGet(LS.borrador, null);
    estaban = new Set(b && b.estaban && b.estaban.length ? b.estaban : [quien]);
    $('fecha').value = (b && b.fecha) || hoyStr();
    if (b && b.relato) $('relato').value = b.relato;
  }
  $('hoy').addEventListener('click', function () { $('fecha').value = hoyStr(); guardarBorrador(); });
  $('ayer').addEventListener('click', function () { $('fecha').value = hoyStr(-1); guardarBorrador(); });
  $('fecha').addEventListener('change', guardarBorrador);
  $('relato').addEventListener('input', guardarBorrador);

  /* ---------- dictado (Web Speech API, es-CO) ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var esIOSInstalada = /iPad|iPhone|iPod/.test(navigator.userAgent) && (navigator.standalone || matchMedia('(display-mode: standalone)').matches);
  var puedeDictar = !!SR && !esIOSInstalada;
  var dictado = null; // { rec, destino, boton, base, acumulado, activo }

  function textoSesion(results) {
    // Junta los resultados finales; tolera el error de Chrome Android que repite el texto acumulado.
    var acc = '';
    for (var i = 0; i < results.length; i++) {
      if (!results[i].isFinal) continue;
      var t = results[i][0].transcript.trim();
      if (!t) continue;
      if (acc && t.toLowerCase().indexOf(acc.toLowerCase()) === 0) acc = t;
      else if (acc && acc.toLowerCase().indexOf(t.toLowerCase()) >= 0) continue;
      else acc = acc ? acc + ' ' + t : t;
    }
    return acc;
  }
  function textoProvisional(results) {
    var s = '';
    for (var i = 0; i < results.length; i++) if (!results[i].isFinal) s += results[i][0].transcript;
    return s.trim();
  }
  function unir(base, extra) { base = base.replace(/\s+$/, ''); return extra ? (base ? base + ' ' + extra : extra) : base; }

  function iniciarDictado(destino, boton, partialEl) {
    if (dictado) { detenerDictado(); return; }
    if (!puedeDictar || !enLinea()) return;
    var rec = new SR();
    rec.lang = 'es-CO'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    dictado = { rec: rec, destino: destino, boton: boton, partial: partialEl, base: destino.value, acumulado: '', activo: true };
    rec.onresult = function (ev) {
      if (!dictado || dictado.rec !== rec) return;
      dictado.acumulado = textoSesion(ev.results);
      destino.value = unir(dictado.base, dictado.acumulado);
      if (partialEl) partialEl.textContent = textoProvisional(ev.results);
      destino.dispatchEvent(new Event('input'));
    };
    rec.onerror = function (ev) {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;
      var t = ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'No hay permiso para usar el micrófono. Revisa los permisos del navegador.' :
        ev.error === 'network' ? 'Sin señal para dictar. Escribe aquí; se enviará cuando vuelva la señal.' : 'El dictado se detuvo. Toca el micrófono otra vez.';
      if (dictado) dictado.activo = false;
      msg('msgEnviar', t, 'err');
    };
    rec.onend = function () {
      if (!dictado || dictado.rec !== rec) return;
      if (dictado.activo && enLinea()) {
        // Chrome corta tras un silencio: se reanuda sin perder lo dicho.
        dictado.base = destino.value; dictado.acumulado = '';
        try { rec.start(); return; } catch (e) { /* sigue y cierra */ }
      }
      cerrarDictado();
    };
    try { rec.start(); } catch (e) { dictado = null; return; }
    boton.classList.add('on'); boton.setAttribute('aria-label', 'Detener dictado');
    if (boton.id === 'mic') $('micTxt').textContent = 'Escuchando… toca para terminar';
    msg('msgEnviar', '');
  }
  function detenerDictado() { if (!dictado) return; dictado.activo = false; try { dictado.rec.stop(); } catch (e) { cerrarDictado(); } }
  function cerrarDictado() {
    if (!dictado) return;
    var b = dictado.boton;
    if (dictado.partial) dictado.partial.textContent = '';
    b.classList.remove('on'); b.setAttribute('aria-label', 'Dictar');
    if (b.id === 'mic') $('micTxt').textContent = 'Toca para dictar';
    dictado = null; guardarBorrador();
  }
  $('mic').addEventListener('click', function () { iniciarDictado($('relato'), $('mic'), $('partial')); });
  $('relato').addEventListener('keydown', function () { if (dictado && dictado.destino === $('relato')) detenerDictado(); });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-dicta]');
    if (b) iniciarDictado($(b.getAttribute('data-dicta')), b, null);
  });

  function pintarSenal() {
    var on = enLinea();
    $('redDot').classList.toggle('no', !on);
    $('redTxt').textContent = on ? 'Con señal' : 'Sin señal: todo se guarda en el teléfono';
    var mostrarMic = puedeDictar && on;
    $('recBox').hidden = !mostrarMic;
    document.querySelectorAll('[data-dicta]').forEach(function (b) { b.hidden = !mostrarMic; });
    var s = $('sinSenal');
    if (!on) { s.hidden = false; s.textContent = 'Sin señal: escribe aquí; se enviará cuando vuelva la señal.'; }
    else if (!puedeDictar) { s.hidden = false; s.textContent = esIOSInstalada ? 'En iPhone, toca el cuadro y usa el micrófono del teclado para dictar.' : 'Este navegador no permite dictar aquí: escribe, o usa el micrófono del teclado.'; }
    else s.hidden = true;
    if (!on && dictado) detenerDictado();
  }

  /* ---------- cola y envío ---------- */
  async function encolar(accion, datos, tipo, clave) {
    await BJ.colaPoner({ clave: clave || uuid(), tipo: tipo, accion: accion, datos: datos, creado: new Date().toISOString(), intentos: 0 });
    pedirSyncFondo();
  }
  function pedirSyncFondo() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(function (reg) { if (reg.sync) return reg.sync.register('enviar-cola'); }).catch(function () { /* no hay sync en este navegador */ });
  }
  var enviandoAhora = false;
  async function enviarPendientes(manual) {
    if (enviandoAhora) return;
    enviandoAhora = true;
    try {
      var r = await BJ.enviarCola();
      if (manual) {
        if (r.sinRed) msg('msgEnviar', 'Sigue sin señal. Los registros siguen guardados en el teléfono.', 'err');
        else if (r.enviados) msg('msgEnviar', 'Enviados: ' + r.enviados + '.', 'ok');
      }
      if (r.enviados) await leer();
    } catch (e) { /* se reintenta luego */ }
    enviandoAhora = false;
    await pintarCola();
  }
  async function pintarCola() {
    var items = await BJ.colaTodos();
    var n = items.length;
    $('avisoCola').hidden = n === 0;
    var conError = items.filter(function (i) { return i.ultimoError; });
    $('avisoColaTxt').textContent = 'Pendiente de enviar (' + n + ')' + (conError.length ? ' · el servidor respondió: ' + conError[0].ultimoError : ': se envía solo cuando haya señal.');
    pintarUltimos(items);
  }
  $('enviarPendientes').addEventListener('click', function () { enviarPendientes(true); });

  $('enviar').addEventListener('click', async function () {
    var relato = $('relato').value.trim();
    if (relato.length < 10) { msg('msgEnviar', 'Cuenta un poco más antes de enviar.', 'err'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test($('fecha').value)) { msg('msgEnviar', 'Falta la fecha de la visita.', 'err'); return; }
    if (dictado) detenerDictado();
    var reg = { id: uuid(), fechaVisita: $('fecha').value, registra: quien, estaban: Array.from(estaban), relato: relato };
    $('enviar').disabled = true;
    try {
      await encolar('enviar', { registro: reg }, 'registro', reg.id); // primero al teléfono: nunca se pierde
    } catch (e) {
      $('enviar').disabled = false;
      msg('msgEnviar', 'No se pudo guardar en el teléfono. No borres el texto e intenta otra vez.', 'err');
      return;
    }
    var enviados = lsGet(LS.enviados, {});
    enviados[reg.id] = { fecha: reg.fechaVisita, registra: reg.registra, resumen: relato.slice(0, 200), enviado: new Date().toISOString() };
    lsSet(LS.enviados, enviados);
    $('relato').value = ''; lsDel(LS.borrador); guardarBorrador();
    var r = await BJ.enviarCola().catch(function () { return { sinRed: true }; });
    $('enviar').disabled = false;
    var sigue = (await BJ.colaTodos()).some(function (i) { return i.clave === reg.id; });
    if (!sigue) { msg('msgEnviar', 'Recibido, se ordena pronto.', 'ok'); leer(); }
    else msg('msgEnviar', r.sinRed ? 'Guardado en el teléfono. Pendiente de enviar: se manda solo cuando vuelva la señal.' : 'Guardado en el teléfono, pero el servidor no lo recibió todavía. Se reintenta solo.', 'err');
    await pintarCola();
  });

  /* ---------- lectura de la bitácora ---------- */
  function guardarCache(r) { cache = r; cache.leidoEn = new Date().toISOString(); lsSet(LS.cache, cache); }
  async function leer() {
    if (!config) return;
    try {
      var r = await BJ.llamar(config, 'leer', {});
      if (!r.ok) {
        msg('msgUltimos', r.error || 'No se pudo leer la bitácora.', 'err');
        if (r.pin === false) msg('msgUltimos', 'El PIN no coincide. Pídele a Carlos un enlace de configuración nuevo.', 'err');
        return;
      }
      guardarCache(r);
      // Limpia lo que el servidor ya procesó o ya conoce
      var env = lsGet(LS.enviados, {});
      (r.procesados || []).forEach(function (p) { delete env[p.id]; });
      Object.keys(env).forEach(function (id) { if (Date.now() - Date.parse(env[id].enviado) > 30 * 86400000) delete env[id]; });
      lsSet(LS.enviados, env);
      var resp = lsGet(LS.respondidas, []);
      var vivas = (r.palabras || []).map(function (p) { return p.id + '|' + p.palabra; });
      lsSet(LS.respondidas, resp.filter(function (k) { return vivas.indexOf(k) >= 0; }));
      msg('msgUltimos', '');
    } catch (e) {
      if (cache && cache.leidoEn) msg('msgUltimos', 'Sin señal. Mostrando lo guardado el ' + new Date(cache.leidoEn).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) + '.');
      else msg('msgUltimos', 'Sin señal y todavía no hay registros guardados en este teléfono.');
    }
    pintarTodo();
  }

  async function pintarTodo() { pintarProcesador(); pintarPalabras(); await pintarCola(); }

  function pintarProcesador() {
    var a = $('avisoProcesador');
    var p = cache && cache.procesador;
    if (!p) { a.hidden = true; return; }
    if (p.estado === 'detenido') {
      a.className = 'aviso rojo'; a.textContent = p.mensaje || 'Procesador detenido: hay que volver a iniciar sesión en Claude Code en el computador de Carlos'; a.hidden = false;
      a.appendChild(el('div', { class: 'small', text: 'Los relatos no se pierden: quedan en la bandeja hasta que se arregle.' }));
      return;
    }
    if (p.estado === 'error' && p.mensaje) { a.className = 'aviso amarillo'; a.textContent = 'El procesador tuvo un problema: ' + p.mensaje; a.hidden = false; return; }
    var hayPend = cache.bandeja && cache.bandeja.some(function (b) { return b.estado === 'pendiente'; });
    var t = p.ultimaRevision ? Date.parse(p.ultimaRevision.replace(' ', 'T') + ':00-05:00') : NaN;
    if (hayPend && !p.modoNube && (!isNaN(t) && Date.now() - t > 2 * 86400000)) {
      a.className = 'aviso amarillo';
      a.textContent = 'El computador de Carlos no revisa la bandeja desde ' + haceCuanto(p.ultimaRevision) + '. Los relatos esperan; no se pierden.';
      a.hidden = false; return;
    }
    a.hidden = true;
  }

  function itemRegistro(cab, etiqueta, claseTag, textos) {
    var meta = el('div', { class: 'meta' }, [el('b', { text: cab })]);
    if (etiqueta) meta.appendChild(el('span', { class: 'tag ' + (claseTag || ''), text: etiqueta }));
    var li = el('li', {}, [meta]);
    textos.forEach(function (t) { if (t && t[1] && t[1] !== '—') li.appendChild(el('p', { text: t[0] + t[1] })); });
    return li;
  }

  function pintarUltimos(cola) {
    var ul = $('ultimos'); ul.innerHTML = '';
    var vistos = {};
    // 1) en la cola del teléfono
    (cola || []).filter(function (i) { return i.tipo === 'registro'; }).forEach(function (i) {
      var r = i.datos.registro; vistos[r.id] = 1;
      ul.appendChild(itemRegistro(fechaBonita(r.fechaVisita) + ' · ' + NOMBRE[r.registra], 'pendiente de enviar', 'tierra', [['', r.relato.slice(0, 200) + (r.relato.length > 200 ? '…' : '')]]));
    });
    // 2) en la Bandeja del servidor (por ordenar / error)
    var bandeja = (cache && cache.bandeja) || [];
    bandeja.forEach(function (b) {
      if (vistos[b.id]) return; vistos[b.id] = 1;
      var err = b.estado === 'error';
      ul.appendChild(itemRegistro(fechaBonita(b.fechaVisita) + ' · ' + (NOMBRE[b.registra] || b.registra), err ? 'no se pudo ordenar' : 'por ordenar', err ? 'rojo' : '',
        [['', b.resumen], err ? ['Carlos lo revisa: ', b.error] : null]));
    });
    // 3) enviados desde este teléfono que el servidor aún no lista (respuesta vieja en caché)
    var env = lsGet(LS.enviados, {});
    var procesados = ((cache && cache.procesados) || []).map(function (p) { return p.id; });
    Object.keys(env).forEach(function (id) {
      if (vistos[id] || procesados.indexOf(id) >= 0) return;
      var e = env[id];
      if (cache && cache.leidoEn && cache.leidoEn > e.enviado) return; // el servidor ya lo conocía y no está pendiente
      ul.appendChild(itemRegistro(fechaBonita(e.fecha) + ' · ' + NOMBRE[e.registra], 'por ordenar', '', [['', e.resumen]]));
    });
    // 4) los 8 más recientes de la bitácora
    var ult = (cache && cache.ultimos) || [];
    ult.forEach(function (r) {
      ul.appendChild(itemRegistro(r.visita + ' · ' + (NOMBRE[r.registra] || r.registra), fechaBonita(r.fecha), 'tierra',
        [['', r.hecho], ['Cosecha: ', r.cosecha], ['Compras: ', r.compras]]));
    });
    if (!ul.children.length) ul.appendChild(el('li', { class: 'empty', text: cache ? 'Todavía no hay registros en la bitácora.' : 'Sin datos todavía. Se cargan cuando haya señal.' }));
  }

  /* ---------- palabras por confirmar ---------- */
  function resaltar(frase, palabra) {
    var p = el('div', { class: 'frase' });
    var i = frase.toLowerCase().indexOf(palabra.toLowerCase());
    if (i < 0) { p.textContent = frase || palabra; return p; }
    p.appendChild(document.createTextNode('«' + frase.slice(0, i)));
    p.appendChild(el('mark', { text: frase.slice(i, i + palabra.length) }));
    p.appendChild(document.createTextNode(frase.slice(i + palabra.length) + '»'));
    return p;
  }
  function pintarPalabras() {
    var ul = $('palabras'); ul.innerHTML = '';
    var resp = lsGet(LS.respondidas, []);
    var todas = ((cache && cache.palabras) || []).filter(function (p) { return resp.indexOf(p.id + '|' + p.palabra) < 0; });
    var lista = verTodas ? todas : todas.filter(function (p) { return p.registra === quien; });
    $('nPalabras').textContent = lista.length;
    $('palabrasDe').textContent = verTodas ? 'Mostrando las de todos.' : 'Mostrando las de los registros de ' + NOMBRE[quien] + '.' + (todas.length > lista.length ? ' Hay ' + (todas.length - lista.length) + ' de otras personas.' : '');
    if (!lista.length) { ul.appendChild(el('li', { class: 'empty', text: 'No hay palabras por confirmar.' })); return; }
    lista.forEach(function (p) {
      var li = el('li', {}, [
        el('div', { class: 'meta' }, [el('b', { text: '«' + p.palabra + '»' }), el('span', { text: p.visita + ' · ' + (NOMBRE[p.registra] || p.registra) })]),
        resaltar(p.frase, p.palabra),
        el('div', { class: 'small', text: '¿Qué palabra era?' }),
      ]);
      var sugs = el('div', { class: 'sugs' });
      p.sugerencias.forEach(function (s) { sugs.appendChild(el('button', { class: 'chip', type: 'button', text: s, onclick: function () { responder(p, 'sugerencia', s, ''); } })); });
      sugs.appendChild(el('button', { class: 'chip', type: 'button', text: 'Está bien así', onclick: function () { responder(p, 'asi', p.palabra, ''); } }));
      var panelId = 'exp-' + Math.random().toString(36).slice(2);
      sugs.appendChild(el('button', { class: 'chip', type: 'button', text: 'Ninguna: la explico', onclick: function () { var x = $(panelId); x.hidden = !x.hidden; } }));
      li.appendChild(sugs);
      var inp = el('input', { type: 'text', value: p.palabra, autocomplete: 'off', id: panelId + '-w' });
      var ta = el('textarea', { rows: '3', id: panelId + '-t', placeholder: 'Ej. es el abono de cerdo que traemos de…' });
      var micB = el('button', { class: 'mic peq', type: 'button', 'data-dicta': panelId + '-t', 'aria-label': 'Dictar qué significa' });
      micB.innerHTML = $('mic').innerHTML; micB.hidden = !(puedeDictar && enLinea());
      li.appendChild(el('div', { class: 'panel', id: panelId, hidden: '' }, [
        el('label', { class: 'lab', for: panelId + '-w', text: '¿Cómo se dice bien?' }), inp,
        el('label', { class: 'lab', for: panelId + '-t', text: '¿Qué significa?' }),
        el('div', { class: 'row', style: 'align-items:flex-start;flex-wrap:nowrap' }, [ta, micB]),
        el('button', { class: 'btn', type: 'button', text: 'Guardar respuesta', onclick: function () {
          if (!inp.value.trim() && !ta.value.trim()) return;
          responder(p, 'explica', inp.value.trim() || p.palabra, ta.value.trim());
        } }),
      ]));
      ul.appendChild(li);
    });
  }
  async function responder(p, tipo, valor, significado) {
    if (dictado) detenerDictado();
    await encolar('responder', { id: p.id, palabra: p.palabra, tipo: tipo, valor: valor, significado: significado, respondio: quien }, 'respuesta');
    var resp = lsGet(LS.respondidas, []); resp.push(p.id + '|' + p.palabra); lsSet(LS.respondidas, resp);
    pintarPalabras();
    enviarPendientes(false);
  }
  $('verTodas').addEventListener('click', function () { verTodas = !verTodas; this.setAttribute('aria-pressed', String(verTodas)); this.textContent = verTodas ? 'Ver solo las mías' : 'Ver las de todos'; pintarPalabras(); });
  $('abrirGlosario').addEventListener('click', function () { $('formGlosario').hidden = !$('formGlosario').hidden; if (!$('formGlosario').hidden) $('gTermino').focus(); });
  $('gGuardar').addEventListener('click', async function () {
    var t = $('gTermino').value.trim();
    if (!t) { msg('gMsg', 'Escribe la palabra.', 'err'); return; }
    await encolar('glosario', { termino: t, variantes: $('gVariantes').value.trim(), que: $('gQue').value.trim(), agregadoPor: quien }, 'glosario');
    $('gTermino').value = ''; $('gVariantes').value = ''; $('gQue').value = '';
    msg('gMsg', 'Guardada. Se envía al glosario.', 'ok');
    enviarPendientes(false);
  });

  /* ---------- arranque ---------- */
  function arrancarApp() {
    $('setup').hidden = true; $('app').hidden = false;
    cargarBorrador(); pintarChips(); pintarSenal();
    cache = lsGet(LS.cache, null);
    pintarTodo();
    enviarPendientes(false).then(leer);
  }

  window.addEventListener('online', function () { pintarSenal(); enviarPendientes(false).then(leer); });
  window.addEventListener('offline', pintarSenal);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && config) enviarPendientes(false).then(leer); });
  setInterval(function () { if (config && document.visibilityState === 'visible') enviarPendientes(false); }, 45000);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { /* sin caché sin señal */ });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});

  (async function () {
    var desdeEnlace = await leerConfigDelHash();
    if (!config) { try { config = await BJ.leerAjuste('config'); } catch (e) { config = null; } }
    if (!config) { mostrarSetup(); return; }
    arrancarApp();
    if (desdeEnlace) msg('msgEnviar', 'Listo: este teléfono quedó conectado a la bitácora.', 'ok');
  })();
})();
