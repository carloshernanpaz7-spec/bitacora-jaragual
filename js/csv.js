/* Lector del .CSV de la microSD. Sin pantalla: recibe texto y devuelve datos, para poder probarlo solo. */
(function () {
  'use strict';
  var CSV = J.csv = {};
  CSV.numero = function (s) {
    s = String(s === undefined ? '' : s).trim().replace(/^"|"$/g, '');
    if (/^[-+]?\d{1,9}(,\d+)?$/.test(s)) s = s.replace(',', '.');
    return /^[-+]?\d{1,9}(\.\d+)?$/.test(s) ? Number(s) : null;
  };
  function partir(l, sep) {
    var r = [], c = '', q = false;
    for (var i = 0; i < l.length; i++) {
      if (l[i] === '"') { if (q && l[i + 1] === '"') { c += '"'; i++; } else q = !q; }
      else if (l[i] === sep && !q) { r.push(c.trim()); c = ''; } else c += l[i];
    }
    r.push(c.trim()); return r;
  }
  var RE_F = /^(\d{1,4})[-\/.](\d{1,2})[-\/.](\d{1,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([ap])?\.?\s*m?\.?)?$/i, RE_H = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
  function esFecha(s) { return RE_F.test(s); }

  /** Separa el archivo. Devuelve {sep, enc, filas}. Lanza Error si no parece un archivo de lecturas. */
  CSV.abrir = function (texto) {
    texto = String(texto || '').replace(/^\uFEFF/, '').replace(/\u0000/g, ''); // un corte de luz deja ceros en la tarjeta
    var l = texto.split(/\r\n|\n|\r/).filter(function (x) { return x.trim() && x[0] !== '#'; });
    if (!l.length) throw new Error('El archivo está vacío.');
    var muestra = l.slice(0, 30), sep = [';', '\t', ','].map(function (s) { return [s, muestra.filter(function (x) { return x.indexOf(s) >= 0; }).length]; }).sort(function (a, b) { return b[1] - a[1]; })[0];
    if (!sep[1]) throw new Error('Esto no parece un archivo de lecturas.');
    var f = l.map(function (x) { return partir(x, sep[0]); });
    if (!f.slice(0, 200).some(function (x) { return x.some(esFecha); })) throw new Error('No encontré fechas en el archivo.');
    var enc = f[0].some(esFecha) ? null : f.shift();
    if (enc) { var clave = enc.join('|'); f = f.filter(function (x) { return x.join('|') !== clave; }); } // el equipo repite el encabezado al reiniciar
    var n = Math.max.apply(0, f.slice(0, 200).map(function (x) { return x.length; }).concat(enc ? [enc.length] : []));
    enc = enc || []; for (var i = 0; i < n; i++) enc[i] = enc[i] || 'Columna ' + (i + 1);
    return { sep: sep[0], enc: enc, filas: f };
  };

  /** Adivina qué columna es cuál: {fecha, hora, canales: {canal: columna}, formato: 'amd'|'dma'|'mda', dudoso}. */
  CSV.emparejar = function (a, canales) {
    var m = a.filas.slice(0, 200), n = a.enc.length, r = { fecha: -1, hora: -1, canales: {} }, i;
    for (i = 0; i < n; i++) {
      var con = m.filter(function (f) { return f[i]; });
      if (r.fecha < 0 && con.length && con.filter(function (f) { return esFecha(f[i]); }).length >= con.length / 2) r.fecha = i;
      else if (r.hora < 0 && con.length && con.filter(function (f) { return RE_H.test(f[i]); }).length > con.length / 2) r.hora = i;
    }
    if (r.hora >= 0 && m.some(function (f) { return /:/.test(f[r.fecha] || ''); })) r.hora = -1; // la fecha ya trae hora
    var limpio = function (s) { return J.plano(s).replace(/[^a-z0-9]/g, ''); }, libres = [];
    for (i = 0; i < n; i++) if (i !== r.fecha && i !== r.hora) libres.push(i);
    canales.forEach(function (c) { // nombre exacto, luego nombre + unidad ("sonda_1_C")
      var k = limpio(c.n), j = libres.filter(function (x) { return limpio(a.enc[x]) === k; })[0];
      if (j === undefined) j = libres.filter(function (x) { return limpio(a.enc[x]) === k + limpio(c.u); })[0];
      if (j !== undefined) { r.canales[c.n] = j; libres.splice(libres.indexOf(j), 1); }
    });
    // sin nombres reconocidos y con el mismo número de columnas: van en orden, y la vista previa lo muestra
    var faltan = canales.filter(function (c) { return r.canales[c.n] === undefined; });
    if (faltan.length === canales.length && libres.length === canales.length) faltan.forEach(function (c, k) { r.canales[c.n] = libres[k]; r.porOrden = true; });
    var pa = 0, pb = 0, anio = false;
    a.filas.forEach(function (f) { var x = String(f[r.fecha] || '').match(RE_F); if (!x) return; if (x[1].length === 4) anio = true; pa = Math.max(pa, +x[1]); pb = Math.max(pb, +x[2]); });
    r.formato = anio ? 'amd' : pa > 12 ? 'dma' : pb > 12 ? 'mda' : 'dma';
    r.dudoso = !anio && pa <= 12 && pb <= 12;
    return r;
  };
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  CSV.fecha = function (s, h, formato) {
    var x = String(s || '').match(RE_F); if (!x) return '';
    var a, m, d; if (formato === 'amd') { a = +x[1]; m = +x[2]; d = +x[3]; } else if (formato === 'mda') { m = +x[1]; d = +x[2]; a = +x[3]; } else { d = +x[1]; m = +x[2]; a = +x[3]; }
    if (a < 100) a += 2000;
    var t = x[4] !== undefined ? [+x[4], +x[5], +(x[6] || 0)] : (String(h || '').match(RE_H) || []).slice(1).map(function (v) { return +(v || 0); });
    if (t.length < 3) return '';
    if (x[7]) t[0] = t[0] % 12 + (/p/i.test(x[7]) ? 12 : 0);
    var ok = new Date(Date.UTC(a, m - 1, d));
    if (ok.getUTCMonth() !== m - 1 || ok.getUTCDate() !== d || t[0] > 23 || t[1] > 59 || t[2] > 59) return '';
    return a + '-' + dos(m) + '-' + dos(d) + ' ' + dos(t[0]) + ':' + dos(t[1]) + ':' + dos(t[2]);
  };

  /** Convierte las filas en lecturas. Dice cuántas quitó y por qué. hoy: para no aceptar fechas del futuro. */
  CSV.leer = function (a, mapa, canales, hoy) {
    var r = { lecturas: [], marcas: [], menos127: 0, ochentaycinco: 0, sinNumero: 0, malaFecha: 0, repetidas: 0 }, por = {}, ya = {}, tras = {}, manana = new Date(Date.parse((hoy || J.hoy()) + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
    canales = canales.filter(function (c) { return mapa.canales[c.n] >= 0; }); canales.forEach(function (c) { por[c.n] = []; tras[c.n] = true; });
    a.filas.forEach(function (f) {
      var t = CSV.fecha(f[mapa.fecha], mapa.hora >= 0 ? f[mapa.hora] : '', mapa.formato), rei = f.some(function (x) { return /^REINICIO/i.test(x); });
      if (rei) canales.forEach(function (c) { tras[c.n] = true; });
      if (!t || t < '2020' || t.slice(0, 10) > manana) { r.malaFecha++; return; }
      if (rei) { r.marcas.push(t); return; }
      canales.forEach(function (c) {
        var v = CSV.numero(f[mapa.canales[c.n]]), primera = tras[c.n];
        if (v === null) { if (String(f[mapa.canales[c.n]] || '').trim()) r.sinNumero++; return; }
        if (v === -127 && c.u === '°C') { r.menos127++; return; }
        tras[c.n] = false;
        if (ya[t + c.n]) { r.repetidas++; return; } ya[t + c.n] = 1;
        por[c.n].push([t, c.n, v, primera]);
      });
    });
    // 85,00 exacto es lo que marca la DS18B20 recién prendida: se quita si acaba de reiniciar o si salta frente a las vecinas
    canales.forEach(function (c) {
      var l = por[c.n], buena = function (i, paso) { for (i += paso; l[i]; i += paso) if (l[i][2] !== 85) return l[i][2]; return null; };
      l.forEach(function (x, i) {
        var an = buena(i, -1), sg = buena(i, 1), lejos = (an === null || Math.abs(an - 85) > 10) && (sg === null || Math.abs(sg - 85) > 10);
        if (c.u === '°C' && x[2] === 85 && (x[3] || lejos)) { r.ochentaycinco++; return; }
        r.lecturas.push(x.slice(0, 3));
      });
    });
    r.lecturas.sort(function (x, y) { return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0; });
    r.marcas = r.marcas.filter(function (x, i, l) { return l.indexOf(x) === i; });
    return r;
  };
  /** Bloques para la cola. raras viaja en el primero. */
  CSV.bloques = function (r, tam) {
    var b = [], l = r.lecturas, m = r.marcas.slice(); tam = tam || 2000;
    for (var i = 0; i < l.length || i === 0; i += tam) b.push({ lecturas: l.slice(i, i + tam), marcas: m.splice(0, 400), raras: i ? 0 : r.menos127 + r.ochentaycinco });
    while (m.length) b.push({ lecturas: [], marcas: m.splice(0, 400), raras: 0 });
    return b;
  };
})();
