/* Insectos y otros bichos de la finca: una ficha por especie y las fotos de Bichos que todavía no tienen ficha. */
(function () {
  'use strict';
  var el = J.el, CARPETA = 'Bichos', grupo = '';
  var GRUPOS = ['Insecto', 'Araña', 'Milpiés', 'Ciempiés', 'Caracol o babosa', 'Lombriz', 'Otro'];
  var SEGURIDAD = ['Segura', 'Probable', 'Por confirmar'];
  /** [columna de la hoja, título en la ficha] */
  var PARTES = [['Comportamiento', 'Cómo se comporta'], ['Importancia ecológica', 'Qué hace en la naturaleza'], ['Importancia para la gente', 'Qué tiene que ver con la gente'], ['Fuentes', 'De dónde sale']];

  function ids(b) { return String(b.Fotos || '').split(/[\s,]+/).filter(Boolean); }
  function fotos(b) { return ids(b).map(function (id) { return J.uno('Fotos', id); }).filter(Boolean); }
  function sinFicha() {
    var ya = [].concat.apply([], J.t('Insectos').map(ids));
    return J.fotosDe(function (f) { return J.plano(f.Carpeta) === J.plano(CARPETA) && ya.indexOf(f.ID) < 0; });
  }
  function falta(b) { return PARTES.slice(0, 3).filter(function (p) { return !b[p[0]]; }).length; }
  function seguridad(b) { return SEGURIDAD.indexOf(b['Identificación']) >= 0 ? b['Identificación'] : 'Por confirmar'; }
  function rejilla(l, f) {
    return el('div', { class: 'rejilla' }, l.map(function (x) { return el('button', { type: 'button', class: J.esVideo(x.ID) ? 'esvideo' : null, 'aria-label': (J.esVideo(x.ID) ? 'Video del ' : 'Foto del ') + J.fecha(x['Fecha de la foto']), onclick: function () { f(x); } }, [J.img(x.ID)]); }));
  }
  function sumarFotos(b, nuevas) { return J.guardar({ tabla: 'Insectos', fila: { ID: b.ID, Fotos: ids(b).concat(nuevas).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') } }); }

  /** b: ficha que se cambia. foto: ID de la foto con la que nace una nueva. */
  function editar(b, foto, campo) {
    var g = b ? b.Grupo : '', s = b ? seguridad(b) : 'Por confirmar', zona = el('div');
    var n = J.campo('Nombre común', {}, b && b.Nombre), c = J.campo('Nombre científico (opcional)', { autocapitalize: 'sentences', spellcheck: 'false' }, b && b['Nombre científico']);
    (function pinta() {
      J.vaciar(zona); zona.appendChild(el('span', { class: 'lab', text: 'Qué es' })); zona.appendChild(J.opciones(GRUPOS.concat(g && GRUPOS.indexOf(g) < 0 ? [g] : []), g, function (v) { g = v; pinta(); }));
      zona.appendChild(el('span', { class: 'lab', text: 'Identificación' })); zona.appendChild(J.opciones(SEGURIDAD, s, function (v) { s = v; pinta(); }, { class: 'ops c3' }));
    })();
    var partes = PARTES.map(function (p) { return J.campo(p[1] + (p[0] === 'Fuentes' ? ' (una por línea)' : ''), { tag: 'textarea', rows: p[0] === 'Fuentes' ? 2 : 4, maxlength: 4000 }, b && b[p[0]]); });
    var h = J.hoja(b ? 'Cambiar ficha' : 'Nueva ficha', [foto ? J.img(foto, 'grande', 'ancha') : null, n, c, zona].filter(Boolean).concat(partes, [J.boton('Guardar', async function () {
      if (!n.i.value.trim()) { h.msg('Falta el nombre.', 'err'); return; }
      var f = { ID: b ? b.ID : 'ins-' + J.uuid().slice(0, 13), Nombre: n.i.value.trim(), 'Nombre científico': c.i.value.trim(), Grupo: g, 'Identificación': s };
      PARTES.forEach(function (p, i) { f[p[0]] = partes[i].i.value.trim(); });
      if (!b) f.Fotos = foto || '';
      h.cerrar(); await J.guardar({ tabla: 'Insectos', fila: f }); if (!b) J.ir('insectos/' + f.ID);
    }), b ? J.borrar('Insectos', b.ID, h, function () { J.ir('insectos'); }) : null].filter(Boolean)));
    if (campo) partes[campo - 1].i.focus(); else if (!b) n.i.focus();
  }

  function repartir(f) {
    var l = J.t('Insectos');
    var h = J.hoja('¿Qué bicho es?', [J.img(f.ID, 'grande', 'ancha'), el('div', { class: 'gris', text: J.fecha(f['Fecha de la foto']) }),
      l.length ? el('div', {}, [el('span', { class: 'lab', text: 'Ya tiene ficha' }), J.opciones(l.map(function (b) { return [b.ID, b.Nombre]; }), null, function (id) { h.cerrar(); sumarFotos(J.uno('Insectos', id), [f.ID]); })]) : null,
      J.boton('Crear ficha nueva', function () { h.cerrar(); editar(null, f.ID); }), J.boton('Ver entera', function () { h.cerrar(); J.verFoto(f.ID, sinFicha()); }, 'alt')].filter(Boolean));
  }

  function lista(c) {
    var todos = J.t('Insectos').slice().sort(function (a, b) { return a.Nombre.localeCompare(b.Nombre, 'es'); }), libres = sinFicha(), m = el('main', {});
    var grupos = todos.map(function (b) { return b.Grupo; }).filter(function (g, i, a) { return g && a.indexOf(g) === i; });
    if (grupos.indexOf(grupo) < 0) grupo = '';
    c.appendChild(J.cabeza('Insectos', todos.length ? todos.length + (todos.length === 1 ? ' especie' : ' especies') : 'Y otros bichos de la finca', '')); c.appendChild(m);
    if (grupos.length > 1) m.appendChild(J.opciones([['', 'Todos']].concat(grupos), grupo, function (v) { grupo = v; J.repintar(); }));
    if (todos.length) m.appendChild(el('div', { class: 'carps' }, todos.filter(function (b) { return !grupo || b.Grupo === grupo; }).map(function (b) {
      var f = fotos(b)[0], s = seguridad(b);
      return el('a', { class: 'bicho', href: '#/insectos/' + b.ID }, [f ? J.img(f.ID) : el('div', { class: 'sinf', 'aria-hidden': 'true', text: '+' }), el('b', { text: b.Nombre }), b['Nombre científico'] ? el('i', { text: b['Nombre científico'] }) : null,
        s === 'Segura' && !falta(b) ? null : el('small', { text: [s === 'Segura' ? '' : s, falta(b) ? 'Sin terminar' : ''].filter(Boolean).join('. ') })]);
    })));
    if (libres.length) m.appendChild(el('section', {}, [J.h2('Fotos sin ficha (' + libres.length + ')'), el('div', { style: 'margin-top:10px' }, [rejilla(libres, repartir)])]));
    if (!todos.length && !libres.length) m.appendChild(J.vacio('', 'Subir la primera foto', function () { J.subirFotos({ carpeta: CARPETA }); }, 'alto'));
    else m.appendChild(J.boton('Subir fotos de bichos', function () { J.subirFotos({ carpeta: CARPETA }); }));
    m.appendChild(J.boton('Nueva ficha sin foto', function () { editar(null); }, 'alt'));
  }

  function ficha(c, id) {
    var b = J.uno('Insectos', id);
    if (!b) { c.appendChild(J.cabeza('Insectos', '', 'insectos')); c.appendChild(el('main', {}, [J.vacio('Esta ficha ya no está.', 'Ver las demás', function () { J.ir('insectos'); })])); return; }
    var l = fotos(b), m = el('main', {}), sub = function () {
      J.escogerFotos(true, async function (a) {
        var n = []; for (var i = 0; i < a.length; i++) { J.aviso('Preparando ' + (i + 1) + ' de ' + a.length + '…'); var x = await J.guardarArchivo(a[i], { carpeta: CARPETA }); if (x) n.push(x); }
        if (n.length) await sumarFotos(J.uno('Insectos', id) || b, n);
      }, true);
    };
    c.appendChild(J.cabeza(b.Nombre, '', 'insectos', el('button', { type: 'button', class: 'enlace', text: 'Cambiar', onclick: function () { editar(b); } }))); c.appendChild(m);
    if (l.length) { var i = J.img(l[0].ID, 'grande', 'ancha', b.Nombre); i.addEventListener('click', function () { J.verFoto(l[0].ID, l); }); m.appendChild(i); }
    else m.appendChild(J.vacio('', 'Subir la primera foto', sub, 'alto'));
    m.appendChild(el('div', {}, [['Nombre científico', b['Nombre científico'] ? el('i', { text: b['Nombre científico'] }) : 'Sin anotar'], ['Qué es', b.Grupo || 'Sin anotar'], ['Identificación', seguridad(b)]].map(function (f) { return el('div', { class: 'fila' }, [el('span', { text: f[0] }), el('span', {}, f[1])]); })));
    PARTES.forEach(function (p, k) {
      var t = String(b[p[0]] || '').trim(), cuerpo;
      if (!t) cuerpo = [el('div', { style: 'margin-top:10px' }, [J.vacio('', 'Escribir', function () { editar(b, '', k + 1); })])];
      else cuerpo = t.split(/\n+/).map(function (x) { x = x.trim(); var u = p[0] === 'Fuentes' && J.enlaceSeguro(x); return el('p', { style: 'margin:8px 0 0;overflow-wrap:anywhere' }, [u ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: x }) : x]); });
      m.appendChild(el('section', {}, [J.h2(p[1])].concat(cuerpo)));
    });
    if (l.length) m.appendChild(el('section', {}, [J.h2(J.mayus(J.cuantos(l.map(function (f) { return f.ID; })))), el('div', { style: 'margin-top:10px' }, [rejilla(l, function (f) { J.verFoto(f.ID, l); })]), J.boton('Agregar fotos', sub, 'alt')]));
  }

  J.pantalla('insectos', { titulo: 'Insectos', pintar: function (c, p) { if (p[0]) ficha(c, p[0]); else lista(c); } });
})();
