/* Ideas para la finca: próxima subida, novedades (Carlos las aprueba) y sinergia. */
(function () {
  'use strict';
  var el = J.el, svg = J.svg, resto = 0;
  function enlace(u, t) { u = J.enlaceSeguro(u); return u ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: t }) : null; }
  function novedad(n, extra) {
    if (n.Tipo === 'Semilla') n = Object.assign({}, n, { Tipo: '', Fecha: '' }); // las del arranque ya dicen la fecha en el origen
    return el('div', { class: 'nov' }, [el('div', { class: 'gris', text: [n.Origen, /^\d{4}-/.test(n.Fecha) ? J.fecha(n.Fecha) : n.Fecha].filter(Boolean).filter(function (x, i, a) { return !i || a[0].indexOf(x) < 0; }).join(', ') }), el('div', { class: 'titulo', style: 'margin-top:4px', text: n['Título'] }), el('p', { text: n.Resumen }),
      n['En la finca'] ? el('p', {}, [el('b', { text: 'En El Jaragual: ' }), n['En la finca']]) : null, n.Tipo || J.enlaceSeguro(n.Enlace) ? el('p', { class: 'gris' }, [n.Tipo ? n.Tipo + '. ' : '', enlace(n.Enlace, 'Abrir la fuente')]) : null].concat(extra || []));
  }
  function porAprobar() {
    J.conAdmin(async function (pin) {
      var r; try { r = await J.pedir('por_aprobar', { pinAdmin: pin }); } catch (e) { J.aviso(e.message, 'err'); return; }
      var z = el('div', { style: 'display:grid;gap:18px' }), h = J.hoja('Por aprobar', [z]);
      function decidir(tabla, id, estado, tarea, nodo, motivo) { return async function () { h.msg('Guardando…'); try { await J.pedir('decidir', { tabla: tabla, id: id, estado: estado, tarea: tarea || '', motivo: motivo || '', pinAdmin: pin }); nodo.remove(); h.msg(z.children.length ? '' : 'No queda ninguna.'); J.leerDatos(); } catch (e) { h.msg(e.message, 'err'); } }; }
      (r.Hallazgos || []).forEach(function (x) {
        var d = J.verHallazgo(x), t = J.campo('Tarea para la próxima subida (opcional)', {}), q = J.campo('Si lo descartas, por qué (opcional)', {}); d.appendChild(t); d.appendChild(q);
        d.appendChild(el('div', { class: 'dos' }, [J.boton('Aprobar', function () { decidir('Hallazgos', x.ID, 'aprobada', t.i.value.trim(), d)(); }), J.boton('Descartar', function () { decidir('Hallazgos', x.ID, 'descartada', '', d, q.i.value.trim())(); }, 'alt')])); z.appendChild(d);
      });
      (r.Consultas || []).forEach(function (x) {
        var d = J.verRespuesta(x), t = J.campo('Tarea para la próxima subida (opcional)', {}); d.appendChild(t);
        d.appendChild(el('div', { class: 'dos' }, [J.boton('Aprobar', function () { decidir('Consultas', x.ID, 'aprobada', t.i.value.trim(), d)(); }), J.boton('Descartar', decidir('Consultas', x.ID, 'descartada', '', d), 'alt')])); z.appendChild(d);
      });
      r.Novedades.forEach(function (n) {
        var d = novedad(n), t = J.campo('Tarea para la próxima subida (opcional)', {}); d.appendChild(t);
        d.appendChild(el('div', { class: 'dos' }, [J.boton('Aprobar', function () { decidir('Novedades', n.ID, 'aprobada', t.i.value.trim(), d)(); }), J.boton('Descartar', decidir('Novedades', n.ID, 'descartada', '', d), 'alt')])); z.appendChild(d);
      });
      r.Clima.forEach(function (m) {
        var id = m.Mes + '|' + m['Fecha del informe'], d = el('div', { class: 'nov' }, [el('div', { class: 'gris', text: 'Clima, ' + J.MESES[+m.Mes.slice(5) - 1] + ' ' + m.Mes.slice(0, 4) }), el('div', { class: 'titulo', text: m.Titular }), el('p', { text: 'Lluvia: ' + (m['Lluvia mín %'] === '' ? 'sin cifra' : m['Lluvia mín %'] + ' a ' + m['Lluvia máx %'] + ' %') + '. Temperatura: ' + (m.Temperatura || 'sin cifra') + '.' })].concat(String(m.Recomendaciones || '').split('\n').filter(Boolean).map(function (x) { return el('p', { text: x }); })).concat([el('p', { class: 'gris' }, [m.Fuente + '. ', enlace(m.Enlace, 'Abrir el informe')])]));
        d.appendChild(el('div', { class: 'dos' }, [J.boton('Aprobar', decidir('Clima', id, 'aprobada', '', d)), J.boton('Descartar', decidir('Clima', id, 'descartada', '', d), 'alt')])); z.appendChild(d);
      });
      if (!z.children.length) h.msg('No hay nada por aprobar.');
    });
  }
  J.porAprobar = porAprobar;
  J.pantalla('ideas', { salir: J.salirClaude, titulo: 'Ideas para la finca', pintar: function (c, p) {
    var t = p[0] || 'subida', m = el('main', {}); c.appendChild(J.cabeza('Ideas para la finca', '', '')); c.appendChild(m);
    m.appendChild(J.opciones([['subida', 'Próxima subida'], ['novedades', 'Novedades'], ['claude', 'Claude'], ['sinergia', 'Sinergia']], t, function (v) { location.replace('#/ideas/' + v); }, { class: 'ops c2' }));
    if (t === 'claude') { J.pintarClaude(m); return; }
    if (t === 'novedades') {
      var n = J.t('Novedades').slice().reverse();
      m.appendChild(n.length ? el('div', { style: 'display:grid;gap:18px' }, n.map(function (x) { return novedad(x); })) : J.vacio('Todavía no hay novedades.', 'Ver las que esperan', porAprobar, 'alto'));
      if (n.length) m.appendChild(J.boton('Por aprobar (Carlos)', porAprobar, 'alt'));
    } else if (t === 'sinergia') {
      var s = J.SINERGIA[resto], f = el('div', { class: 'flujo' });
      s[1].forEach(function (x, i) { if (i) f.appendChild(svg('svg', { width: 24, height: 30, viewBox: '0 0 24 30', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'aria-hidden': 'true' }, [svg('path', { d: 'M12 3v22M5 18l7 8 7-8' })])); f.appendChild(el('div', { text: x })); });
      m.appendChild(el('section', {}, [J.h2('¿A dónde va lo que sobra?'), J.opciones(J.SINERGIA.map(function (x, i) { return [i, x[0]]; }), resto, function (v) { resto = v; J.repintar(); }, { style: 'margin-top:10px' }), f, el('div', { class: 'caja sol', style: 'margin-top:14px', text: s[2] })]));
    } else {
      var pe = J.pendientes(), he = J.t('Tareas').filter(function (x) { return x.Estado === 'Hecha'; }).slice(-5).reverse();
      if (!pe.length && !he.length) { m.appendChild(J.vacio('Sin tareas para la próxima subida.', 'Agregar la primera tarea', function () { J.nuevaTarea(); }, 'alto')); m.appendChild(J.botonPreguntar('Ideas')); return; }
      m.appendChild(el('section', {}, [J.h2('Lo que toca')].concat(pe.length ? pe.map(J.itemTarea) : [el('p', { text: 'Nada pendiente.' })])));
      m.appendChild(J.boton('Agregar una tarea', function () { J.nuevaTarea(); }));
      m.appendChild(J.botonPreguntar('Ideas'));
      if (he.length) m.appendChild(el('section', {}, [J.h2('Hechas')].concat(he.map(J.itemTarea))));
    }
  } });
})();
