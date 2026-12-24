/* Cultivos: calendario de 12 meses, cosechas anotadas y señales para reconocer cada fruto. */
(function () {
  'use strict';
  var el = J.el, mes = new Date().getMonth() + 1, fruta = null;
  function lista(t) { return String(t || '').split(/[^\d]+/).map(Number).filter(function (n) { return n >= 1 && n <= 12; }); }
  function deEllos(c) {
    return lista(c['Meses anotados']).concat(J.t('Cosechas').filter(function (x) { return x.Estado !== 'por confirmar' && x.Estado !== 'Descartada' && mismo(x.Cultivo, c.Nombre); }).map(function (x) { return +String(x.Fecha).slice(5, 7); }));
  }
  function mismo(a, b) { a = J.plano(a).replace(/s$/, ''); b = J.plano(b).replace(/s$/, ''); return a === b || a.indexOf(b + ' ') === 0 || (b === 'limon' && a === 'limone'); }
  J.enCosecha = function (m) {
    var l = J.t('Cultivos').map(function (c) { return { n: c.Nombre, e: deEllos(c).indexOf(m) >= 0, r: lista(c['Meses de referencia']).indexOf(m) >= 0 }; }).filter(function (c) { return c.e || c.r; });
    return l.sort(function (a, b) { return (b.e + b.r) - (a.e + a.r); }).map(function (c) { return c.n; });
  };
  J.anotarCosecha = function (cultivo) {
    var c = cultivo || '', zona = el('div'), otro = J.campo('Cuál'), n = J.campo('Cuánto (opcional)', { inputmode: 'decimal' }), u = J.campo('Unidad', { placeholder: 'kg, manos, racimos…' }), f = J.campo('Fecha', { type: 'date' }, J.hoy());
    function pinta() { J.vaciar(zona); zona.appendChild(J.opciones(J.t('Cultivos').map(function (x) { return x.Nombre; }).concat(['Otro']), c, function (v) { c = v; pinta(); })); otro.hidden = c !== 'Otro'; }
    pinta();
    var h = J.hoja('Anotar una cosecha', [zona, otro, el('div', { class: 'dos' }, [n, u]), f, J.elegirQuien(), J.boton('Guardar', function () {
      var q = c === 'Otro' ? otro.i.value.trim() : c;
      if (!q) { h.msg('Escoge qué cosecharon.', 'err'); return; }
      if (!f.i.value) { h.msg('Falta la fecha.', 'err'); return; }
      h.cerrar(); J.guardar({ tabla: 'Cosechas', fila: { ID: 'cos-' + J.uuid(), Fecha: f.i.value, Cultivo: q, Cantidad: n.i.value.trim(), Unidad: u.i.value.trim(), Registra: J.quien(), Origen: 'mano' } });
    })]);
  };
  function editarSenales(c) {
    var s = J.campo('Una señal por línea', { tag: 'textarea', rows: 5 }, c['Señales de cosecha']);
    var h = J.hoja(c.Nombre, [s, J.elegirQuien(), J.boton('Guardar', function () { h.cerrar(); J.guardar({ tabla: 'Cultivos', fila: { ID: c.ID, 'Señales de cosecha': s.i.value.trim(), 'Señales confirmadas por': J.quien() } }); })]); s.i.focus();
  }
  function editarCultivo(c) {
    var n = J.campo('Nombre', {}, c && c.Nombre), ref = c ? lista(c['Meses de referencia']) : [], zm = el('div'), fu = J.campo('De dónde sale (opcional)', {}, c && c.Fuente);
    var se = J.lista('Sector', [['', 'Sin sector']].concat(J.t('Sectores').map(function (x) { return [x.ID, x.Nombre]; })), (c && c.Sector) || '');
    (function pinta() { J.vaciar(zm); zm.appendChild(el('span', { class: 'lab', text: 'Meses de cosecha publicados' })); zm.appendChild(J.opciones(J.MESES.map(function (m, i) { return [i + 1, m.slice(0, 3)]; }), ref, function (v) { ref = ref.indexOf(v) >= 0 ? ref.filter(function (x) { return x !== v; }) : ref.concat([v]); pinta(); }, { class: 'ops c4' })); })();
    var h = J.hoja(c ? c.Nombre : 'Nuevo cultivo', [n, zm, fu, se, J.boton('Guardar', function () {
      if (!n.i.value.trim()) { h.msg('Falta el nombre.', 'err'); return; }
      h.cerrar(); J.guardar({ tabla: 'Cultivos', fila: { ID: c ? c.ID : 'cul-' + J.uuid().slice(0, 13), Nombre: n.i.value.trim(), 'Meses de referencia': ref.sort(function (a, b) { return a - b; }).join(', '), Fuente: fu.i.value.trim(), Sector: se.i.value } });
    }), c ? J.borrar('Cultivos', c.ID, h) : null]);
  }
  function flecha(d, r, f) { return el('button', { type: 'button', class: 'red', 'aria-label': r, onclick: f }, [J.svg('svg', { width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round' }, [J.svg('path', { d: d })])]); }

  J.pantalla('cultivos', { titulo: 'Cultivos', barra: 'cultivos', pintar: function (c) {
    c.appendChild(J.cabeza('Cultivos', '', ''));
    var m = el('main', {}), l = J.t('Cultivos'), hay = J.enCosecha(mes), dudas = J.t('Cosechas').filter(function (x) { return x.Estado === 'por confirmar'; }); c.appendChild(m);
    m.appendChild(el('div', { class: 'caja' }, [el('div', { class: 'mesnav' }, [flecha('M13 3L6 10l7 7', 'Mes anterior', function () { mes = (mes + 10) % 12 + 1; J.repintar(); }), el('div', { class: 'titulo', style: 'font-size:34px', text: J.MESES[mes - 1] }), flecha('M7 3l7 7-7 7', 'Mes siguiente', function () { mes = mes % 12 + 1; J.repintar(); })]),
      el('div', { class: 'gris', style: 'margin-top:10px', text: 'Para cosechar' }), el('div', { style: 'font-weight:700;font-size:19px;min-height:50px', text: hay.join(', ') || 'Nada anotado este mes' })]));
    m.appendChild(J.boton('Anotar una cosecha', function () { J.anotarCosecha(); }, 'sol'));
    m.appendChild(J.botonPreguntar('Cultivos'));
    if (dudas.length) m.appendChild(el('section', {}, [J.h2('Cosechas por confirmar')].concat(dudas.slice(0, 10).map(function (x) { return el('div', { class: 'caja sol', style: 'margin-top:10px' }, [el('b', { text: [x.Cultivo + ':', x.Cantidad || 'sin cantidad', x.Unidad].filter(Boolean).join(' ') }), el('div', { class: 'gris', text: J.fecha(x.Fecha) + (x.Visita ? ', ' + x.Visita : '') }), J.opciones([['', 'Está bien'], ['c', 'Corregir'], ['Descartada', 'No fue así']], null, function (v) {
      if (v !== 'c') { J.guardar({ tabla: 'Cosechas', fila: { ID: x.ID, Estado: v } }); return; }
      var a = J.campo('Cuánto', {}, x.Cantidad), u = J.campo('Unidad', {}, x.Unidad), h = J.hoja(x.Cultivo, [a, u, J.boton('Guardar', function () { h.cerrar(); J.guardar({ tabla: 'Cosechas', fila: { ID: x.ID, Cantidad: a.i.value.trim(), Unidad: u.i.value.trim(), Estado: '' } }); })]);
    })]); }))));
    if (!l.length) { m.appendChild(J.vacio('El calendario va aquí.', 'Agregar el primer cultivo', function () { editarCultivo(null); }, 'alto')); return; }
    m.appendChild(el('section', {}, l.map(function (x) {
      var e = deEllos(x), r = lista(x['Meses de referencia']);
      return el('button', { type: 'button', class: 'calfila', 'aria-label': x.Nombre + '. Cosechado en: ' + (e.map(function (i) { return J.MESES[i - 1]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ') || 'sin anotar'), onclick: function () { editarCultivo(x); } }, [el('span', { text: x.Nombre }), el('span', { class: 'cal' }, J.MESES.map(function (_, i) { return el('i', { class: (e.indexOf(i + 1) >= 0 ? 'ellos' : r.indexOf(i + 1) >= 0 ? 'ref' : '') + (i + 1 === mes ? ' ahora' : '') }); }))]);
    }).concat([el('div', { class: 'ley2', style: 'margin-top:8px' }, [el('span', {}, [el('i', { style: 'background:var(--banana)' }), 'Cosechado aquí']), el('span', {}, [el('i', { style: 'background:var(--soil)' }), 'Según ' + (l.map(function (x) { return x.Fuente; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(', ') || 'lo publicado')])]),
      l.filter(function (x) { return !deEllos(x).length; }).length ? el('div', { class: 'gris', text: 'Sin cosechas anotadas: ' + l.filter(function (x) { return !deEllos(x).length; }).map(function (x) { return x.Nombre; }).join(', ') + '.' }) : null, J.boton('Agregar un cultivo', function () { editarCultivo(null); }, 'alt')])));
    var f = l.filter(function (x) { return x.ID === fruta; })[0] || l[0], sen = String(f['Señales de cosecha'] || '').split('\n').filter(Boolean);
    m.appendChild(el('section', {}, [J.h2('¿Ya está para cosechar?'), J.opciones(l.map(function (x) { return [x.ID, x.Nombre]; }), f.ID, function (v) { fruta = v; J.repintar(); }, { style: 'margin-top:10px' })].concat(sen.length ? [
      f['Señales confirmadas por'] || f.Fuente ? null : el('div', { class: 'caja sol', style: 'margin-top:12px' }, [el('b', { text: 'Sin confirmar' }), J.boton('Está bien así', function () { J.guardar({ tabla: 'Cultivos', fila: { ID: f.ID, 'Señales confirmadas por': J.quien() } }); }, 'alt peq')]),
      el('ol', { style: 'margin:12px 0 0;padding-left:24px' }, sen.map(function (s) { return el('li', { text: s, style: 'margin-bottom:6px' }); })),
      f['Señales confirmadas por'] ? el('div', { class: 'gris', text: 'Lo confirmó ' + (J.NOMBRE[f['Señales confirmadas por']] || f['Señales confirmadas por']) + '.' }) : null, J.boton('Cambiar', function () { editarSenales(f); }, 'alt')] : [el('div', { style: 'margin-top:12px' }, [J.vacio('', 'Anotar cómo se reconoce', function () { editarSenales(f); })])])));
    m.appendChild(el('a', { class: 'btn', href: '#/sectores', text: 'Ver los sectores de la finca' }));
  } });
})();
