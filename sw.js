/* Service worker: guarda la app para abrir sin señal y envía la cola en segundo plano (Android). */
importScripts('cola.js');

var VERSION = 'bj-v1';
var APP = ['./', 'index.html', 'app.js', 'cola.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(APP); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION && k.indexOf('bj-') === 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return; // las llamadas al Apps Script (POST) no se tocan
  var url = new URL(req.url);
  var mismo = url.origin === self.location.origin;
  var fuente = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (!mismo && !fuente) return;

  if (req.mode === 'navigate') {
    var raiz = new URL('./', self.registration.scope).pathname;
    if (url.pathname !== raiz && url.pathname !== raiz + 'index.html') return; // p. ej. /pruebas/: solo red
    // Red primero (para recibir actualizaciones); sin señal, la copia guardada.
    e.respondWith(fetch(req).then(function (r) {
      var copia = r.clone(); caches.open(VERSION).then(function (c) { c.put('index.html', copia); });
      return r;
    }).catch(function () { return caches.match('index.html'); }));
    return;
  }
  // Copia guardada primero, y se actualiza por detrás.
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(req, { ignoreSearch: mismo }).then(function (guardada) {
      var red = fetch(req).then(function (r) {
        if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
        return r;
      }).catch(function () { return guardada; });
      return guardada || red;
    });
  }));
});

self.addEventListener('sync', function (e) {
  if (e.tag === 'enviar-cola') {
    e.waitUntil(BJ.enviarCola().then(function (r) {
      if (r.sinRed) throw new Error('sin red'); // el navegador vuelve a intentar más tarde
    }));
  }
});
