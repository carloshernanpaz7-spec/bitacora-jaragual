/* Service worker: guarda la app completa para abrir al instante y sin señal, y envía la cola en segundo plano (Android).
   Cada versión se instala entera: nunca se mezclan archivos de dos versiones. Al cambiar algo, sube VERSION. */
importScripts('js/cola.js');

var VERSION = 'bj-v5';
var APP = ['index.html', 'estilo.css', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png']
  .concat(['cola', 'nucleo', 'tipos', 'inicio', 'sistemas', 'fotos', 'cosecha', 'cultivos', 'sectores', 'metas', 'insectos', 'csv', 'arduino', 'sensores', 'clima', 'preguntar', 'ideas', 'bitacora']
    .map(function (n) { return 'js/' + n + '.js'; }));

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(APP.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION && k !== 'bj-letras' && k.indexOf('bj-') === 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return; // las llamadas al Apps Script (POST) no se tocan
  var url = new URL(req.url), base = new URL('./', self.registration.scope).pathname;
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open('bj-letras').then(function (c) { return c.match(req).then(function (g) { return g || fetch(req).then(function (r) { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }); }); }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  var ruta = url.pathname.slice(base.length) || 'index.html';
  if (APP.indexOf(ruta) < 0) return; // p. ej. /pruebas/: solo red
  e.respondWith(caches.open(VERSION).then(function (c) { return c.match(ruta).then(function (g) { return g || fetch(req); }); }));
});

self.addEventListener('sync', function (e) {
  if (e.tag === 'enviar-cola') {
    e.waitUntil(BJ.enviarCola().then(function (r) {
      if (r.sinRed) throw new Error('sin red'); // el navegador vuelve a intentar más tarde
    }));
  }
});
