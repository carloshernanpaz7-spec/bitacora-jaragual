/* Fotos y videos: preparar en el celular (fecha, miniatura, sin ubicación; las fotos a 1.600 px), subir por la cola y ver por carpetas. */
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
    var w = img.videoWidth || img.naturalWidth || img.width, h = img.videoHeight || img.naturalHeight || img.height, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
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

  /* ---------- videos ---------- */
  var MAX_VIDEO = 200 * 1048576, DEJA = ['ftyp', 'moov', 'mdat', 'free', 'skip', 'wide', 'moof', 'mfra', 'sidx', 'styp', 'pnot'];
  function esArchivoVideo(a) { return /^video\//.test(a.type) || /\.(mp4|m4v|mov|3gp)$/i.test(a.name || ''); }
  function letras(u, p) { return String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]); }
  /** Borra la ubicación de la cabecera del video sin mover nada de sitio. Devuelve la fecha de grabación, si la trae. */
  function limpiarCabecera(u) {
    var v = new DataView(u.buffer, u.byteOffset, u.byteLength), ms = 0, i, m;
    for (i = 4; i + 4 <= u.length; i++) {
      var t = letras(u, i);
      if (t === 'mvhd' && !ms && i + 16 <= u.length) { ms = ((u[i + 4] === 1 ? v.getUint32(i + 8) * 4294967296 + v.getUint32(i + 12) : v.getUint32(i + 8)) - 2082844800) * 1000; if (!(ms > 9466848e5 && ms < Date.now() + 864e5)) ms = -1; }
      if (['\u00a9xyz', 'loci', 'uuid', 'XMP_'].indexOf(t) < 0) continue;
      var n = v.getUint32(i - 4); if (n < 8 || i - 4 + n > u.length) continue;
      u.set([102, 114, 101, 101], i); u.fill(0, i + 4, i - 4 + n); i += n - 5; // "free": un espacio vacío
    }
    var tx = new TextDecoder('latin1').decode(u), re = /[+-]\d{1,3}\.\d{2,}[+-]\d{1,3}\.\d{2,}([+-]\d+(\.\d+)?)?/g; // así la escribe el iPhone
    while ((m = re.exec(tx))) for (var k = 0; k < m[0].length; k++) if (/\d/.test(m[0][k])) u[m.index + k] = 48;
    return ms > 0 ? ms : 0;
  }
  /** Copia del video sin ubicación. Solo lee la cabecera: la imagen y el sonido quedan iguales. */
  async function limpiarVideo(a) {
    var p = 0, partes = [], ms = 0, tipo = 'video/mp4', hay = false;
    while (p + 8 <= a.size) {
      var c = new Uint8Array(await a.slice(p, p + 16).arrayBuffer()), v = new DataView(c.buffer), n = v.getUint32(0), t = letras(c, 4);
      if (n === 1 && c.length === 16) n = v.getUint32(8) * 4294967296 + v.getUint32(12); else if (n === 0) n = a.size - p;
      if (!/^[\w\u00a9 -]{4}$/.test(t) || n < 8 || p + n > a.size) break;
      if (t === 'ftyp') { var marca = letras(c, 8); tipo = marca === 'qt  ' ? 'video/quicktime' : /^3g/.test(marca) ? 'video/3gpp' : 'video/mp4'; }
      if (t === 'moov') { var u = new Uint8Array(await a.slice(p, p + n).arrayBuffer()); ms = limpiarCabecera(u); hay = true; partes.push(u); }
      else if (DEJA.indexOf(t) >= 0) partes.push(a.slice(p, p + n));
      else { var z = new Uint8Array(n); new DataView(z.buffer).setUint32(0, n); z.set([102, 114, 101, 101], 4); partes.push(z); }
      p += n;
    }
    if (!hay) throw new Error('No se pudo leer "' + (a.name || 'el video') + '". Sirven los videos MP4 y MOV.');
    return { blob: new Blob(partes, { type: 'video/mp4' }), tipo: tipo, ms: ms };
  }
  /** Un cuadro del video. Si este teléfono no lo sabe abrir, queda un fondo liso y el video sube igual. */
  async function cuadro(blob) {
    var u = URL.createObjectURL(blob), v = document.createElement('video'), lista = function (ev, ms) { return new Promise(function (res, rej) { v.addEventListener(ev, res, { once: true }); v.addEventListener('error', rej, { once: true }); setTimeout(rej, ms); }); };
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    try {
      var carga = lista('loadeddata', 8000); v.src = u; var pl = v.play(); if (pl) pl.catch(function () {}); await carga; v.pause();
      if (!v.videoWidth) throw new Error('solo sonido');
      var va = lista('seeked', 4000); v.currentTime = isFinite(v.duration) ? Math.min(1, v.duration / 2) : 0.1; try { await va; } catch (e) { /* sirve el primer cuadro */ }
      return await dibujar(v, 640, 0.75);
    } catch (e) { var c = document.createElement('canvas'); c.width = 640; c.height = 480; var g = c.getContext('2d'); g.fillStyle = '#2c3b30'; g.fillRect(0, 0, 640, 480); return dibujar(c, 640, 0.75); }
    finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
  }
  J.prepararVideo = async function (a) {
    if (a.size > MAX_VIDEO) throw new Error('El video pesa ' + Math.round(a.size / 1048576) + ' MB y el máximo es 200. Recórtalo o grábalo en menor calidad.');
    var r = await limpiarVideo(a);
    return { video: r.blob, tipo: r.tipo, fecha: aFecha(r.ms || a.lastModified || Date.now()), mini: await cuadro(r.blob) };
  };
  J.guardarVideo = async function (archivo, o) {
    try {
      var p = await J.prepararVideo(archivo), id = 'v-' + J.uuid(), g;
      await J.local.poner('fotos', 'video:' + id, p.video); g = await J.local.leer('fotos', 'video:' + id);
      if (!g || g.size !== p.video.size) throw new Error('No hay espacio en el teléfono para guardar el video.');
      await J.local.poner('fotos', 'mini:' + id, p.mini);
      await J.encolar('video_subir', { id: id, carpeta: o.carpeta, sistema: o.sistema || '', fecha: p.fecha, quien: J.quien(), descripcion: '', tipo: p.tipo, mini: await aB64(p.mini) }, 'video', id);
      J.limpiarVideos(id);
      return id;
    } catch (e) { J.aviso(e.message || 'No se pudo preparar el video.', 'err'); return ''; }
  };
  J.guardarArchivo = function (a, o) { return esArchivoVideo(a) ? J.guardarVideo(a, o) : J.guardarFoto(a, o); };
  /** "2 fotos y 1 video" */
  J.cuantos = function (ids) {
    var v = ids.filter(J.esVideo).length, f = ids.length - v;
    return [f ? f + (f === 1 ? ' foto' : ' fotos') : '', v ? v + (v === 1 ? ' video' : ' videos') : ''].filter(Boolean).join(' y ');
  };

  function pedirArchivos(varias, camara, f, acepta) {
    var i = el('input', { type: 'file', accept: acepta || 'image/*', multiple: varias, capture: camara ? 'environment' : null, hidden: true });
    i.addEventListener('change', function () { var l = Array.from(i.files); i.remove(); if (l.length) f(l); }); document.body.appendChild(i); i.click();
  }
  J.escogerFotos = function (varias, f, conVideo) {
    var op = conVideo ? [['Tomar foto', true, 'image/*'], ['Grabar video', true, 'video/*'], ['Galería', false, 'image/*,video/*']] : [['Cámara', true], ['Galería', false]];
    var h = J.hoja(conVideo ? 'Foto o video' : 'Foto', [el('div', { class: 'ops ' + (conVideo ? 'c3' : 'c2') }, op.map(function (x) { return el('button', { type: 'button', text: x[0], onclick: function () { h.cerrar(); pedirArchivos(varias && !x[1], x[1], f, x[2]); } }); }))]);
  };
  /** o: {carpeta, sistema}. Sin carpeta, la pregunta. */
  J.subirFotos = function (o) {
    J.escogerFotos(true, async function (l) {
      var carpeta = J.carpetaDe(o.carpeta), ids = [], id;
      for (var i = 0; i < l.length; i++) { J.aviso('Preparando ' + (i + 1) + ' de ' + l.length + '…'); id = await J.guardarArchivo(l[i], { carpeta: carpeta, sistema: o.sistema }); if (id) ids.push(id); }
      if (J.datos.carpetas.indexOf(carpeta) < 0) J.datos.carpetas.push(carpeta);
      J.repintar();
      if (ids.length === l.length) J.aviso('En el teléfono: ' + J.cuantos(ids) + '. ' + (!J.enLinea() ? 'Se manda al volver la señal.' : ids.some(J.esVideo) ? 'Deja la app abierta mientras sube el video.' : 'Subiendo.'));
      J.enviar();
    }, true);
  };

  /* ---------- ver una foto entera ---------- */
  J.verFoto = function (id, lista) {
    var i = Math.max(0, lista.map(function (f) { return f.ID; }).indexOf(id)), d = el('dialog', { class: 'ver' }), x0 = null, url = '';
    function pinta() {
      var f = lista[i] || J.uno('Fotos', id); if (!f) return;
      J.vaciar(d); d.appendChild(el('button', { type: 'button', class: 'cerrar', 'aria-label': 'Cerrar', text: '×', onclick: function () { d.close(); } }));
      var im = J.img(f.ID, 'mini'); d.appendChild(im); if (J.esVideo(f.ID)) video(f, im); else J.fotoUrl(f.ID, 'mini').then(function () { J.ponerFoto(im, f.ID, 'grande'); });
      d.appendChild(el('div', { class: 'pie' }, [el('span', { text: [J.fecha(f['Fecha de la foto']), J.NOMBRE[f['Subida por']] || '', f['Descripción']].filter(Boolean).join(' · ') }), el('button', { type: 'button', class: 'enlace', text: 'Borrar', onclick: function () { J.conAdmin(async function (pin) {
        if (!confirm('¿Borrar ' + (J.esVideo(f.ID) ? 'el video' : 'la foto') + '? Queda en la papelera de Drive.')) return;
        try { await J.pedir('archivar', { tabla: 'Fotos', id: f.ID, pinAdmin: pin }); } catch (e) { J.aviso(e.message, 'err'); return; }
        J.datos.Fotos = J.datos.Fotos.filter(function (y) { return y.ID !== f.ID; }); ['mini:', 'grande:', 'video:'].forEach(function (t) { J.local.quitar('fotos', t + f.ID); }); d.close(); J.repintar();
      }); } })]));
    }
    /** Si el video está en el teléfono sale de una vez; si no, un botón para traerlo, porque gasta datos. */
    function video(f, im) {
      var b, aqui = function () { return d.open && im.isConnected; };
      function mostrar(blob) {
        if (!blob || !aqui()) return;
        var u = URL.createObjectURL(blob), v = el('video', { class: 'foto', controls: true, playsinline: true, src: u });
        v.addEventListener('error', function () { J.aviso('Este aparato no sabe abrir ese video. Prueba en otro o ábrelo en Drive.', 'err'); });
        soltar(); url = u; if (b) b.remove(); im.replaceWith(v); var p = v.play(); if (p) p.catch(function () { /* espera el toque */ });
      }
      J.local.leer('fotos', 'video:' + f.ID).then(function (x) {
        if (x) { mostrar(x); return; } if (!aqui()) return;
        b = J.boton('Ver video', async function () {
          b.disabled = true; b.textContent = 'Trayendo el video…';
          try { mostrar(await J.traerVideo(f.ID, function (p) { b.textContent = 'Trayendo ' + Math.round(p * 100) + ' %'; }, aqui)); } catch (e) { J.aviso(e.message, 'err'); b.disabled = false; b.textContent = 'Ver video'; }
        }, 'sol peq vervideo'); d.appendChild(b);
      });
    }
    function soltar() { if (url) URL.revokeObjectURL(url); url = ''; }
    d.addEventListener('pointerdown', function (e) { x0 = e.target.tagName === 'VIDEO' ? null : e.clientX; });
    d.addEventListener('pointerup', function (e) { if (x0 === null) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50 && lista[i + (dx < 0 ? 1 : -1)]) { i += dx < 0 ? 1 : -1; pinta(); } });
    d.addEventListener('keydown', function (e) { var n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (n && e.target.tagName !== 'VIDEO' && lista[i + n]) { i += n; pinta(); } });
    d.addEventListener('close', function () { d.remove(); soltar(); });
    document.body.appendChild(d); d.showModal(); pinta();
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
    c.appendChild(J.cabeza(n, J.cuantos(l.map(function (f) { return f.ID; })), 'fotos'));
    c.appendChild(el('main', {}, l.length ? [J.boton('Subir fotos o videos', subir), el('div', { class: 'rejilla' }, l.slice(0, ver).map(function (f) { return el('button', { type: 'button', class: J.esVideo(f.ID) ? 'esvideo' : null, 'aria-label': (J.esVideo(f.ID) ? 'Video del ' : 'Foto del ') + J.fecha(f['Fecha de la foto']), onclick: function () { J.verFoto(f.ID, l); } }, [J.img(f.ID)]); })),
      l.length > ver ? J.boton('Ver más', function () { ver += 60; J.repintar(); }, 'alt') : null].filter(Boolean) : [J.vacio('', 'Subir la primera foto o video', subir, 'alto')]));
  }
})();
