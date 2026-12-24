/* Datos (solo sensores), asistente para conectar uno, archivo de la microSD y programación. */
(function () {
  'use strict';
  var el = J.el, vista = 'semana', lect = {}, pin = {};

  J.estadoSensor = function (s) {
    var u = s['Última señal'], min = J.num(s['Cada cuántos min']) || 30;
    if (!u) return ['Sin instalar', ''];
    var h = (Date.now() - J.ms(u)) / 6e4, mem = s.Equipo === 'memoria';
    if (h > (mem ? 14400 : Math.max(60, min * 3))) return [(mem ? 'Sin datos desde el ' : 'Sin señal desde el ') + J.fecha(u) + ', ' + u.slice(11, 16), 'mal'];
    if (s.Estado === 'raras') return ['Con lecturas raras. Revisa las sondas y los cables.', 'mal'];
    return [(mem ? 'Datos hasta el ' : 'Funcionando. Última lectura: ') + J.fecha(u) + ', ' + u.slice(11, 16), ''];
  };
  function nombreSis(id) { var s = J.uno('Sistemas', id); return s ? s.Nombre : ''; }

  /* ---------- Datos ---------- */
  async function traer(s) {
    var k = s.ID + ':' + vista, sello = s['Última señal'];
    if (lect[k] && lect[k].sello === sello) return;
    if (!lect[k]) { var g = await J.local.leer('datos', 'lect:' + k); if (g) { lect[k] = g; J.refrescar(); if (g.sello === sello) return; } }
    if (!sello) return;
    try { var v = vista, r = await J.pedir('lecturas', { sensor: s.ID, vista: v }, 60000); lect[k] = { sello: sello, puntos: r.puntos, marcas: r.marcas }; J.local.poner('datos', 'lect:' + k, lect[k]); }
    catch (e) { if (lect[k]) return; lect[k] = { sello: sello, error: e.message, puntos: [], marcas: [] }; setTimeout(function () { if (lect[k] && lect[k].error) delete lect[k]; }, 15000); }
    J.refrescar();
  }
  J.pantalla('datos', { titulo: 'Datos', pintar: function (c, p) {
    var l = J.t('Sensores'), s = J.uno('Sensores', p[0]) || l[0], m = el('main', {});
    c.appendChild(J.cabeza('Datos', 'Lo que midan los sensores', '')); c.appendChild(m);
    if (!s) { m.appendChild(el('div', { class: 'vacio', style: 'min-height:260px;border-style:solid;border-width:0 0 2px 2px;border-radius:0;background:repeating-linear-gradient(to bottom,var(--line) 0 1px,transparent 1px 52px)' }, [el('div', { class: 'vt', style: 'background:var(--bg);padding:4px 10px', text: 'Sin sensor todavía' }), J.boton('Conectar un sensor', function () { J.ir('sensor'); }, 'peq')])); m.appendChild(J.botonPreguntar('Datos')); return; }
    if (l.length > 1) m.appendChild(J.opciones(l.map(function (x) { return [x.ID, x.Nombre]; }), s.ID, function (v) { location.replace('#/datos/' + v); }, { class: 'ops c2' }));
    var e = J.estadoSensor(s), cs = J.canales(s);
    m.appendChild(el('div', {}, [el('div', { class: 'titulo', style: 'font-size:34px', text: s.Nombre }), el('div', { class: 'gris', text: cs.map(function (x) { return x.n + (x.p ? ': ' + x.p : ''); }).join(', ') + '. Cada ' + s['Cada cuántos min'] + ' min.' }), el('div', { style: 'font-weight:600' + (e[1] ? ';color:var(--err)' : ''), text: e[0] })]));
    m.appendChild(J.opciones([['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año']], vista, function (v) { vista = v; J.repintar(); }, { class: 'ops c3' }));
    traer(s);
    var d = lect[s.ID + ':' + vista], z = el('div', { style: 'min-height:260px;display:flex;flex-direction:column;gap:22px' }); m.appendChild(z);
    if (!s['Última señal']) z.appendChild(J.vacio('Sin lecturas todavía', s.Equipo === 'memoria' ? 'Subir archivo .CSV' : 'Ver la programación', function () { if (s.Equipo === 'memoria') J.subirCsv(s); else J.ir('programa/' + s.ID); }, 'alto'));
    else if (!d) z.appendChild(J.vacio('Cargando…', '', null, 'alto'));
    else if (d.error || !d.puntos.length) z.appendChild(J.vacio(d.error || 'Sin lecturas en este tiempo', 'Volver a intentar', function () { delete lect[s.ID + ':' + vista]; J.leerDatos(); J.repintar(); }, 'alto'));
    else cs.map(function (x) { return x.u; }).filter(function (u, i, a) { return a.indexOf(u) === i; }).forEach(function (u) { // una gráfica por unidad: nunca dos escalas juntas
      var ser = cs.filter(function (x) { return x.u === u; }).map(function (x) { return { n: x.p || x.n, pts: d.puntos.filter(function (q) { return q[1] === x.n; }).map(function (q) { return q.length > 3 ? [J.ms(q[0]), q[2], q[3], q[4]] : [J.ms(q[0]), q[2]]; }) }; }).filter(function (x) { return x.pts.length; });
      if (ser.length) z.appendChild(J.grafica({ series: ser, u: u, dias: vista !== 'semana', marcas: vista === 'semana' ? d.marcas.map(J.ms) : [] }));
    });
    if (vista !== 'semana' && d && d.puntos.length) z.appendChild(el('div', { class: 'gris', text: 'Promedio de cada día. La sombra va del mínimo al máximo.' }));
    var faltan = J.cola.filter(function (i) { return i.accion === 'lecturas_subir' && i.datos.sensor === s.ID; });
    if (faltan.length) { var tot = faltan[0].datos.de || faltan.length; m.appendChild(el('div', { class: 'caja sol' }, [el('b', { text: 'Subiendo el archivo: ' + (tot - faltan.length) + ' de ' + tot + ' partes' }), el('div', { class: 'prog' }, [el('i', { style: 'width:' + (tot - faltan.length) / tot * 100 + '%' })]), J.boton('Continuar', function () { J.enviar(true); }, 'peq')])); }
    if (s.Equipo === 'memoria' && s['Última señal']) m.appendChild(J.boton('Subir archivo .CSV', function () { J.subirCsv(s); }));
    m.appendChild(el('div', { class: 'dos' }, [el('a', { class: 'btn alt', href: '#/programa/' + s.ID, text: 'Programación' }), el('a', { class: 'btn alt', href: '#/sensor', text: 'Conectar otro' })]));
    m.appendChild(J.botonPreguntar('Datos', s.Sistema));
  } });

  /* ---------- archivo de la microSD ---------- */
  J.subirCsv = function (s) {
    var i = el('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain,text/comma-separated-values,application/vnd.ms-excel', hidden: true });
    i.addEventListener('change', async function () {
      var a = i.files[0]; i.remove(); if (!a) return;
      try { if (a.size > 3e7) throw new Error('El archivo pesa más de 30 MB. Pártelo por meses.'); J.previaCsv(s, a.name, J.csv.abrir(await a.text())); } catch (e) { J.aviso(e.message, 'err'); }
    });
    document.body.appendChild(i); i.click();
  };
  J.previaCsv = function (s, nombre, a) {
    var cs = J.canales(s), mp = J.csv.emparejar(a, cs), z = el('div'), h, r, col = a.enc.map(function (x, i) { return [String(i), x]; });
    function elige(rot, v, f) { var l = J.lista(rot, [['-1', 'Ninguna']].concat(col), String(v)); l.i.addEventListener('change', function () { f(+l.i.value); pinta(); }); return l; }
    function pinta() {
      J.vaciar(z); r = J.csv.leer(a, mp, cs);
      var falta = mp.fecha < 0 || !cs.some(function (c) { return mp.canales[c.n] >= 0; }), quit = [[r.menos127, 'en −127 (sonda desconectada)'], [r.ochentaycinco, 'en 85 (sonda recién prendida)'], [r.sinNumero, 'sin número'], [r.malaFecha, 'con fecha imposible']].filter(function (x) { return x[0]; });
      z.appendChild(el('div', { class: 'gris', text: nombre }));
      var det = el('details', { open: falta || mp.porOrden || cs.some(function (c) { return !(mp.canales[c.n] >= 0); }) }, [el('summary', { text: 'Qué columna es cada cosa' }), elige('Fecha', mp.fecha, function (v) { mp.fecha = v; }), mp.hora >= 0 ? elige('Hora', mp.hora, function (v) { mp.hora = v; }) : null].concat(cs.map(function (c) { return elige(c.n + (c.p ? ' (' + c.p + ')' : ''), mp.canales[c.n] === undefined ? -1 : mp.canales[c.n], function (v) { mp.canales[c.n] = v; }); })));
      z.appendChild(det);
      if (mp.formato !== 'amd') z.appendChild(el('div', { class: 'campo' }, [el('span', { class: 'lab', text: mp.dudoso ? '¿Cómo están las fechas? Escoge.' : 'Fechas' }), J.opciones([['dma', 'Día/mes/año'], ['mda', 'Mes/día/año']], mp.formato, function (v) { mp.formato = v; pinta(); }, { class: 'ops c2' })]));
      if (!r.lecturas.length) { z.appendChild(J.caja('No salen lecturas', 'Revisa las columnas.', 'sol')); return; }
      z.appendChild(el('p', {}, [el('b', { text: J.cifra(r.lecturas.length, 0) + ' lecturas' }), ', del ' + J.fecha(r.lecturas[0][0]) + ' al ' + J.fecha(r.lecturas[r.lecturas.length - 1][0]) + '.' + (r.marcas.length ? ' Reinicios: ' + r.marcas.length + '.' : '')]));
      if (quit.length) z.appendChild(J.caja('Quité ' + J.cifra(quit.reduce(function (t, x) { return t + x[0]; }, 0), 0), quit.map(function (x) { return J.cifra(x[0], 0) + ' ' + x[1]; }).join(', ') + '.', 'sol'));
      var t = {}, hs = []; r.lecturas.some(function (x) { if (!t[x[0]]) { if (hs.length === 5) return true; t[x[0]] = {}; hs.push(x[0]); } t[x[0]][x[1]] = x[2]; return false; });
      z.appendChild(el('div', { class: 'previa' }, [el('table', {}, [el('tr', {}, [el('th', { text: 'Fecha' })].concat(cs.map(function (c) { return el('th', { text: c.p || c.n }); })))].concat(hs.map(function (k) { return el('tr', {}, [el('td', { text: k.slice(0, 16) })].concat(cs.map(function (c) { return el('td', { text: t[k][c.n] === undefined ? '–' : J.cifra(t[k][c.n], 2) }); }))); })))]));
    }
    pinta();
    h = J.hoja('Vista previa', [z, J.boton('Guardar', async function () {
      if (!r.lecturas.length) { h.msg('No hay lecturas para guardar.', 'err'); return; }
      h.cerrar(); var b = J.csv.bloques(r);
      J.csvVa = { sensor: s.ID, partes: b.length, guardadas: 0, repetidas: 0, van: 0 };
      try { for (var i = 0; i < b.length; i++) await J.encolar('lecturas_subir', Object.assign({ sensor: s.ID, de: b.length }, b[i]), 'lecturas', 'csv:' + s.ID + ':' + b[i].lecturas.length + ':' + ((b[i].lecturas[0] || b[i].marcas)[0]) + ':' + i); }
      catch (e) { J.aviso('No cupo en el teléfono. Libera espacio y vuelve a subirlo: nada se repite.', 'err'); }
      await J.leerCola(); J.ir('datos/' + s.ID); J.repintar();
      if (!J.enLinea()) J.aviso('Guardado en el teléfono. Se manda al volver la señal.');
      J.enviar();
    })]);
  };
  BJ.alConfirmar = function (it, r) {
    if (it.accion !== 'lecturas_subir' || !window.document) return;
    J.cola = J.cola.filter(function (x) { return x.clave !== it.clave; });
    var v = J.csvVa;
    if (v && v.sensor === it.datos.sensor) { v.van++; v.guardadas += r.guardadas; v.repetidas += r.repetidas; if (v.van === v.partes) { J.aviso(J.cifra(v.guardadas, 0) + ' lecturas guardadas.' + (v.repetidas ? ' ' + J.cifra(v.repetidas, 0) + ' ya estaban.' : '')); J.csvVa = null; } }
    if (J.ruta().r === 'datos') J.refrescar();
  };

  /* ---------- asistente ---------- */
  var w = null;
  J.pantalla('sensor', { titulo: 'Conectar un sensor', pintar: function (c, p) {
    var l = J.t('Sistemas').filter(function (s) { return s.Estado !== 'Pausado'; });
    if (!w || w.de !== (p[0] || '')) w = { de: p[0] || '', sis: p[0] || '', eq: '', min: '30', nombre: '', canales: [{ n: 'sonda_1', u: '°C', p: '' }] };
    c.appendChild(J.cabeza('Conectar un sensor', '', 'datos')); var m = el('main', {}); c.appendChild(m);
    if (!l.length) { m.appendChild(J.vacio('Primero hace falta un sistema.', 'Crear el primer sistema', function () { J.ir('sistemas/nuevo'); })); return; }
    m.appendChild(el('section', {}, [J.h2('1. Para qué sistema'), J.opciones(l.map(function (s) { return [s.ID, s.Nombre]; }), w.sis, function (v) { w.sis = v; J.repintar(); }, { style: 'margin-top:10px' })]));
    if (!w.sis || !J.uno('Sistemas', w.sis)) return;
    m.appendChild(el('section', {}, [J.h2('2. Qué equipo es'), J.opciones([['wifi', 'Con wifi'], ['memoria', 'Con memoria'], ['mano', 'A mano']], w.eq, function (v) {
      w.eq = v; if (v === 'memoria' && w.canales.length === 1) w.canales = [{ n: 'sonda_1', u: '°C', p: 'centro' }, { n: 'sonda_2', u: '°C', p: 'abajo' }]; J.repintar();
    }, { class: 'ops c3', style: 'margin-top:10px' })]));
    if (!w.eq) return;
    if (w.eq === 'mano') { m.appendChild(J.boton('Medir', function () { J.medir(J.uno('Sistemas', w.sis)); })); return; }
    var s = J.uno('Sistemas', w.sis), msg = el('div', { class: 'msg' }), z = el('div'); this.ocupada = true;
    var nom = J.campo('Nombre', {}, w.nombre || s.Nombre), min = J.campo('Cada cuántos minutos', { inputmode: 'numeric' }, w.min);
    nom.i.addEventListener('input', function () { w.nombre = nom.i.value; }); min.i.addEventListener('input', function () { w.min = min.i.value; });
    function canales() {
      J.vaciar(z); w.canales.forEach(function (k, i) {
        var a = J.campo('Canal', { 'aria-label': 'Nombre del canal' }, k.n), u = J.campo('Unidad', {}, k.u), q = J.campo('Dónde', { placeholder: 'centro' }, k.p);
        [[a, 'n'], [u, 'u'], [q, 'p']].forEach(function (x) { x[0].i.addEventListener('input', function () { k[x[1]] = x[0].i.value; }); });
        z.appendChild(el('div', { class: 'canal' }, [a, u, q, w.canales.length > 1 ? el('button', { type: 'button', class: 'mas', 'aria-label': 'Quitar este canal', text: '×', onclick: function () { w.canales.splice(i, 1); canales(); } }) : el('span')]));
      });
      if (w.canales.length < 8) z.appendChild(J.boton('Agregar un canal', function () { w.canales.push({ n: 'sonda_' + (w.canales.length + 1), u: '°C', p: '' }); canales(); }, 'alt'));
    }
    canales();
    m.appendChild(el('section', {}, [J.h2('3. Qué mide'), z, nom, min]));
    m.appendChild(msg);
    m.appendChild(J.boton('Listo', function () {
      var n = nom.i.value.trim(), mi = J.num(min.i.value), cs = w.canales.map(function (k) { return { n: J.plano(k.n).trim().replace(/[^a-z0-9_]+/g, '_').slice(0, 30), u: k.u.replace(/[|\n]/g, ' ').trim().replace(/^°?c$/i, '°C'), p: k.p.replace(/[|\n]/g, ' ').trim() }; });
      msg.className = 'msg err';
      if (!n || J.carpetaDe(n) !== n) { msg.textContent = 'El nombre va con letras y números.'; return; }
      if (J.t('Sensores').some(function (x) { return J.plano(x.Nombre) === J.plano(n); })) { msg.textContent = 'Ya hay un sensor con ese nombre.'; return; }
      if (!(mi >= 1 && mi <= 1440)) { msg.textContent = 'Los minutos van de 1 a 1.440.'; return; }
      if (cs.some(function (k, i) { return !k.n || cs.map(function (x) { return x.n; }).indexOf(k.n) !== i; })) { msg.textContent = 'Cada canal necesita un nombre distinto.'; return; }
      msg.textContent = '';
      J.conAdmin(async function (pa) {
        var id = w.id = w.id || 'sen-' + J.uuid().slice(0, 13), fila = { Nombre: n, Sistema: w.sis, Equipo: w.eq, Canales: cs.map(function (k) { return [k.n, k.u, k.p].join(' | '); }).join('\n'), 'Cada cuántos min': String(mi) };
        try { var r = await J.pedir('sensor_crear', { id: id, sensor: fila, pinAdmin: pa }); } catch (e) { msg.textContent = e.message; return; }
        J.datos.Sensores.push(Object.assign({ ID: id, 'Última señal': '', Estado: '' }, fila)); w = null; J.pantallas.sensor.ocupada = false;
        J.ir('programa/' + id); J.leerDatos();
        if (r.clave) verSecretos(id, r.clave);
      });
    }));
  }, salir: function () { this.ocupada = false; } });

  function copiar(t, b) { navigator.clipboard.writeText(t).then(function () { var v = b.textContent; b.textContent = 'Copiado'; setTimeout(function () { b.textContent = v; }, 1500); }, function () { J.aviso('El celular no dejó copiar. Usa Descargar.', 'err'); }); }
  function bajar(t, nombre) { var u = URL.createObjectURL(new Blob([t], { type: 'text/plain' })), a = el('a', { href: u, download: nombre }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }
  function verSecretos(id, clave) {
    var t = J.ino.secretos(J.config.url, id, clave);
    setTimeout(function () { J.hoja('secretos.h', [J.caja('Solo se muestra esta vez', 'Descárgalo o cópialo ahora. Si se pierde, se saca una clave nueva.', 'sol'), el('pre', { class: 'codigo', style: 'margin-top:12px', text: t }),
      el('div', { class: 'dos' }, [J.boton('Copiar', function (e) { copiar(t, e.currentTarget); }), J.boton('Descargar', function () { bajar(t, 'secretos.h'); }, 'alt')])]); }, 150);
  }

  /* ---------- programación ---------- */
  var prog = {};
  function generado(s) { return J.ino.generar({ equipo: s.Equipo, nombre: s.Nombre, canales: J.canales(s), minutos: s['Cada cuántos min'], pin: pin[s.ID] || '4' }); }
  J.pareceSecreto = function (t) { // la misma revisión que hace el Apps Script
    t = String(t || '').replace(/\/\*[\s\S]*?\*\//g, ' ');
    return /script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}/.test(t) || /WiFi(Multi)?\s*\.\s*(begin|addAP)\s*\(\s*"[^"]+"\s*,\s*"[^"]+"/i.test(t) || /\b\w*(pass|passwd|password|contrasen|clave|token|secret|pin_app|ssid)\w*\s*(\[\s*\d*\s*\])?\s*(=\s*|\s)"[^"]{4,}"/i.test(t);
  };
  J.pantalla('programa', { titulo: 'Programación', pintar: function (c, p) {
    var s = J.uno('Sensores', p[0]); c.appendChild(J.cabeza('Programación', s ? s.Nombre : '', 'datos' + (s ? '/' + s.ID : ''))); var m = el('main', {}); c.appendChild(m);
    if (!s) { m.appendChild(J.vacio('Ese sensor no está.', 'Conectar un sensor', function () { J.ir('sensor'); })); return; }
    var g = prog[s.ID];
    if (!g) { g = prog[s.ID] = { texto: '', quien: '' }; J.local.leer('datos', 'prog:' + s.ID).then(function (x) { if (x && !g.texto) { Object.assign(g, x); J.refrescar(); } }); J.pedir('programa_versiones', { sensor: s.ID }).then(async function (r) { if (!r.versiones.length) return; var v = r.versiones[0]; if (g.id === v.id || J.cola.some(function (i) { return i.accion === 'programa_guardar' && i.datos.sensor === s.ID; })) return; var x = await J.pedir('programa_leer', { sensor: s.ID, archivo: v.id }); Object.assign(g, { id: v.id, texto: x.texto, quien: v.quien, fecha: v.fecha }); J.local.poner('datos', 'prog:' + s.ID, g); J.refrescar(); }).catch(function () { /* se ve el guardado o el de partida */ }); }
    var texto = g.texto || generado(s), nombre = J.plano(s.Nombre).replace(/[^a-z0-9]+/g, '_') + '.ino', wifi = s.Equipo === 'wifi';
    m.appendChild(el('ol', { class: 'pasos' }, (wifi ? ['Descarga el programa y secretos.h en la misma carpeta.', 'Escribe en secretos.h el nombre y la clave de la red.', 'Cárgalo. La primera lectura aparece en Datos.'] : ['Carga el programa y mete la microSD.', 'Una vez por semana, saca la tarjeta y conéctala al celular.', 'En Datos, toca Subir archivo .CSV.']).map(function (x) { return el('li', { text: x }); })));
    if (!g.texto && J.canales(s).some(function (x) { return x.u === '°C'; })) m.appendChild(el('div', {}, [el('span', { class: 'lab', text: 'Pin de las sondas' + (wifi ? ' (GPIO)' : '') }), J.opciones(J.PINES[s.Equipo], pin[s.ID] || '4', function (v) { pin[s.ID] = v; J.repintar(); })]));
    m.appendChild(el('section', {}, [J.h2(nombre), el('div', { class: 'gris', text: g.texto ? 'Lo puso ' + (J.NOMBRE[g.quien] || g.quien) + ', ' + J.fecha(g.fecha) : 'Programa de partida. Todavía no se ha probado en el equipo.' }), el('pre', { class: 'codigo', style: 'margin-top:10px', tabindex: 0, text: texto }),
      el('div', { class: 'dos' }, [J.boton('Copiar', function (e) { copiar(texto, e.currentTarget); }), J.boton('Descargar', function () { bajar(texto, nombre); }, 'alt'), J.boton('Cambiar', cambiar, 'alt'), J.boton('Versiones', versiones, 'alt')])]));
    function guardar(t) { Object.assign(g, { id: '', texto: t, quien: J.quien(), fecha: J.ahora() }); J.local.poner('datos', 'prog:' + s.ID, g); J.encolar('programa_guardar', { sensor: s.ID, id: 'pr-' + J.uuid().slice(0, 13), texto: t, quien: J.quien() }).then(function () { J.aviso('Guardado'); J.repintar(); J.enviar(); }); }
    function cambiar() {
      var a = J.campo('Pega el programa', { tag: 'textarea', rows: 10, class: 'codigo', spellcheck: 'false' }, texto), f = el('input', { type: 'file', accept: '.ino,.txt,.cpp,text/plain', hidden: true });
      f.addEventListener('change', async function () { if (f.files[0]) a.i.value = await f.files[0].text(); });
      var h = J.hoja('Cambiar el programa', [a, f, J.boton('Subir un archivo .ino', function () { f.click(); }, 'alt'), J.elegirQuien(), J.boton('Guardar', function () {
        if (a.i.value.trim().length < 20) { h.msg('El programa está vacío.', 'err'); return; }
        if (J.pareceSecreto(a.i.value)) { h.msg('Ese código lleva una clave adentro. Pásala a secretos.h y vuelve a pegarlo.', 'err'); return; }
        h.cerrar(); guardar(a.i.value);
      })]);
    }
    function versiones() {
      var ul = el('div', { text: 'Buscando…' }), h = J.hoja('Versiones', [ul, J.boton('Volver al de partida', function () { h.cerrar(); guardar(generado(s)); }, 'alt')]);
      J.pedir('programa_versiones', { sensor: s.ID }).then(function (r) {
        J.vaciar(ul); if (!r.versiones.length) { ul.textContent = 'Solo está el de partida.'; return; }
        r.versiones.forEach(function (v) { ul.appendChild(el('div', { class: 'fila' }, [el('span', { text: J.fecha(v.fecha) + ' ' + v.fecha.slice(11) + ', ' + (J.NOMBRE[v.quien] || v.quien) }), J.boton('Usar', async function () { try { var x = await J.pedir('programa_leer', { sensor: s.ID, archivo: v.id }); h.cerrar(); guardar(x.texto); } catch (e) { h.msg(e.message, 'err'); } }, 'alt peq')])); });
      }).catch(function (e) { ul.textContent = e.message; });
    }
    if (wifi) m.appendChild(el('div', { class: 'dos' }, [J.boton('Clave nueva', function () { if (confirm('El equipo deja de mandar hasta que tenga la clave nueva. ¿Seguir?')) J.conAdmin(async function (pa) { try { verSecretos(s.ID, (await J.pedir('sensor_clave', { sensor: s.ID, pinAdmin: pa })).clave); } catch (e) { J.aviso(e.message, 'err'); } }); }, 'alt'),
      J.boton('Anular la clave', function () { if (confirm('El equipo ya no podrá escribir. ¿Anular?')) J.conAdmin(async function (pa) { try { await J.pedir('sensor_clave', { sensor: s.ID, anular: true, pinAdmin: pa }); J.aviso('Clave anulada'); } catch (e) { J.aviso(e.message, 'err'); } }); }, 'rojo')]));
    m.appendChild(J.borrar('Sensores', s.ID, null, function () { J.ir('datos'); }));
  } });
})();
