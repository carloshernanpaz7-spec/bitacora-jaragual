/* Sectores (mapa que se toca y se edita con el dedo) e Invernadero (plano de plantas). */
(function () {
  'use strict';
  var el = J.el, svg = J.svg, sel = null, modo = 'plantas';
  function puntos(s) { return String(s['Polígono'] || '').split(' ').map(function (p) { return p.split(',').map(Number); }).filter(function (p) { return p.length === 2 && isFinite(p[0]) && isFinite(p[1]); }); }
  J.areaDibujo = function (p) { var a = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a / 2); };
  function centro(p) { var x = 0, y = 0, a = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length], k = p[i][0] * q[1] - q[0] * p[i][1]; a += k; x += (p[i][0] + q[0]) * k; y += (p[i][1] + q[1]) * k; } return a ? [x / (3 * a), y / (3 * a)] : p[0]; }
  function claro(c) { var n = parseInt(String(c).slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140; }
  /** Porcentajes calculados. El terreno sale del área escrita solo si todos la tienen; si no, del dibujo. */
  J.porcentajes = function (l) {
    var con = l.length && l.every(function (s) { return J.num(s['Área m²']) > 0; });
    var a = l.map(function (s) { return con ? J.num(s['Área m²']) : J.areaDibujo(puntos(s)); }), p = l.map(function (s) { return Math.max(0, J.num(s.Plantas) || 0); });
    var sa = a.reduce(function (x, y) { return x + y; }, 0), sp = p.reduce(function (x, y) { return x + y; }, 0);
    return l.map(function (s, i) { return { terreno: sa ? a[i] / sa * 100 : 0, plantas: sp ? p[i] / sp * 100 : 0 }; });
  };
  function mapa(l, tocar) {
    var xs = [], ys = []; l.forEach(function (s) { puntos(s).forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
    var x0 = Math.min.apply(0, xs.concat([0])), y0 = Math.min.apply(0, ys.concat([0])), x1 = Math.max.apply(0, xs.concat([358])), y1 = Math.max.apply(0, ys.concat([282]));
    var g = svg('svg', { class: 'plano', viewBox: [x0, y0, x1 - x0, y1 - y0].join(' '), role: 'img', 'aria-label': 'Mapa de los sectores' }), t = [];
    l.forEach(function (s) {
      var p = puntos(s); if (p.length < 3) return;
      g.appendChild(svg('polygon', { points: s['Polígono'], fill: s.Color || '#7d8a80', stroke: 'var(--bg)', 'stroke-width': 4, 'stroke-linejoin': 'round', opacity: !sel || sel === s.ID ? 1 : .35, onclick: tocar ? function () { tocar(s.ID); } : null }));
      var c = centro(p), pal = s.Nombre.length > 11 && s.Nombre.indexOf(' ') > 0 ? [s.Nombre.split(' ')[0], s.Nombre.split(' ').slice(1).join(' ')] : [s.Nombre];
      t.push(svg('text', { 'text-anchor': 'middle', 'font-family': 'Barlow, sans-serif', 'font-size': 14, 'font-weight': 700, fill: sel && sel !== s.ID ? 'var(--ink)' : claro(s.Color) ? '#2a2105' : '#ffffff', 'pointer-events': 'none' }, pal.map(function (x, i) { return svg('tspan', { x: c[0], y: c[1] + 5 + (i - (pal.length - 1) / 2) * 17, text: x }); })));
    });
    t.forEach(function (x) { g.appendChild(x); }); return g;
  }
  J.pantalla('sectores', { titulo: 'Sectores', barra: 'cultivos', pintar: function (c, p) {
    var l = J.t('Sectores');
    if (p[0] === 'editar') { editor(c, l.filter(function (s) { return s.ID === p[1]; })[0] || null, l); return; }
    c.appendChild(J.cabeza('Sectores', '', '')); var m = el('main', {}); c.appendChild(m);
    if (!l.length) { m.appendChild(J.vacio('El mapa va aquí.', 'Dibujar el primer sector', function () { J.ir('sectores/editar/nuevo'); }, 'alto')); return; }
    if (l.some(function (s) { return J.plano(s.Muestra) === 'si'; })) m.appendChild(el('div', { class: 'caja sol' }, [el('b', { text: 'Muestra inventada' }), el('div', { text: 'Toca un sector y cámbialo por el real.' })]));
    function tocar(id) { sel = sel === id ? null : id; J.repintar(); }
    m.appendChild(mapa(l, tocar));
    var a = l.filter(function (s) { return s.ID === sel; })[0], pc = J.porcentajes(l), n = l.reduce(function (t, s) { return t + (J.num(s.Plantas) || 0); }, 0);
    m.appendChild(el('div', { style: 'min-height:62px' }, [el('div', { class: 'titulo', text: a ? a.Nombre : 'Toda la finca' }), el('div', { text: a ? [a.Detalle, J.num(a.Plantas) ? J.cifra(a.Plantas, 0) + ' plantas.' : '', J.num(a['Área m²']) ? J.cifra(a['Área m²'], 0) + ' m².' : ''].filter(Boolean).join(' ') : J.cifra(n, 0) + ' plantas en ' + l.length + ' sectores.' }),
      a ? J.boton('Cambiar este sector', function () { J.ir('sectores/editar/' + a.ID); }, 'alt', { style: 'margin-top:10px' }) : null]));
    var mx = Math.max.apply(0, pc.map(function (x) { return x[modo]; })) || 1;
    m.appendChild(el('section', {}, [J.opciones([['plantas', '% de plantas'], ['terreno', '% del terreno']], modo, function (v) { modo = v; J.repintar(); }, { class: 'ops c2', style: 'margin-bottom:8px' })].concat(l.map(function (s, i) {
      return el('button', { type: 'button', class: 'barra', 'aria-pressed': String(s.ID === sel), onclick: function () { tocar(s.ID); } }, [el('span', { text: s.Nombre }), el('span', { class: 'b' }, [el('i', { style: 'width:' + pc[i][modo] / mx * 100 + '%;background:' + s.Color + (pc[i][modo] ? '' : ';border:0') })]), el('span', { text: Math.round(pc[i][modo]) + ' %' })]);
    }))));
    m.appendChild(el('a', { class: 'btn', href: '#/invernadero', text: 'Ver el plano del invernadero' }));
    m.appendChild(J.boton('Agregar un sector', function () { J.ir('sectores/editar/nuevo'); }, 'alt'));
  }, salir: function () { this.ocupada = false; } });

  function editor(c, s, l) {
    J.pantallas.sectores.ocupada = true;
    var pts = s ? puntos(s) : [[120, 100], [240, 100], [240, 190], [120, 190]], e = s ? Object.assign({}, s) : { Nombre: 'Nuevo', Color: '#e0842a' };
    if (pts.length < 3) pts = [[120, 100], [240, 100], [240, 190], [120, 190]];
    var n = J.campo('Nombre', {}, s && s.Nombre), co = J.campo('Color', { type: 'color' }, e.Color), pl = J.campo('Plantas', { inputmode: 'numeric' }, s && s.Plantas), ar = J.campo('Área en m² (opcional)', { inputmode: 'decimal' }, s && s['Área m²']), de = J.campo('Qué hay (opcional)', {}, s && s.Detalle), z = el('div'), msg = el('div', { class: 'msg' }), activo = -1;
    function pinta() {
      J.vaciar(z); var otros = l.filter(function (x) { return !s || x.ID !== s.ID; }), viejo = sel; sel = 'x';
      e['Polígono'] = pts.map(function (p) { return Math.round(p[0] * 10) / 10 + ',' + Math.round(p[1] * 10) / 10; }).join(' ');
      var g = mapa(otros, null); sel = viejo; g.classList.add('editar');
      var pol = svg('polygon', { points: e['Polígono'], fill: co.i.value, 'fill-opacity': .85, stroke: 'var(--ink)', 'stroke-width': 2 }); g.appendChild(pol);
      pts.forEach(function (p, i) { // entre dos puntos, un botón para agregar otro
        var q = pts[(i + 1) % pts.length]; if (pts.length < 20) g.appendChild(svg('circle', { cx: (p[0] + q[0]) / 2, cy: (p[1] + q[1]) / 2, r: 6, fill: 'var(--bg)', stroke: 'var(--ink)', 'stroke-dasharray': '2 2', onpointerdown: function (ev) { ev.stopPropagation(); pts.splice(i + 1, 0, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); activo = i + 1; pinta(); } }));
      });
      pts.forEach(function (p, i) {
        var k = svg('circle', { cx: p[0], cy: p[1], r: i === activo ? 12 : 10, fill: i === activo ? 'var(--banana)' : 'var(--bg)', stroke: 'var(--ink)', 'stroke-width': 3 }), toque = svg('circle', { cx: p[0], cy: p[1], r: 20, fill: 'transparent', style: 'cursor:grab' });
        toque.addEventListener('pointerdown', function (ev) {
          activo = i; toque.setPointerCapture(ev.pointerId); ev.preventDefault();
          toque.onpointermove = function (m) { var q = new DOMPoint(m.clientX, m.clientY).matrixTransform(g.getScreenCTM().inverse()); pts[i] = [Math.max(0, Math.min(358, q.x)), Math.max(0, Math.min(282, q.y))]; [k, toque].forEach(function (x) { x.setAttribute('cx', pts[i][0]); x.setAttribute('cy', pts[i][1]); }); pol.setAttribute('points', pts.map(function (x) { return x.join(','); }).join(' ')); };
          toque.onpointerup = toque.onpointercancel = function () { toque.onpointermove = null; pinta(); };
        });
        g.appendChild(k); g.appendChild(toque);
      });
      z.appendChild(g);
      if (activo >= 0 && pts.length > 3) z.appendChild(J.boton('Quitar el punto amarillo', function () { pts.splice(activo, 1); activo = -1; pinta(); }, 'alt', { style: 'margin-top:8px' }));
    }
    co.i.addEventListener('input', pinta);
    c.appendChild(J.cabeza(s ? s.Nombre : 'Nuevo sector', 'Mueve los puntos con el dedo', 'sectores'));
    c.appendChild(el('main', {}, [z, n, el('div', { class: 'dos' }, [pl, co]), ar, de, msg, J.boton('Guardar', async function () {
      if (!n.i.value.trim()) { msg.textContent = 'Falta el nombre.'; return; }
      if ((pl.i.value.trim() && !(J.num(pl.i.value) >= 0)) || (ar.i.value.trim() && !(J.num(ar.i.value) >= 0))) { msg.textContent = 'Plantas y área van en números.'; return; }
      var id = s ? s.ID : 'sec-' + J.uuid().slice(0, 13); sel = id; J.pantallas.sectores.ocupada = false;
      await J.guardar({ tabla: 'Sectores', fila: { ID: id, Nombre: n.i.value.trim(), Color: co.i.value, 'Polígono': e['Polígono'], Plantas: String(J.num(pl.i.value) || 0), 'Área m²': ar.i.value.trim() ? String(J.num(ar.i.value)) : '', Detalle: de.i.value.trim(), Muestra: 'no' } }); J.ir('sectores');
    }), s ? J.borrar('Sectores', s.ID, null, function () { sel = null; J.ir('sectores'); }) : null]));
    pinta();
  }

  /* ---------- invernadero ---------- */
  var esp = null;
  function deEspecie(n, todas) { return J.ESPECIES[n] || [J.OTRAS_ESPECIES[Math.max(0, todas.filter(function (x) { return !J.ESPECIES[x]; }).indexOf(n)) % J.OTRAS_ESPECIES.length], 7, '']; }
  function editarPlanta(p, nueva) {
    var especies = Object.keys(J.ESPECIES).concat(J.t('Plantas').map(function (x) { return x.Especie; })).filter(function (x, i, a) { return a.indexOf(x) === i; }), e = p.Especie || especies[0], z = el('div'), otra = J.campo('Otra especie (opcional)'), f = J.campo('Sembrada el (vacío si falta)', { type: 'date' }, p.Fecha), no = J.campo('Notas (opcional)', {}, p.Notas);
    (function pinta() { J.vaciar(z); z.appendChild(J.opciones(especies, e, function (v) { e = v; pinta(); })); })();
    var h = J.hoja(nueva ? 'Agregar una planta' : p.Especie, [nueva || p.Fecha ? null : J.boton('Ya está sembrada', function () { h.cerrar(); J.guardar({ tabla: 'Plantas', fila: { ID: p.ID, Fecha: J.hoy() } }); }, 'sol'),
      el('details', { open: !!nueva }, [el('summary', { text: 'Cambiar la especie' }), z, otra]), f, no, J.boton('Guardar', function () {
        var n = otra.i.value.trim() || e, fila = { ID: p.ID, Especie: n, Fecha: f.i.value, Notas: no.i.value.trim() };
        if (nueva) Object.assign(fila, { Sector: 'inv', Cantidad: '1', X: String(p.X), Y: String(p.Y) });
        esp = null; h.cerrar(); J.guardar({ tabla: 'Plantas', fila: fila });
      }), nueva ? null : J.boton('Quitar la planta', function () { if (confirm('¿Quitar esta planta del plano?')) { h.cerrar(); J.guardar({ tabla: 'Plantas', fila: { ID: p.ID, Estado: 'Quitada' } }, 'Quitada'); } }, 'rojo')]);
  }
  J.pantalla('invernadero', { titulo: 'Invernadero', barra: 'cultivos', pintar: function (c) {
    var l = J.t('Plantas').filter(function (p) { return p.Sector === 'inv' && p.Estado !== 'Quitada'; }), n = {}, m = el('main', {});
    l.forEach(function (p) { n[p.Especie] = (n[p.Especie] || 0) + (J.num(p.Cantidad) || 1); });
    var especies = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }), total = especies.reduce(function (t, e) { return t + n[e]; }, 0), sembradas = l.filter(function (p) { return p.Fecha; }).length;
    if (esp && !n[esp]) esp = null;
    c.appendChild(J.cabeza('Invernadero', '', '', el('a', { class: 'enlace', href: '#/sistema/invernadero', text: 'Ficha' }))); c.appendChild(m);
    var g = svg('svg', { class: 'plano', viewBox: '0 0 358 256', role: 'img', 'aria-label': 'Plano del invernadero visto desde arriba', style: 'background:light-dark(#fcfbf8,#1d2a21);border:2px solid var(--muted);border-radius:6px', onclick: function (ev) { // en un espacio libre se agrega
      if (ev.target.classList.contains('p')) return;
      var q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(g.getScreenCTM().inverse()), cerca = l.map(function (p) { return [Math.hypot(J.num(p.X) - q.x, J.num(p.Y) - q.y), p]; }).filter(function (x) { return x[1].X; }).sort(function (a, b) { return a[0] - b[0]; })[0];
      if (cerca && cerca[0] < 15) { editarPlanta(cerca[1]); return; }
      if (q.y > 110 && q.y < 146 && q.x > 45) return;
      editarPlanta({ ID: 'pl-' + J.uuid(), X: Math.round(q.x * 10) / 10, Y: Math.round(q.y * 10) / 10 }, true);
    } });
    [[6, 37], [52, 53], [114, 28], [151, 53], [213, 37]].forEach(function (r, i) { g.appendChild(svg('rect', { x: 45, y: r[0], width: 307, height: r[1], rx: 4, fill: i === 2 ? 'light-dark(#dfe3df,#2c3a30)' : 'light-dark(#f0e7d8,#2f2a20)' })); });
    g.appendChild(svg('text', { x: 198, y: 133, 'text-anchor': 'middle', 'font-family': 'Barlow, sans-serif', 'font-size': 15, 'font-weight': 600, fill: 'var(--muted)', text: 'Camino y puerta a la derecha' }));
    l.forEach(function (p) {
      if (!p.X) return; var k = deEspecie(p.Especie, especies), on = !esp || esp === p.Especie;
      g.appendChild(svg('circle', { class: 'p', cx: p.X, cy: p.Y, r: k[1], fill: k[0], 'fill-opacity': p.Fecha ? 1 : .55, stroke: 'light-dark(#18261c,#e8efe6)', 'stroke-width': p.Fecha ? 2.2 : .8, 'stroke-dasharray': p.Fecha ? null : '2 1.5', opacity: on ? 1 : .13, onclick: function () { editarPlanta(p); } }));
    });
    m.appendChild(g);
    m.appendChild(el('a', { class: 'btn', href: 'https://invernadero-el-jaragual.vercel.app', target: '_blank', rel: 'noopener noreferrer', text: 'Ver el diseño en 3D', onclick: function (e) { if (!J.enLinea()) { e.preventDefault(); J.aviso('El diseño en 3D necesita señal.', 'err'); } } }));
    m.appendChild(el('div', { style: 'min-height:62px' }, [el('div', { class: 'titulo', text: esp || 'Todo el plan' }), el('div', { text: esp ? n[esp] + (n[esp] === 1 ? ' planta. ' : ' plantas. ') + deEspecie(esp, especies)[2] : l.length ? total + ' plantas de ' + especies.length + ' especies. Sembradas: ' + sembradas + '.' : 'Toca el plano para poner una planta.' }),
      esp && l.some(function (p) { return p.Especie === esp && !p.Fecha; }) ? J.boton('Marcar sembradas todas las de ' + esp.toLowerCase(), function () { J.guardar(l.filter(function (p) { return p.Especie === esp && !p.Fecha; }).map(function (p) { return { tabla: 'Plantas', fila: { ID: p.ID, Fecha: J.hoy() } }; })); }, 'alt', { style: 'margin-top:10px' }) : null]));
    if (!l.length) m.appendChild(J.boton('Agregar una planta', function () { editarPlanta({ ID: 'pl-' + J.uuid(), X: 70, Y: 78 }, true); }));
    else m.appendChild(el('section', {}, [J.h2('Porcentaje de plantas')].concat(especies.map(function (e) {
      return el('button', { type: 'button', class: 'barra', 'aria-pressed': String(e === esp), onclick: function () { esp = esp === e ? null : e; J.repintar(); } }, [el('span', { text: e }), el('span', { class: 'b' }, [el('i', { style: 'width:' + n[e] / n[especies[0]] * 100 + '%;background:' + deEspecie(e, especies)[0] })]), el('span', { text: Math.round(n[e] / total * 100) + ' %' })]);
    })).concat(l.filter(function (p) { return !p.X; }).map(function (p) { return J.boton('Fuera del plano: ' + p.Especie, function () { editarPlanta(p); }, 'alt'); }))));
  } });
})();
