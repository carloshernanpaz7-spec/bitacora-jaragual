/* Cosecha: las fotos regadas sobre el plano. Cada pedazo muestra, en su lugar, el trozo que le toca de una foto distinta. */
(function () {
  'use strict';
  var el = J.el;
  function azar(semilla) { var a = semilla >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function semillaDe(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h; }

  /** Reparte fotos (de la más nueva a la más vieja) en cols × filas. Mismas fotos → mismo orden.
   *  Usa primero las recientes y no pone la misma en pedazos vecinos (con 2 o 3 fotos cuida los lados). */
  J.repartir = function (ids, cols, filas) {
    var n = cols * filas, l = ids.slice(0, n), r = [], usos = {}, az = azar(semillaDe(l.join('|')));
    if (!l.length) return [];
    for (var i = 0; i < n; i++) {
      var f = Math.floor(i / cols), c = i % cols, lado = [], esq = [];
      if (c) lado.push(r[i - 1]); if (f) { lado.push(r[i - cols]); if (c) esq.push(r[i - cols - 1]); if (c < cols - 1) esq.push(r[i - cols + 1]); }
      var sirve = l.filter(function (x) { return lado.indexOf(x) < 0 && esq.indexOf(x) < 0; });
      if (!sirve.length) sirve = l.filter(function (x) { return lado.indexOf(x) < 0; });
      if (!sirve.length) sirve = l;
      var min = Math.min.apply(0, sirve.map(function (x) { return usos[x] || 0; }));
      sirve = sirve.filter(function (x) { return (usos[x] || 0) === min; });
      r.push(sirve[Math.floor(az() * sirve.length)]); usos[r[i]] = (usos[r[i]] || 0) + 1;
    }
    return r;
  };

  function icono() { var s = J.svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s.appendChild(J.svg('path', { d: 'M4 8h3l2-3h6l2 3h3v11H4z' })); s.appendChild(J.svg('circle', { cx: 12, cy: 13, r: 3.5 })); return s; }
  var medir = null;
  J.pantalla('cosecha', { titulo: 'Cosecha', barra: 'fotos', pintar: function (c) {
    var fotos = J.fotosDe(function (f) { return J.plano(f.Carpeta) === 'cosecha' && !J.esVideo(f.ID); }), ids = fotos.map(function (f) { return f.ID; }), plancha = el('div', { class: 'plancha' });
    c.appendChild(el('div', { class: 'cosecha' }, [el('header', { class: 'cab' }, [el('div', { class: 'in' }, [el('div', { class: 'cabfila' }, [el('h1', { text: 'Cosecha' }), el('a', { class: 'enlace', href: '#/fotos/Cosecha', text: 'Fotos y videos' }), el('a', { class: 'enlace', href: '#/fotos', text: 'Carpetas' })])])]), plancha]));
    function pinta() {
      J.vaciar(plancha);
      var W = plancha.clientWidth, H = plancha.clientHeight, cols = Math.max(3, Math.round(W / 98)), filas = Math.max(3, Math.round(H / 140)), pw = W / cols, ph = H / filas, az = azar(7);
      if (!ids.length) { plancha.appendChild(el('div', { style: 'position:absolute;inset:0;display:grid;place-items:center' }, [J.boton('Tomar la primera foto', tomar, 'sol peq')])); return; }
      J.repartir(ids, cols, filas).forEach(function (id, i) {
        var x = (i % cols) * pw - 5 + (az() - .5) * 8, y = Math.floor(i / cols) * ph - 5 + (az() - .5) * 8, giro = (az() - .5) * 7;
        var im = el('img', { alt: '', style: 'left:' + (-x - 4) + 'px;top:' + (-y - 4) + 'px;width:' + W + 'px;height:' + H + 'px' });
        J.ponerFoto(im, id, 'mini').then(function () { J.ponerFoto(im, id, 'grande'); });
        plancha.appendChild(el('button', { type: 'button', class: 'pedazo', 'aria-label': 'Abrir la foto', style: 'left:' + x + 'px;top:' + y + 'px;width:' + (pw + 12) + 'px;height:' + (ph + 12) + 'px;transform:rotate(' + giro.toFixed(2) + 'deg)', onclick: function () { entera(id); } }, [im]));
      });
      plancha.appendChild(el('button', { type: 'button', class: 'camara', 'aria-label': 'Tomar una foto', onclick: tomar }, [icono()]));
    }
    function entera(id) {
      var im = el('img', { alt: 'Foto de la cosecha' }); J.ponerFoto(im, id, 'mini').then(function () { J.ponerFoto(im, id, 'grande'); });
      var b = el('button', { type: 'button', class: 'entera', 'aria-label': 'Volver', onclick: function () { b.remove(); } }, [im]); plancha.appendChild(b); b.style.zIndex = 3; b.focus();
    }
    async function guarda(l) { for (var i = 0; i < l.length; i++) await J.guardarFoto(l[i], { carpeta: 'Cosecha' }); J.repintar(); J.enviar(); }
    /** Cámara con la foto anterior transparente encima. Si el navegador no deja, la cámara o galería normales. */
    async function tomar() {
      var flujo = null;
      try { if (ids.length) flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } } }); } catch (e) { /* sin permiso o sin cámara */ }
      if (!flujo) { J.escogerFotos(true, guarda); return; }
      var v = el('video', { autoplay: true, playsinline: true }), f = el('img', { class: 'fant', alt: '' }), d = el('dialog', { class: 'ver' });
      v.muted = true; v.srcObject = flujo; J.ponerFoto(f, ids[0], 'grande');
      d.appendChild(el('div', { class: 'visor' }, [v, f, el('button', { type: 'button', class: 'cerrar', 'aria-label': 'Cerrar', text: '×', onclick: function () { d.close(); } }), el('button', { type: 'button', class: 'toma', 'aria-label': 'Tomar la foto', onclick: function () {
        if (!v.videoWidth) return;
        var k = document.createElement('canvas'); k.width = v.videoWidth; k.height = v.videoHeight; k.getContext('2d').drawImage(v, 0, 0);
        k.toBlob(function (b) { d.close(); if (b) guarda([new File([b], 'cosecha.jpg', { type: 'image/jpeg', lastModified: Date.now() })]); }, 'image/jpeg', .92);
      } })]));
      d.addEventListener('close', function () { flujo.getTracks().forEach(function (t) { t.stop(); }); d.remove(); });
      document.body.appendChild(d); d.showModal();
    }
    pinta(); medir = pinta;
  }, salir: function () { medir = null; } });
  var ancho = innerWidth;
  addEventListener('resize', function () { if (medir && innerWidth !== ancho) { ancho = innerWidth; medir(); } });
})();
