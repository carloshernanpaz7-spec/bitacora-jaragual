/* Clima: informe del mes (lo aprueba Carlos) y pronóstico de 7 días. */
(function () {
  'use strict';
  var el = J.el, sel = '', pron = null, pidiendo = 0;
  function meses() { // de cada mes, el informe aprobado más nuevo
    var m = {}; J.t('Clima').forEach(function (f) { if (f.Estado && f.Estado !== 'aprobada') return; if (!m[f.Mes] || m[f.Mes]['Fecha del informe'] < f['Fecha del informe']) m[f.Mes] = f; });
    var k = Object.keys(m).sort(), a = J.hoy().slice(0, 7), v = k.filter(function (x) { return x >= a; }); return (v.length ? v : k.slice(-4)).map(function (x) { return m[x]; });
  }
  function nombre(m) { return J.mayus(J.MESES[+m.Mes.slice(5) - 1]); }
  function lluvia(m) { var a = J.num(m['Lluvia mín %']), b = J.num(m['Lluvia máx %']); if (a === null || b === null) return ''; if (a >= 0 && b >= 0) return b ? a + ' a ' + b + ' % más' : 'Lo normal'; if (a <= 0 && b <= 0) return Math.abs(b) + ' a ' + Math.abs(a) + ' % menos'; return a + ' a +' + b + ' %'; }
  function color(m) { var a = J.num(m['Lluvia mín %']), b = J.num(m['Lluvia máx %']), c = (a + b) / 2; return a === null ? '#c9a17c' : c <= -45 ? 'light-dark(#a3332a,#e2736a)' : c < 0 ? '#b8651f' : 'light-dark(#2f5d3a,#7cc48d)'; }
  J.climaSiguiente = function () {
    var a = J.hoy().slice(0, 7), m = meses().filter(function (x) { return x.Mes > a; })[0]; if (!m) return null;
    var x = J.num(m['Lluvia mín %']), y = J.num(m['Lluvia máx %']), c = (x + y) / 2;
    return { mes: nombre(m), corto: x === null || y === null ? m.Titular : c <= -45 ? 'Muy seco' : c < -5 ? 'Seco' : c <= 5 ? 'Normal' : c < 45 ? 'Con más lluvia' : 'Muy lluvioso', lluvia: x === null ? m.Temperatura : 'Lluvia: ' + lluvia(m).toLowerCase() };
  };
  function traer() {
    if (Date.now() - pidiendo < 18e5) return; pidiendo = Date.now();
    J.local.leer('datos', 'pronostico').then(function (g) { if (g && !pron) { pron = g; J.refrescar(); } return J.pedir('pronostico'); })
      .then(function (r) { if (r.dias.length || !pron) { pron = r; if (r.dias.length) J.local.poner('datos', 'pronostico', r); J.refrescar(); } }).catch(function (e) { pidiendo = 0; if (!pron) { pron = { dias: [], falta: e.message }; pidiendo = Date.now() - 17e5; J.refrescar(); pron = null; } });
  }
  J.pantalla('clima', { titulo: 'Clima', barra: 'clima', pintar: function (c) {
    var l = meses(), m = el('main', {}); c.appendChild(J.cabeza('Clima', '')); c.appendChild(m);
    var s = l.filter(function (x) { return x.Mes === sel; })[0] || l.filter(function (x) { return x.Mes > J.hoy().slice(0, 7); })[0] || l[0];
    if (!s) m.appendChild(J.vacio('Aquí va el informe del mes.', 'Ver si hay uno por aprobar', function () { J.ir('ideas/novedades'); }, 'alto'));
    else {
      m.appendChild(el('section', {}, [J.h2('Lluvia frente a lo normal'), el('div', { class: 'gris', style: 'display:flex;justify-content:space-between;margin:10px 10px 0 112px' }, [el('span', { text: 'Más seco' }), el('span', { text: 'Más lluvia' })])].concat(l.map(function (x) {
        var a = J.num(x['Lluvia mín %']), b = J.num(x['Lluvia máx %']), px = function (v) { return Math.max(0, Math.min(100, 62.5 + v * .625)); };
        return el('button', { type: 'button', class: 'mesb', 'aria-pressed': String(x === s), 'aria-label': nombre(x) + ': ' + (lluvia(x) || x.Titular), onclick: function () { sel = x.Mes; J.repintar(); } }, [el('span', { text: nombre(x) }), el('span', { class: 'eje' }, [el('i', { class: 'l' }), a === null || b === null ? null : el('i', { class: 'r', style: 'left:' + px(a) + '%;width:' + Math.max(2.5, px(b) - px(a)) + '%;background:' + color(x) }), el('i', { class: 'c', style: 'left:62.5%' })])]);
      }))));
      m.appendChild(el('div', {}, [el('div', { class: 'titulo', style: 'font-size:36px', text: s.Titular }), el('div', { class: 'dos', style: 'margin-top:12px' }, [['Lluvia', lluvia(s) || 'Sin cifra'], ['Temperatura', s.Temperatura || 'Sin cifra']].map(function (x) { return el('div', { class: 'caja' }, [el('div', { class: 'gris', text: x[0] }), el('div', { class: 'g', text: x[1] })]); }))]));
      var r = String(s.Recomendaciones || '').split('\n').filter(Boolean);
      if (r.length) m.appendChild(el('section', {}, [J.h2('Para los cultivos en ' + nombre(s).toLowerCase())].concat(r.map(function (x) { return el('div', { style: 'padding:11px 0;border-bottom:1px solid var(--line)', text: x }); }))));
      var u = J.enlaceSeguro(s.Enlace); m.appendChild(J.caja('De dónde sale', el('div', {}, [s.Fuente.replace(/\.$/, '') + (s['Fecha del informe'] && s.Fuente.indexOf('20') < 0 ? ', ' + J.fecha(s['Fecha del informe']) : '') + '. No es una medida de la finca. ', u ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: 'Abrir el informe' }) : null])));
    }
    traer();
    var d = (pron && pron.dias.filter(function (x) { return x.d >= J.hoy(); })) || [], S = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    m.appendChild(el('section', {}, [J.h2('Próximos 7 días'), d.length ? el('div', { class: 'dias', style: 'margin-top:10px' }, d.map(function (x) { return el('div', {}, [el('b', { text: x.d === J.hoy() ? 'hoy' : S[new Date(x.d + 'T12:00').getDay()] + ' ' + +x.d.slice(8) }), el('div', { style: 'font-weight:700;font-size:20px;margin-top:4px', text: J.cifra(x.max, 0) + '°' }), el('div', { class: 'gris', text: J.cifra(x.min, 0) + '°' }), el('div', { style: 'margin-top:4px', text: J.cifra(x.mm) + ' mm' }), el('div', { class: 'gris', text: x.prob === null || x.prob === undefined ? '' : x.prob + ' %' })]); })) : el('div', { style: 'margin-top:10px' }, [J.vacio(pron ? pron.falta || 'Sin pronóstico por ahora' : J.enLinea() ? 'Cargando…' : 'Se carga cuando haya señal', '', null)]),
      d.length ? el('div', { class: 'gris', style: 'margin-top:8px' }, ['Estimado, no medido en la finca. ', el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener noreferrer', text: 'Open-Meteo' }), ', ', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/deed.es', target: '_blank', rel: 'noopener noreferrer', text: 'CC BY 4.0' }), pron.actualizado ? '. ' + J.fecha(pron.actualizado) + ', ' + pron.actualizado.slice(11) + '.' : '.']) : null]));
  } });
})();
