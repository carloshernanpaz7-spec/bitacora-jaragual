/* Fotos: preparar en el celular (fecha, 1.600 px, miniatura, sin ubicación), subir por la cola y ver por carpetas. */
(function () {
  'use strict';
  var el = J.el;

  /* ---------- fecha de la foto, leída del archivo antes de tocarlo ---------- */
  J.fechaExif = function (buf) {
    try {
      var v = new DataView(buf), i = 2;
      if (v.getUint16(0) !== 0xFFD8) return '';
      while (i + 4 < v.byteLength) {
        var m = v.getUint16(i), largo = v.getUint16(i + 2);
        if (m === 0xFFDA) return '';
        if (m === 0xFFE1 && v.getUint32(i + 4) === 0x45786966) {
          var t = i + 10, le = v.getUint16(t) === 0x4949, u16 = function (p) { return v.getUint16(t + p, le); }, u32 = function (p) { return v.getUint32(t + p, le); };
          var buscar = function (ifd, tag) { for (var k = 0, n = u16(ifd); k < n; k++) if (u16(ifd + 2 + k * 12) === tag) return ifd + 2 + k * 12; return -1; };
          var texto = function (e) { if (e < 0) return ''; var p = u32(e + 8), s = ''; for (var k = 0; k < 19; k++) s += String.fromCharCode(v.getUint8(t + p + k)); return s; };
          var ifd0 = u32(4), ex = buscar(ifd0, 0x8769), f = (ex >= 0 && texto(buscar(u32(ex + 8), 0x9003))) || texto(buscar(ifd0, 0x0132));
          var x = f.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2})/);
          return x && x[1] > '1990' ? x[1] + '-' + x[2] + '-' + x[3] + ' ' + x[4] : '';
        }
        i += 2 + largo;
      }
    } catch (e) { /* archivo raro: se usa la fecha del archivo */ }
    return '';
  };
  function aFecha(ms) { var d = new Date(ms); return d.getFullYear() + '-' + J.dos(d.getMonth() + 1) + '-' + J.dos(d.getDate()) + ' ' + J.dos(d.getHours()) + ':' + J.dos(d.getMinutes()); }
  async function abrirImagen(blob) {
    if (window.createImageBitmap) try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { /* prueba de la otra manera */ }
    var u = URL.createObjectURL(blob);
    try { return await new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = u; }); } finally { setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }
  }
  function dibujar(img, max, calidad) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function (res, rej) { c.toBlob(function (b) { if (b) res(b); else rej(new Error('No se pudo preparar la foto')); }, 'image/jpeg', calidad); });
  }
  /** Volver a dibujarla le quita la ubicación y todo lo demás que traiga el archivo. */
  J.prepararFoto = async function (archivo) {
    var cab = await archivo.slice(0, 262144).arrayBuffer(), img;
    try { img = await abrirImagen(archivo); } catch (e) { throw new Error('No se pudo abrir "' + (archivo.name || 'la foto') + '". Si es HEIC, ponla en la carpeta de Drive.'); }
    var r = { fecha: J.fechaExif(cab) || aFecha(archivo.lastModified || Date.now()), grande: await dibujar(img, 1600, 0.85), mini: await dibujar(img, 400, 0.8) };
    if (img.close) img.close();
    return r;
  };
  function aB64(b) { return new Promise(function (res, rej) { var f = new FileReader(); f.onload = function () { res(String(f.result).split(',')[1]); }; f.onerror = rej; f.readAsDataURL(b); }); }

  /** Prepara, guarda en el teléfono y pone en la cola. Devuelve el ID de la foto. */
  J.guardarFoto = async function (archivo, o) {
    var p; try { p = await J.prepararFoto(archivo); } catch (e) { J.aviso(e.message, 'err'); return ''; }
    var id = 'f-' + J.uuid();
    await J.local.poner('fotos', 'grande:' + id, p.grande); await J.local.poner('fotos', 'mini:' + id, p.mini);
    await J.encolar('foto_subir', { id: id, carpeta: o.carpeta, sistema: o.sistema || '', fecha: p.fecha, quien: J.quien(), descripcion: '', grande: await aB64(p.grande), mini: await aB64(p.mini) }, 'foto', id);
    return id;
  };
  function pedirArchivos(varias, camara, f) {
    var i = el('input', { type: 'file', accept: 'image/*', multiple: varias, capture: camara ? 'environment' : null, hidden: true });
    i.addEventListener('change', function () { var l = Array.from(i.files); i.remove(); if (l.length) f(l); }); document.body.appendChild(i); i.click();
  }
  J.escogerFotos = function (varias, f) {
    var h = J.hoja('Foto', [el('div', { class: 'ops c2' }, [['Cámara', true], ['Galería', false]].map(function (x) { return el('button', { type: 'button', text: x[0], onclick: function () { h.cerrar(); pedirArchivos(varias && !x[1], x[1], f); } }); }))]);
  };
  /** o: {carpeta, sistema}. Sin carpeta, la pregunta. */
  J.subirFotos = function (o) {
    J.escogerFotos(true, async function (l) {
      var carpeta = J.carpetaDe(o.carpeta), bien = 0;
      for (var i = 0; i < l.length; i++) { J.aviso('Preparando ' + (i + 1) + ' de ' + l.length + '…'); if (await J.guardarFoto(l[i], { carpeta: carpeta, sistema: o.sistema })) bien++; }
      if (J.datos.carpetas.indexOf(carpeta) < 0) J.datos.carpetas.push(carpeta);
      J.repintar();
      if (bien) J.aviso((bien === 1 ? 'Foto guardada' : bien + ' fotos guardadas') + (J.enLinea() ? '' : '. Se mandan al volver la señal') + '.');
      J.enviar();
    });
  };

  /* ---------- ver una foto entera ---------- */
  J.verFoto = function (id, lista) {
    var i = Math.max(0, lista.map(function (f) { return f.ID; }).indexOf(id)), d = el('dialog', { class: 'ver' }), x0 = null;
    function pinta() {
      var f = lista[i] || J.uno('Fotos', id); if (!f) return;
      J.vaciar(d); d.appendChild(el('button', { type: 'button', class: 'cerrar', 'aria-label': 'Cerrar', text: '×', onclick: function () { d.close(); } }));
      var im = J.img(f.ID, 'mini'); d.appendChild(im); J.fotoUrl(f.ID, 'mini').then(function () { J.ponerFoto(im, f.ID, 'grande'); });
      d.appendChild(el('div', { class: 'pie' }, [el('span', { text: [J.fecha(f['Fecha de la foto']), J.NOMBRE[f['Subida por']] || '', f['Descripción']].filter(Boolean).join(' · ') }), el('button', { type: 'button', class: 'enlace', text: 'Borrar', onclick: function () { J.conAdmin(async function (pin) {
        if (!confirm('¿Borrar la foto? Queda en la papelera de Drive.')) return;
        try { await J.pedir('archivar', { tabla: 'Fotos', id: f.ID, pinAdmin: pin }); } catch (e) { J.aviso(e.message, 'err'); return; }
        J.datos.Fotos = J.datos.Fotos.filter(function (y) { return y.ID !== f.ID; }); ['mini:', 'grande:'].forEach(function (t) { J.local.quitar('fotos', t + f.ID); }); d.close(); J.repintar();
      }); } })]));
    }
    d.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
    d.addEventListener('pointerup', function (e) { if (x0 === null) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50 && lista[i + (dx < 0 ? 1 : -1)]) { i += dx < 0 ? 1 : -1; pinta(); } });
    d.addEventListener('keydown', function (e) { var n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (n && lista[i + n]) { i += n; pinta(); } });
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d); pinta(); d.showModal();
  };

  /* ---------- pantallas ---------- */
  var ver = 60;
  J.pantalla('fotos', { titulo: 'Fotos', barra: 'fotos', pintar: function (c, p) {
    if (p[0]) { carpeta(c, p[0]); return; }
    ver = 60; c.appendChild(J.cabeza('Fotos', ''));
    var nombres = J.datos.carpetas.slice(), todas = J.fotosDe();
    todas.forEach(function (f) { if (f.Carpeta && nombres.indexOf(f.Carpeta) < 0) nombres.push(f.Carpeta); });
    nombres.sort(function (a, b) { return (b === 'Cosecha') - (a === 'Cosecha') || a.localeCompare(b, 'es'); });
    if (nombres.indexOf('Cosecha') < 0) nombres.unshift('Cosecha');
    c.appendChild(el('main', {}, [el('div', { class: 'carps' }, nombres.map(function (n) {
      var l = todas.filter(function (f) { return f.Carpeta === n; });
      return el('a', { href: n === 'Cosecha' ? '#/cosecha' : '#/fotos/' + encodeURIComponent(n) }, [l.length ? J.img(l[0].ID) : el('div', { class: 'sinf', 'aria-hidden': 'true', text: '+' }), el('span', {}, [n, el('small', { text: l.length })])]);
    })), J.boton('Nueva carpeta', function () {
      var n = J.campo('Nombre'), h = J.hoja('Nueva carpeta', [n, J.boton('Crear', async function () {
        var v = n.i.value.trim().replace(/\s+/g, ' ');
        if (!v || J.carpetaDe(v) !== v) { h.msg('Usa solo letras y números, hasta 40.', 'err'); return; }
        h.cerrar(); await J.encolar('carpeta_crear', { nombre: v }); J.enviar(); J.ir('fotos/' + encodeURIComponent(v));
      })]); n.i.focus();
    }, 'alt')]));
  } });
  function carpeta(c, n) {
    var l = J.fotosDe(function (f) { return f.Carpeta === n; }), subir = function () { J.subirFotos({ carpeta: n }); };
    c.appendChild(J.cabeza(n, l.length ? l.length + (l.length === 1 ? ' foto' : ' fotos') : '', 'fotos'));
    c.appendChild(el('main', {}, l.length ? [J.boton('Subir fotos', subir), el('div', { class: 'rejilla' }, l.slice(0, ver).map(function (f) { return el('button', { type: 'button', 'aria-label': 'Foto del ' + J.fecha(f['Fecha de la foto']), onclick: function () { J.verFoto(f.ID, l); } }, [J.img(f.ID)]); })),
      l.length > ver ? J.boton('Ver más', function () { ver += 60; J.repintar(); }, 'alt') : null].filter(Boolean) : [J.vacio('', 'Subir la primera foto', subir, 'alto')]));
  }
})();
