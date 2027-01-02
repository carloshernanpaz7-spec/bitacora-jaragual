/* Inicio: portada, qué hay en cosecha, cómo viene el mes, próxima subida y accesos. */
(function () {
  'use strict';
  var el = J.el;
  function acceso(ruta, nombre, sub, foto) {
    return el('a', { href: '#/' + ruta }, [foto ? J.img(foto.ID, 'mini') : el('span', { class: 'sinfoto', 'aria-hidden': 'true', text: nombre[0] }), el('span', {}, [el('b', { text: nombre }), el('small', { text: sub })])]);
  }
  function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
  J.pantalla('inicio', { titulo: 'Inicio', nueva: false, pintar: function (c) {
    var p = el('div', { class: 'portada' }), fotos = J.fotosDe(function (f) { return !J.esVideo(f.ID); }), paisaje = fotos.filter(function (f) { return J.plano(f.Carpeta) === 'paisaje'; })[0] || fotos[0];
    p.appendChild(paisaje ? J.img(paisaje.ID, 'grande', '', 'El Jaragual') : J.vacio('', 'Subir la primera foto', function () { J.ir('fotos/Paisaje'); }));
    p.appendChild(el('div', { class: 'pie' }, [el('h1', { text: 'El Jaragual' }), el('div', { text: 'Zona alta de Sonso, cerca de 1.620 m de altura' })]));
    c.appendChild(p);
    var m = el('main', {}); c.appendChild(m);
    var mes = new Date().getMonth() + 1, hay = J.enCosecha ? J.enCosecha(mes) : [], cl = J.climaSiguiente ? J.climaSiguiente() : null;
    m.appendChild(el('div', { class: 'dos' }, [
      el('a', { class: 'tarj', href: '#/cultivos', style: 'background:#6b4a2f;color:#fff' }, [el('span', { text: 'En cosecha ahora' }), el('span', { class: 'gr', text: hay[0] || 'Nada anotado' }), el('span', { text: hay.length > 1 ? 'También ' + hay.slice(1, 4).join(', ').toLowerCase() : hay.length ? '' : 'Anotar una cosecha' })]),
      el('a', { class: 'tarj', href: '#/clima', style: 'background:var(--banana);color:var(--bananaInk)' }, [el('span', { text: cl ? cl.mes + ' viene' : 'El mes que viene' }), el('span', { class: 'gr', text: cl ? cl.corto : 'Sin informe' }), el('span', { text: cl ? cl.lluvia : 'Ver los próximos 7 días' })]),
    ]));
    var t = J.pendientes ? J.pendientes() : [];
    m.appendChild(el('a', { class: 'tarj', href: '#/ideas', style: 'background:var(--suave);color:var(--ink)' }, [el('b', { text: 'Para la próxima subida' }),
      el('span', { text: t.length ? t.slice(0, 2).map(function (x) { return x['Título']; }).join('. ') + (t.length > 2 ? '. Y ' + plural(t.length - 2, 'cosa más.', 'cosas más.') : '.') : 'Agregar la primera tarea' })]));
    function de(carpeta) { var k = J.plano(carpeta); return fotos.filter(function (f) { return J.plano(f.Carpeta) === k; })[0]; }
    function deSis(id) { var s = J.uno('Sistemas', id), f = s && s.Foto; return f ? { ID: f } : fotos.filter(function (x) { return x.Sistema === id; })[0]; }
    var v = J.visitas && J.visitas(), s = J.t('Sistemas').filter(function (x) { return x.Estado !== 'Pausado'; }), me = J.t('Metas'), ins = J.t('Insectos');
    function sigue(id) { var x = t.filter(function (y) { return y.Sistema === id; })[0]; return x ? x['Título'] : (J.ultimoDato && J.ultimoDato(id)) || 'Sin medidas'; }
    m.appendChild(el('div', { class: 'accesos' }, [
      acceso('bitacora', 'Bitácora', v ? plural(v.total, 'relato', 'relatos') : 'Lo que se hizo', de('La casa')),
      acceso('sistemas', 'Sistemas', s.length ? s.length + ' andando' : 'Crear el primero', de('Plantas y frutos')),
      acceso('compost', 'Compost', sigue('compost'), deSis('compost')),
      acceso('lombrices', 'Lombrices', sigue('lombrices'), deSis('lombrices') || de('Suelo')),
      acceso('ideas', 'Ideas', 'Novedades y qué probar', de('Hongos y líquenes')),
      acceso('sectores', 'Sectores', 'Qué hay en cada parte', de('Paisaje')),
      acceso('invernadero', 'Invernadero', plural(J.t('Plantas').length, 'planta', 'plantas'), deSis('invernadero')),
      acceso('metas', 'Metas', me.length ? plural(me.length, 'meta', 'metas') : 'Crear la primera', null),
      acceso('insectos', 'Insectos', ins.length ? plural(ins.length, 'especie', 'especies') : 'Bichos de la finca', de('Bichos')),
      acceso('datos', 'Datos', J.t('Sensores').length ? plural(J.t('Sensores').length, 'sensor', 'sensores') : 'Sensores', null),
      acceso('cosecha', 'Cosecha', 'Fotos de cada subida', de('Cosecha')),
    ]));
  } });
})();
