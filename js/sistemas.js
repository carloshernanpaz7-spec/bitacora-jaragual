/* Sistemas: lista, ficha igual para todos, medidas, tareas y gráficas. Compost y Lombricompost suman lo suyo. */
(function () {
  'use strict';
  var el = J.el, svg = J.svg;

  /* ---------- medidas de un sistema: "nombre | unidad | mín | máx | qué hacer", una por línea ---------- */
  J.medidas = function (s) {
    return String((s && s.Medidas) || '').split('\n').map(function (l) { var p = l.split('|').map(function (x) { return x.trim(); }); return { n: p[0], u: p[1] || '', min: J.num(p[2]), max: J.num(p[3]), que: p.slice(4).join('|').trim() }; }).filter(function (m) { return m.n; });
  };
  J.medidasTexto = function (l) { return l.map(function (m) { return [m.n, m.u, m.min === null ? '' : m.min, m.max === null ? '' : m.max, m.que || ''].map(function (x) { return String(x === undefined ? '' : x).replace(/[|\n]/g, ' ').trim(); }).join(' | '); }).join('\n'); };
  J.mediciones = function (id, medida) {
    return J.t('Mediciones').filter(function (m) { return m.Sistema === id && m.Estado !== 'por confirmar' && (!medida || J.plano(m.Medida) === J.plano(medida)); })
      .sort(function (a, b) { return a['Fecha y hora'] < b['Fecha y hora'] ? 1 : a['Fecha y hora'] > b['Fecha y hora'] ? -1 : 0; });
  };
  function conUnidad(m) { return m.Valor + (m.Unidad ? ' ' + m.Unidad : ''); }
  J.ultimoDato = function (id) { var m = J.mediciones(id)[0]; return m ? m.Medida + ': ' + conUnidad(m) + (m.Punto ? ', ' + m.Punto : '') + ', el ' + J.fecha(m['Fecha y hora']) : ''; };
  J.pendientes = function (id) { return J.t('Tareas').filter(function (t) { return t.Estado !== 'Hecha' && (!id || t.Sistema === id); }); };
  /** Relatos de la bitácora que hablan del sistema. */
  function historia(s) {
    var claves = { Compost: ['compost', 'pila', 'compostaje'], Lombrices: ['lombri'], Siembra: [] }[s.Tipo] || [];
    claves = claves.concat([J.plano(s.Nombre)]);
    var toca = function (t) { t = J.plano(t); return claves.some(function (k) { return k.length > 3 && t.indexOf(k) >= 0; }); };
    return J.registros().map(function (r) {
      var fr = [r.hecho, r.observaciones].join('. ').split(/(?<=[.\n])\s+/).filter(toca);
      return fr.length ? { f: r.fecha, t: fr.join(' ') } : null;
    }).filter(Boolean);
  }

  /* ---------- quién llena: se recuerda en el teléfono ---------- */
  J.elegirQuien = function () {
    var d = el('div', { class: 'campo' });
    (function pinta() { J.vaciar(d); d.appendChild(el('span', { class: 'lab', text: 'Quién' })); d.appendChild(J.opciones(J.PERSONAS, J.quien(), function (v) { J.lsSet('bj_quien', v); pinta(); }, { class: 'ops c3' })); })();
    return d;
  };

  /* ---------- medir ---------- */
  J.medir = function (s, medida, valor, punto) {
    var ms = J.medidas(s); if (!ms.length) ms = J.TIPOS.Otro.map(function (t) { return { n: t[0], u: t[1], min: null, max: null }; });
    var m = ms.filter(function (x) { return x.n === medida; })[0] || ms[0];
    var zona = el('div'), cv = J.campo('Valor', { inputmode: 'decimal' }, valor), cp = J.campo('En qué parte (opcional)', { placeholder: s.Tipo === 'Compost' ? 'centro, arriba o abajo' : '' }, punto), cf = J.campo('Cuándo', { type: 'datetime-local' }, J.ahora().replace(' ', 'T'));
    function pinta() { J.vaciar(zona); if (ms.length > 1) zona.appendChild(J.opciones(ms.map(function (x) { return x.n; }), m.n, function (v) { m = ms.filter(function (x) { return x.n === v; })[0]; pinta(); cv.i.focus(); })); cv.querySelector('label').textContent = m.n + (m.u ? ' (' + m.u + ')' : ''); cv.i.setAttribute('inputmode', m.u ? 'decimal' : 'text'); }
    pinta();
    var h = J.hoja('Medir: ' + s.Nombre, [zona, cv, cp, cf, J.elegirQuien(), J.boton('Guardar', async function () {
      var v = cv.i.value.trim(), n = J.num(v);
      if (!v) { h.msg('Escribe el valor.', 'err'); return; }
      if (m.u && n === null) { h.msg('Escribe solo el número.', 'err'); return; }
      if (!cf.i.value) { h.msg('Falta la fecha.', 'err'); return; }
      h.cerrar();
      await J.guardar({ tabla: 'Mediciones', fila: { ID: 'med-' + J.uuid(), 'Fecha y hora': cf.i.value.replace('T', ' '), Sistema: s.ID, Medida: m.n, Valor: n === null ? v : String(n), Unidad: m.u, Punto: cp.i.value.trim(), Origen: 'mano', Registra: J.quien() } }, fueraDeRango(m, n));
    })]);
    cv.i.focus();
  };
  function fueraDeRango(m, n) {
    if (n === null || (m.min === null && m.max === null)) return '';
    return (m.min !== null && n < m.min) || (m.max !== null && n > m.max) ? 'Guardado. Fuera de lo normal' + (m.que ? ': ' + m.que : '.') : '';
  }

  /* ---------- tareas ---------- */
  J.nuevaTarea = function (sis, t, ini) { // ini: lo que ya viene escrito en una tarea nueva
    ini = t || ini;
    var a = J.campo('Qué hay que hacer', {}, ini && ini['Título']), b = J.campo('Por qué (opcional)', { tag: 'textarea', rows: 2 }, ini && ini['Por qué']);
    var c = J.lista('Sistema', [['', 'Ninguno']].concat(J.t('Sistemas').map(function (s) { return [s.ID, s.Nombre]; })), (t && t.Sistema) || sis || '');
    var h = J.hoja(t ? 'Cambiar tarea' : 'Nueva tarea', [a, b, c, J.boton('Guardar', function () {
      if (!a.i.value.trim()) { h.msg('Escribe qué hay que hacer.', 'err'); return; }
      var f = { ID: t ? t.ID : 't-' + J.uuid(), 'Título': a.i.value.trim(), 'Por qué': b.i.value.trim(), Sistema: c.i.value };
      if (!t) Object.assign(f, { Para: 'Próxima subida', Estado: 'Pendiente', 'Creada por': J.quien(), Fecha: J.hoy() });
      h.cerrar(); J.guardar({ tabla: 'Tareas', fila: f });
    }), t ? J.borrar('Tareas', t.ID, h) : null]);
    a.i.focus();
  };
  J.itemTarea = function (t) {
    var ya = t.Estado === 'Hecha';
    return el('div', { class: 'tareaf' }, [el('button', { type: 'button', class: 'tarea', 'aria-pressed': String(ya), onclick: function () { J.guardar({ tabla: 'Tareas', fila: { ID: t.ID, Estado: ya ? 'Pendiente' : 'Hecha', 'Hecha por': ya ? '' : J.quien(), Fecha: J.hoy() } }, ya ? 'Vuelve a la lista' : 'Hecha'); } }, [
      el('span', { class: 'check' }, [svg('svg', { width: 18, height: 18, viewBox: '0 0 18 18', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round' }, [svg('path', { d: 'M3 9l4 5 8-10' })])]),
      el('span', {}, [el('b', { text: t['Título'] }), t['Por qué'] || null])]), el('button', { type: 'button', class: 'mas', 'aria-label': 'Cambiar la tarea', text: '⋯', onclick: function () { J.nuevaTarea('', t); } })]);
  };
  /** Botón de borrar: pide el PIN de Carlos y archiva. */
  J.borrar = function (tabla, id, h, despues) {
    return J.boton('Borrar', function () { J.conAdmin(async function (pin) {
      if (!confirm('¿Borrar? Queda archivado en la hoja.')) return;
      try { await J.pedir('archivar', { tabla: tabla, id: id, pinAdmin: pin }); } catch (e) { J.aviso(e.message, 'err'); return; }
      if (h) h.cerrar();
      J.datos[tabla] = J.datos[tabla].filter(function (f) { return f.ID !== id; });
      if (despues) despues(); else J.repintar();
      J.leerDatos();
    }); }, 'rojo');
  };

  /* ---------- gráfica: líneas con toque para ver el dato y tabla de números ---------- */
  J.ms = function (t) { t = String(t); return Date.parse(t.slice(0, 10) + 'T' + (t.length > 10 ? t.slice(11, 16) : '12:00') + ':00'); };
  /** o: {series:[{n, pts:[[ms, valor]]}], u, min, max, marcas:[ms]} */
  J.grafica = function (o) {
    var W = 358, H = 230, L = 40, R = 12, T = 12, B = 30, todos = [].concat.apply([], o.series.map(function (s) { return s.pts; }));
    var x0 = Math.min.apply(0, todos.map(function (p) { return p[0]; })), x1 = Math.max.apply(0, todos.map(function (p) { return p[0]; }));
    var ys = todos.map(function (p) { return p[1]; }).concat(todos.filter(function (p) { return p.length > 2; }).reduce(function (t, p) { t.push(p[2], p[3]); return t; }, [])).concat([o.min, o.max].filter(function (v) { return typeof v === 'number'; }));
    var y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
    if (x0 === x1) { x0 -= 432e5; x1 += 432e5; }
    var paso = Math.pow(10, Math.floor(Math.log10((y1 - y0) || 1))); while ((y1 - y0) / paso > 4) paso *= paso.toString()[0] === '2' ? 2.5 : 2;
    y0 = Math.floor(y0 / paso) * paso; y1 = Math.ceil(y1 / paso) * paso; if (y0 === y1) { y0 -= paso; y1 += paso; }
    var X = function (v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }, Y = function (v) { return H - B - (v - y0) / (y1 - y0) * (H - T - B); };
    var g = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Gráfica de ' + o.series.map(function (s) { return s.n; }).join(' y ') });
    if (typeof o.min === 'number' && typeof o.max === 'number') g.appendChild(svg('rect', { x: L, y: Y(o.max), width: W - L - R, height: Math.max(0, Y(o.min) - Y(o.max)), fill: 'var(--suave)' }));
    for (var v = y0; v <= y1 + paso / 9; v += paso) { g.appendChild(svg('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: 'var(--line)' })); g.appendChild(svg('text', { x: L - 6, y: Y(v) + 5, 'text-anchor': 'end', text: J.cifra(v, 2) })); }
    var corto = x1 - x0 < 1728e5, rot = function (t) { var d = new Date(t); return x1 - x0 > 26e9 ? J.MESES[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear() : corto ? J.dos(d.getHours()) + ':' + J.dos(d.getMinutes()) : d.getDate() + ' ' + J.MESES[d.getMonth()].slice(0, 3); };
    [[x0, 'start'], [(x0 + x1) / 2, 'middle'], [x1, 'end']].forEach(function (p) { g.appendChild(svg('text', { x: X(p[0]), y: H - 8, 'text-anchor': p[1], text: rot(p[0]) })); });
    (o.marcas || []).filter(function (t) { return t >= x0 && t <= x1; }).forEach(function (t) { g.appendChild(svg('line', { x1: X(t), x2: X(t), y1: T, y2: H - B, stroke: 'var(--soil)', 'stroke-dasharray': '3 4' })); });
    o.series.forEach(function (s, i) {
      var c = 'var(--s' + (i % 8 + 1) + ')';
      if (s.pts[0] && s.pts[0].length > 2) g.appendChild(svg('polygon', { points: s.pts.map(function (p) { return X(p[0]).toFixed(1) + ',' + Y(p[3]).toFixed(1); }).concat(s.pts.slice().reverse().map(function (p) { return X(p[0]).toFixed(1) + ',' + Y(p[2]).toFixed(1); })).join(' '), fill: c, opacity: .18 }));
      g.appendChild(svg('polyline', { points: s.pts.map(function (p) { return X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); }).join(' '), fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      if (s.pts.length < 25) s.pts.forEach(function (p) { g.appendChild(svg('circle', { cx: X(p[0]), cy: Y(p[1]), r: 4, fill: c, stroke: 'var(--bg)', 'stroke-width': 2 })); });
    });
    var guia = svg('line', { y1: T, y2: H - B, stroke: 'var(--ink)', visibility: 'hidden' }), dato = el('div', { class: 'dato', 'aria-live': 'polite' }); g.appendChild(guia);
    var fmt = function (t) { var d = new Date(t); return d.toLocaleString('es-CO', o.dias ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
    function ver(ev) {
      var b = g.getBoundingClientRect(), t = x0 + ((ev.clientX - b.left) / b.width * W - L) / (W - L - R) * (x1 - x0), cerca = null;
      todos.forEach(function (p) { if (!cerca || Math.abs(p[0] - t) < Math.abs(cerca[0] - t)) cerca = p; });
      guia.setAttribute('x1', X(cerca[0])); guia.setAttribute('x2', X(cerca[0])); guia.setAttribute('visibility', 'visible');
      dato.textContent = fmt(cerca[0]) + ': ' + o.series.map(function (s) { var p = s.pts.filter(function (q) { return q[0] === cerca[0]; })[0]; return p ? (o.series.length > 1 ? s.n + ' ' : '') + J.cifra(p[1], 2) + (o.u ? ' ' + o.u : '') + (p.length > 2 ? ' (' + J.cifra(p[2]) + ' a ' + J.cifra(p[3]) + ')' : '') : ''; }).filter(Boolean).join(' · ');
    }
    g.addEventListener('pointermove', ver); g.addEventListener('pointerdown', ver);
    var filas = todos.slice().sort(function (a, b) { return b[0] - a[0]; }).slice(0, 60);
    return el('div', { class: 'graf' }, [
      o.series.length > 1 ? el('div', { class: 'ley' }, o.series.map(function (s, i) { return el('span', {}, [el('i', { style: 'background:var(--s' + (i % 8 + 1) + ')' }), s.n]); })) : null, dato, g,
      (o.marcas || []).length ? el('div', { class: 'gris', text: 'Línea punteada: el equipo se reinició.' }) : null,
      el('details', {}, [el('summary', { text: 'Ver los números' }), el('table', {}, filas.map(function (p) { var s = o.series.filter(function (q) { return q.pts.indexOf(p) >= 0; })[0]; return el('tr', {}, [el('td', { text: fmt(p[0]) }), o.series.length > 1 ? el('td', { text: s.n }) : null, el('td', { text: J.cifra(p[1], 2) + (o.u ? ' ' + o.u : '') })]); }))]),
    ]);
  };
  function graficaMedida(s, m) {
    var por = {}, l = J.mediciones(s.ID, m.n).slice().reverse();
    l.forEach(function (x) { var v = J.num(x.Valor); if (v !== null) (por[x.Punto || m.n] = por[x.Punto || m.n] || []).push([J.ms(x['Fecha y hora']), v]); });
    var k = Object.keys(por).slice(0, 8);
    return k.length ? J.grafica({ series: k.map(function (n) { return { n: n, pts: por[n] }; }), u: m.u, min: m.min, max: m.max }) : null;
  }

  /* ---------- lista ---------- */
  var abierto = null;
  function cuatro(s) {
    return el('div', { class: 'ops c4' }, [
      el('button', { type: 'button', text: 'Medir', onclick: function () { J.medir(s); } }), el('button', { type: 'button', text: 'Foto', onclick: function () { J.subirFotos({ sistema: s.ID, carpeta: s.Nombre }); } }),
      el('button', { type: 'button', text: 'Tarea', onclick: function () { J.nuevaTarea(s.ID); } }), el('a', { href: '#/sensor/' + s.ID, text: 'Sensor' })]);
  }
  function rutaDe(s) { return { compost: 'compost', lombrices: 'lombrices' }[s.ID] || 'sistema/' + s.ID; }
  J.rutaSistema = rutaDe;
  J.pantalla('sistemas', { titulo: 'Sistemas', pintar: function (c, p) {
    if (p[0] === 'nuevo' || p[0] === 'editar') { formulario(c, p[0] === 'editar' ? J.uno('Sistemas', p[1]) : null); return; }
    c.appendChild(J.cabeza('Sistemas', '', ''));
    var m = el('main', {}), l = J.t('Sistemas'), dudas = J.t('Mediciones').filter(function (x) { return x.Estado === 'por confirmar'; }); c.appendChild(m);
    if (dudas.length) m.appendChild(el('section', {}, [J.h2('Medidas por confirmar')].concat(dudas.slice(0, 10).map(function (x) {
      return el('div', { class: 'caja sol' }, [el('b', { text: x.Medida + ': ' + conUnidad(x) + (x.Punto ? ', ' + x.Punto : '') }), el('div', { class: 'gris', text: J.fecha(x['Fecha y hora']) + (x.Visita ? ', ' + x.Visita : '') + '. ¿De qué sistema es?' }),
        J.opciones(l.map(function (s) { return [s.ID, s.Nombre]; }).concat([['', 'De ninguno']]), x.Sistema || null, function (v) { J.guardar({ tabla: 'Mediciones', fila: { ID: x.ID, Sistema: v, Estado: v ? '' : 'Descartada' } }); })]);
    }))));
    m.appendChild(el('div', {}, l.map(function (s) {
      var ab = abierto === s.ID, t = J.pendientes(s.ID)[0];
      return el('div', { style: 'border-bottom:1px solid var(--line)' }, [el('button', { type: 'button', class: 'regcab', 'aria-expanded': String(ab), onclick: function () { abierto = ab ? null : s.ID; J.repintar(); } }, [
        el('span', { class: 'titulo', text: s.Nombre + (s.Estado === 'Pausado' ? ' (en pausa)' : '') }), el('span', { class: 'gris', style: 'display:block;margin-top:4px', text: J.ultimoDato(s.ID) || 'Sin medidas todavía' }),
        el('span', { style: 'display:block;margin-top:4px' }, [el('b', { text: 'Sigue: ' }), t ? t['Título'] : 'Tomar la primera medida'])]),
      ab ? el('div', { style: 'padding-bottom:12px' }, [cuatro(s), el('a', { class: 'volver', href: '#/' + rutaDe(s), text: 'Abrir', style: 'font-weight:700' })]) : null]);
    })));
    m.appendChild(J.boton(l.length ? 'Nuevo sistema' : 'Crear el primer sistema', function () { J.ir('sistemas/nuevo'); }, 'sol'));
    m.appendChild(J.botonPreguntar('Sistemas'));
  } });

  /* ---------- crear y editar ---------- */
  function formulario(c, s) {
    var tipo = (s && s.Tipo) || 'Compost', medidas = s ? J.medidas(s) : null, foto = null;
    function deTipo(t) { return (J.TIPOS[t] || J.TIPOS.Otro).map(function (x) { return { n: x[0], u: x[1], min: x[2] === undefined ? null : x[2], max: x[3] === undefined ? null : x[3], que: x[4] || '' }; }); }
    if (!medidas) medidas = deTipo(tipo);
    c.appendChild(J.cabeza(s ? 'Editar ' + s.Nombre : 'Nuevo sistema', '', 'sistemas'));
    var nom = J.campo('Nombre', { placeholder: 'Ej. Riego por goteo' }, s && s.Nombre), zt = el('div'), zm = el('div');
    var sec = J.lista('Dónde queda', [['', 'Sin sector']].concat(J.t('Sectores').map(function (x) { return [x.ID, x.Nombre]; })), (s && s.Sector) || '');
    var notas = J.campo('Notas (opcional)', { tag: 'textarea', rows: 2 }, s && s.Notas), desde = J.campo('Desde', { type: 'date' }, s ? s.Desde : J.hoy());
    function pintaTipo() { J.vaciar(zt); zt.appendChild(el('span', { class: 'lab', text: 'Qué es' })); zt.appendChild(J.opciones(Object.keys(J.TIPOS), tipo, function (v) { tipo = v; if (!s) medidas = deTipo(v); pintaTipo(); pintaMedidas(); }, { class: 'ops c3' })); }
    function pintaMedidas() {
      J.vaciar(zm); zm.appendChild(el('span', { class: 'lab', text: 'Qué se va a medir' }));
      var nombres = deTipo(tipo).concat(medidas).map(function (m) { return m.n; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
      zm.appendChild(J.opciones(nombres, medidas.map(function (m) { return m.n; }), function (n) {
        var ya = medidas.filter(function (m) { return m.n === n; })[0];
        medidas = ya ? medidas.filter(function (m) { return m !== ya; }) : medidas.concat(deTipo(tipo).filter(function (m) { return m.n === n; })); pintaMedidas();
      }, { class: 'ops c2' }));
      zm.appendChild(el('details', {}, [el('summary', { text: 'Otra medida o rangos' }), el('div', {}, medidas.map(function (m) { return J.boton(m.n + (m.u ? ' (' + m.u + ')' : '') + (m.min !== null || m.max !== null ? ': ' + (m.min === null ? '' : m.min) + ' a ' + (m.max === null ? '' : m.max) : ''), function () { editarMedida(m); }, 'alt'); }).concat([J.boton('Agregar otra medida', function () { editarMedida(null); }, 'alt')]))]));
    }
    function editarMedida(m) {
      var a = J.campo('Nombre', {}, m && m.n), u = J.campo('Unidad', { placeholder: '°C, %, kg, L…' }, m && m.u), mi = J.campo('Mínimo normal (opcional)', { inputmode: 'decimal' }, m && m.min), ma = J.campo('Máximo normal (opcional)', { inputmode: 'decimal' }, m && m.max), q = J.campo('Qué hacer si se sale (opcional)', {}, m && m.que);
      var h = J.hoja(m ? m.n : 'Otra medida', [a, u, el('div', { class: 'dos' }, [mi, ma]), q, J.boton('Listo', function () {
        if (!a.i.value.trim()) { h.msg('Falta el nombre.', 'err'); return; }
        var n = { n: a.i.value.trim(), u: u.i.value.trim(), min: J.num(mi.i.value), max: J.num(ma.i.value), que: q.i.value.trim() };
        medidas = m ? medidas.map(function (x) { return x === m ? n : x; }) : medidas.concat([n]); h.cerrar(); pintaMedidas(); zm.querySelector('details').open = true;
      })]);
    }
    pintaTipo(); pintaMedidas();
    var msg = el('div', { class: 'msg' }), bf = J.boton('Agregar foto', function () { J.escogerFotos(false, async function (l) { foto = l[0]; bf.textContent = 'Foto lista'; }); }, 'alt');
    var m = el('main', {}, [nom, zt, zm, sec, el('div', {}, [bf]), el('details', { open: !!s }, [el('summary', { text: 'Fecha y notas' }), desde, notas]), msg,
      J.boton(s ? 'Guardar' : 'Crear sistema', async function () {
        var n = nom.i.value.trim() || (s ? '' : tipo + ' nuevo');
        if (!n) { msg.textContent = 'Falta el nombre.'; return; }
        var id = s ? s.ID : 'sis-' + J.uuid().slice(0, 13), f = { ID: id, Nombre: n, Tipo: tipo, Sector: sec.i.value, Desde: desde.i.value, Medidas: J.medidasTexto(medidas), Notas: notas.i.value.trim() };
        if (!s) f.Estado = 'Activo';
        if (foto) { var fid = await J.guardarFoto(foto, { sistema: id, carpeta: carpetaDe(n) }); if (fid) f.Foto = fid; }
        J.pantallas.sistemas.ocupada = false; abierto = id;
        await J.guardar({ tabla: 'Sistemas', fila: f }); J.ir(s ? rutaDe(s) : 'sistemas');
      })]);
    if (s) m.appendChild(el('div', { class: 'dos' }, [J.boton(s.Estado === 'Pausado' ? 'Volver a activar' : 'Pausar', function () { J.guardar({ tabla: 'Sistemas', fila: { ID: s.ID, Estado: s.Estado === 'Pausado' ? 'Activo' : 'Pausado' } }); }, 'alt'), J.borrar('Sistemas', s.ID, null, function () { J.ir('sistemas'); })]));
    c.appendChild(m); J.pantallas.sistemas.ocupada = true;
  }
  J.pantallas.sistemas.salir = function () { this.ocupada = false; };
  function carpetaDe(n) { return String(n).replace(/[^\p{L}\p{N} ._()-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Sistemas'; }
  J.carpetaDe = carpetaDe;

  /* ---------- ficha ---------- */
  function ficha(c, id) {
    var s = J.uno('Sistemas', id);
    if (!s) { c.appendChild(J.cabeza('Sistema', '', 'sistemas')); c.appendChild(el('main', {}, [J.vacio('Aquí no hay ningún sistema.', 'Ver los sistemas', function () { J.ir('sistemas'); })])); return; }
    c.appendChild(J.cabeza(s.Nombre, s.Notas, 'sistemas', el('a', { class: 'enlace', href: '#/sistemas/editar/' + s.ID, text: 'Editar' })));
    var m = el('main', {}), t = J.pendientes(s.ID), fotos = J.fotosDe(function (f) { return f.Sistema === s.ID; }); c.appendChild(m);
    if (s.Tipo === 'Compost') m.appendChild(termometro(s));
    if (s.Tipo === 'Lombrices') { m.appendChild(portada(s, fotos)); m.appendChild(comidas()); }
    if (s.ID === 'invernadero') m.appendChild(el('a', { class: 'btn', href: '#/invernadero', text: 'Ver el plano' }));
    m.appendChild(el('div', { class: 'caja' }, [el('b', { text: 'Último dato' }), el('div', { text: J.ultimoDato(s.ID) || 'Sin medidas todavía' }), el('b', { text: 'Sigue', style: 'margin-top:8px' }), el('div', { text: t.length ? t[0]['Título'] : 'Nada pendiente' })]));
    var con = J.conclusion(s.ID); if (con) m.appendChild(con);
    m.appendChild(cuatro(s));
    m.appendChild(J.botonPreguntar('Sistemas', s.ID));
    if (t.length) m.appendChild(el('section', {}, [J.h2('Lo que toca')].concat(t.map(J.itemTarea))));
    J.medidas(s).forEach(function (x) {
      var g = graficaMedida(s, x), l = J.mediciones(s.ID, x.n);
      m.appendChild(el('section', {}, [J.h2(x.n), x.min !== null || x.max !== null ? el('div', { class: 'gris', text: 'Normal: ' + (x.min === null ? 'hasta ' + J.cifra(x.max) : x.max === null ? 'desde ' + J.cifra(x.min) : J.cifra(x.min) + ' a ' + J.cifra(x.max)) + ' ' + x.u }) : null,
        g || (l.length ? null : J.vacio('Sin datos', 'Anotar la primera medida', function () { J.medir(s, x.n); }, x.u ? 'alto' : ''))].concat(g ? [] : l.slice(0, 5).map(function (y) { return el('div', { class: 'fila' }, [el('span', { text: J.fecha(y['Fecha y hora']) }), el('span', { text: conUnidad(y) })]); }))));
    });
    J.t('Sensores').filter(function (x) { return x.Sistema === s.ID; }).forEach(function (x) { m.appendChild(el('a', { class: 'btn alt', href: '#/datos/' + x.ID, text: 'Sensor: ' + x.Nombre })); });
    if (s.Tipo === 'Lombrices') m.appendChild(el('section', {}, [J.h2('Cómo deben estar')].concat([['Temperatura', '12 a 25 °C'], ['Comida nueva', 'cada 10 días'], ['Abono listo', '3 a 4 meses'], ['Lugar', 'bajo techo y sin hormigas']].map(function (f) { return el('div', { class: 'fila' }, [el('span', { text: f[0] }), el('span', { text: f[1] })]); }))));
    var hi = historia(s);
    m.appendChild(el('section', {}, [J.h2('Historia')].concat(hi.length ? hi.slice(0, 12).map(function (x) { return el('p', { style: 'margin:0;padding:10px 0;border-bottom:1px solid var(--line)' }, [el('b', { text: J.fecha(x.f) + ' ' }), x.t]); }) : [J.vacio('La bitácora todavía no lo nombra.', 'Contar una visita', function () { J.ir('bitacora/nuevo'); })])));
    if (s.ID === 'compost') { m.appendChild(J.caja('Tamaño', 'La caja tiene 0,73 m³. El mínimo recomendado para que caliente es 0,76 m³.')); m.appendChild(J.caja('Con cerdaza, sin medir no se usa', 'Si no se comprueban los 55 °C, hay que esperar 90 o 120 días antes de cosechar lo abonado, según el cultivo.', 'sol')); }
    if (s.Tipo !== 'Lombrices') m.appendChild(portada(s, fotos));
  }
  function portada(s, fotos) {
    var f = fotos.filter(function (x) { return !J.esVideo(x.ID); })[0] || fotos[0], id = s.Foto || (f && f.ID);
    if (!id) return J.vacio('', 'Subir la primera foto', function () { J.subirFotos({ sistema: s.ID, carpeta: s.Nombre }); }, 'alto');
    var i = J.img(id, 'grande', 'ancha', s.Nombre); i.addEventListener('click', function () { J.verFoto(id, fotos); }); return i;
  }
  function termometro(s) {
    var u = J.mediciones(s.ID, 'Temperatura')[0], v = u ? J.num(u.Valor) : null, punto = 'centro';
    var i = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Temperatura', placeholder: '–' }), aguja = el('i'), t = el('b', { style: 'font-size:21px' }), d = el('div', { style: 'min-height:52px' }), zp = el('div', { style: 'margin-top:10px' });
    var caja = el('div', { class: 'grande' }, [i, '°C']);
    function pinta(deInput) {
      if (!deInput) i.value = v === null ? '' : String(v).replace('.', ',');
      aguja.hidden = v === null; if (v !== null) aguja.style.left = Math.max(1, Math.min(99, (v - 15) / 65 * 100)) + '%';
      var z = v === null ? ['', 'Sin medir', 'Toca el número y escribe lo que marcó.'] : J.ZONAS_COMPOST.filter(function (x) { return v < x[0]; })[0];
      t.textContent = z[1]; d.textContent = z[2];
    }
    function puntos() { J.vaciar(zp); zp.appendChild(J.opciones(['arriba', 'centro', 'abajo'], punto, function (x) { punto = x; puntos(); }, { class: 'ops c3' })); }
    function suma(n) { return function () { v = Math.max(0, Math.min(95, (v === null ? 35 : v) + n)); pinta(); }; }
    i.addEventListener('input', function () { v = J.num(i.value); pinta(true); }); pinta(); puntos();
    return el('section', {}, [J.h2('¿Cuánto marcó hoy?'), el('div', { class: 'medidor' }, [el('button', { type: 'button', class: 'red', 'aria-label': 'Bajar', text: '−', onclick: suma(-1) }), caja, el('button', { type: 'button', class: 'red', 'aria-label': 'Subir', text: '+', onclick: suma(1) })]),
      el('div', { class: 'termo' }, [aguja]), el('div', { class: 'termon' }, [40, 55, 70].map(function (n) { return el('span', { style: 'left:' + (n - 15) / 65 * 100 + '%', text: n }); })), t, d, zp,
      J.boton('Guardar la medida', function () {
        if (v === null) { J.aviso('Escribe cuánto marcó.', 'err'); return; }
        document.activeElement.blur();
        J.guardar({ tabla: 'Mediciones', fila: { ID: 'med-' + J.uuid(), 'Fecha y hora': J.ahora(), Sistema: s.ID, Medida: 'Temperatura', Valor: String(v), Unidad: '°C', Punto: punto, Origen: 'mano', Registra: J.quien() } });
      })]);
  }
  var comida = 0;
  function comidas() {
    var z = el('section', {});
    (function pinta() {
      var f = J.COMIDAS[comida]; J.vaciar(z);
      z.appendChild(J.h2('¿Esto se lo puedo dar?')); z.appendChild(J.opciones(J.COMIDAS.map(function (x) { return x[0]; }), f[0], function (n) { comida = J.COMIDAS.map(function (x) { return x[0]; }).indexOf(n); pinta(); }, { class: 'ops', style: 'margin-top:10px' }));
      z.appendChild(el('div', { style: 'display:flex;gap:14px;align-items:center;margin-top:14px;min-height:84px' }, [el('div', { text: f[1], style: 'font:700 44px/1 "Barlow Condensed",sans-serif;min-width:62px;color:' + ({ 'Sí': 'var(--leaf)', 'No': 'var(--err)' }[f[1]] || 'var(--soil)') }), el('div', { text: f[2] })]));
    })();
    return z;
  }
  J.pantalla('sistema', { titulo: 'Sistema', pintar: function (c, p) { ficha(c, p[0]); } });
  J.pantalla('compost', { titulo: 'Compost', pintar: function (c) { ficha(c, 'compost'); } });
  J.pantalla('lombrices', { titulo: 'Lombricompost', pintar: function (c) { ficha(c, 'lombrices'); } });
})();
