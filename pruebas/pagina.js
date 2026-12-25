/* Pruebas de las partes de la página que se pueden probar solas: archivo de la microSD, fotos, collage y programas. */
async function probarPagina(ok) {
  function igual(n, a, b) { ok(n + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' → ' + JSON.stringify(a)), JSON.stringify(a) === JSON.stringify(b)); }
  function falla(n, f, re) { try { f(); ok(n + ' (no falló)', false); } catch (e) { ok(n, re.test(e.message)); } }
  var C = [{ n: 'sonda_1', u: '°C' }, { n: 'sonda_2', u: '°C' }], H = '2026-12-31';
  function lee(t, cambia) { var a = J.csv.abrir(t), m = J.csv.emparejar(a, C); if (cambia) cambia(m); return J.csv.leer(a, m, C, H); }

  var r = lee('fecha_hora,sonda_1_C,sonda_2_C\r\n2026-12-26 08:00:00,31.25,28.50\r\n2026-12-26 08:15:12,REINICIO,\r\n2026-12-26 08:30:00,85.00,28.75\r\n2026-12-26 09:00:00,32.00,-127.00\r\n');
  igual('CSV: formato conocido', r.lecturas, [['2026-12-26 08:00:00', 'sonda_1', 31.25], ['2026-12-26 08:00:00', 'sonda_2', 28.5], ['2026-12-26 08:30:00', 'sonda_2', 28.75], ['2026-12-26 09:00:00', 'sonda_1', 32]]);
  igual('CSV: REINICIO es marca', r.marcas, ['2026-12-26 08:15:12']);
  igual('CSV: quita −127 y 85 tras reinicio', [r.menos127, r.ochentaycinco], [1, 1]);
  igual('CSV: punto y coma, coma decimal, columnas en otro orden', lee('sonda_2;fecha;sonda_1\n28,5;26/12/2026 08:00;31,25\n').lecturas, [['2026-12-26 08:00:00', 'sonda_1', 31.25], ['2026-12-26 08:00:00', 'sonda_2', 28.5]]);
  igual('CSV: fecha y hora en columnas aparte', lee('fecha,hora,sonda_1,sonda_2\n2026/12/26,8:05,30,29\n').lecturas[0], ['2026-12-26 08:05:00', 'sonda_1', 30]);
  igual('CSV: mes primero cuando el segundo número pasa de 12', lee('f,a,b\n12/26/2026 1:05 PM,30,29\n').lecturas[0], ['2026-12-26 13:05:00', 'sonda_1', 30]);
  igual('CSV: fecha dudosa se avisa', J.csv.emparejar(J.csv.abrir('f,a,b\n05/06/2026 10:00,30,29'), C).dudoso, true);
  igual('CSV: 85 de verdad se queda', lee('f,a,b\n2026-12-26 08:00,83,1\n2026-12-26 08:30,85,1\n2026-12-26 09:00,86,1').ochentaycinco, 0);
  igual('CSV: 85 aislado se quita', lee('f,a,b\n2026-12-26 08:00,40,1\n2026-12-26 08:30,85,1\n2026-12-26 09:00,41,1').ochentaycinco, 1);
  igual('CSV: reloj sin pila y fecha del futuro', lee('f,a,b\n2000-01-01 00:00:00,40,1\n2027-05-01 00:00:00,40,1\n2026-12-01 00:00:00,40,1').malaFecha, 2);
  igual('CSV: línea cortada y ceros de un apagón', lee('f,a,b\n2026-12-26 08:00:00,40,1\n\u0000\u0000\u0000\n2026-12-26 08:3').lecturas.length, 2);
  igual('CSV: repetidas dentro del archivo', lee('f,a,b\n2026-12-26 08:00,40,1\n2026-12-26 08:00,40,1').repetidas, 2);
  falla('CSV: archivo vacío', function () { J.csv.abrir(' \n'); }, /vacío/);
  falla('CSV: archivo que no es', function () { J.csv.abrir('PK\u0003\u0004 basura'); }, /no parece/);
  falla('CSV: sin fechas', function () { J.csv.abrir('a,b\n1,2'); }, /fechas/);
  var b = J.csv.bloques({ lecturas: Array(5001).fill(0), marcas: Array(900).fill(0), menos127: 2, ochentaycinco: 1 });
  igual('CSV: bloques', b.map(function (x) { return [x.lecturas.length, x.marcas.length, x.raras]; }), [[2000, 400, 3], [2000, 400, 0], [1001, 100, 0]]);

  // foto con ubicación y fecha adentro
  function conGps() {
    var tiff = new DataView(new ArrayBuffer(200)), p = 0, s = function (t, o) { for (var i = 0; i < t.length; i++) tiff.setUint8(o + i, t.charCodeAt(i)); }, e = function (o, tag, tipo, n, v) { tiff.setUint16(o, tag, true); tiff.setUint16(o + 2, tipo, true); tiff.setUint32(o + 4, n, true); tiff.setUint32(o + 8, v, true); };
    s('II', 0); tiff.setUint16(2, 42, true); tiff.setUint32(4, 8, true);
    tiff.setUint16(8, 2, true); e(10, 0x8769, 4, 1, 40); e(22, 0x8825, 4, 1, 90); // IFD0: Exif y GPS
    tiff.setUint16(40, 1, true); e(42, 0x9003, 2, 20, 60); s('2026:12:12 10:35:20', 60);
    tiff.setUint16(90, 1, true); e(92, 0x0001, 2, 2, 0x4E); s('GPSLATITUDEFALSA', 120);
    var c = document.createElement('canvas'); c.width = 3000; c.height = 2000; var g = c.getContext('2d'); g.fillStyle = '#7a4'; g.fillRect(0, 0, 3000, 2000);
    return new Promise(function (res) { c.toBlob(async function (bl) {
      var o = new Uint8Array(await bl.arrayBuffer()), cab = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE1, 0, 208, 0x45, 0x78, 0x69, 0x66, 0, 0]);
      res(new File([cab, tiff.buffer, o.slice(2)], 'gps.jpg', { type: 'image/jpeg', lastModified: 0 }));
    }, 'image/jpeg', .8); });
  }
  var gps = await conGps(), bruto = new TextDecoder('latin1'), pre = await J.prepararFoto(gps), tx = bruto.decode(await pre.grande.arrayBuffer()) + bruto.decode(await pre.mini.arrayBuffer());
  ok('Foto: la de prueba sí traía ubicación', bruto.decode(await gps.arrayBuffer()).indexOf('GPSLATITUDEFALSA') > 0);
  igual('Foto: lee la fecha', pre.fecha, '2026-12-12 10:35');
  ok('Foto: sale sin ubicación ni Exif', tx.indexOf('GPSLATITUDEFALSA') < 0 && tx.indexOf('Exif') < 0);
  var g = await createImageBitmap(pre.grande), mi = await createImageBitmap(pre.mini);
  igual('Foto: 1.600 y 400 px', [g.width, g.height, mi.width, mi.height], [1600, 1067, 400, 267]);
  try { await J.prepararFoto(new File(['no soy una foto'], 'x.heic')); ok('Foto dañada avisa', false); } catch (e) { ok('Foto dañada avisa', /No se pudo abrir/.test(e.message)); }

  // video con ubicación (como la escriben iPhone y Android) y fecha adentro
  var caja = function (t, c) { var b = new Uint8Array(8 + c.length); new DataView(b.buffer).setUint32(0, b.length); for (var i = 0; i < 4; i++) b[4 + i] = t.charCodeAt(i); b.set(c, 8); return b; }, tex = function (s) { return Uint8Array.from(s, function (c) { return c.charCodeAt(0); }); }, une = function (l) { var n = 0, r; l.forEach(function (x) { n += x.length; }); r = new Uint8Array(n); n = 0; l.forEach(function (x) { r.set(x, n); n += x.length; }); return r; };
  var mv = new Uint8Array(20); new DataView(mv.buffer).setUint32(4, 2082844800 + Date.UTC(2026, 11, 12, 15, 35) / 1000);
  var orig = une([caja('ftyp', tex('qt  0000')), caja('mdat', tex('IMAGEN+01.2345-065.4321')), caja('moov', une([caja('mvhd', mv), caja('udta', caja('\u00a9xyz', tex('\0\0\0\0+01.2345-065.4321/'))), caja('meta', tex('ISO6709 +01.2345-065.4321+0120.500/')), caja('loci', tex('LOCIBINARIO'))])), caja('uuid', tex('XMPGPSLATITUDEFALSA')), tex('cola')]);
  var pv = await J.prepararVideo(new File([orig], 'v.mov', { lastModified: 0 })), lim = bruto.decode(await pv.video.arrayBuffer());
  igual('Video: tipo y fecha de grabación', [pv.tipo, pv.fecha], ['video/quicktime', '2026-12-12 10:35']);
  ok('Video: sale sin ubicación', !/XMPGPS|LOCIBINARIO|xyz|loci|uuid/.test(lim) && (lim.match(/01\.2345/g) || []).length === 1);
  ok('Video: lo demás no se mueve', lim.length === orig.length - 4 && lim.slice(0, 47) === bruto.decode(orig.slice(0, 47)) && lim.indexOf('mvhd') === bruto.decode(orig).indexOf('mvhd'));
  ok('Video que no abre: miniatura lisa', pv.mini.size > 500 && pv.mini.type === 'image/jpeg');
  for (var malo of [new File(['no soy un video'], 'x.mp4'), { size: 3e8, name: 'g.mp4', slice: function () { return new Blob(); } }]) try { await J.prepararVideo(malo); ok('Video malo avisa', false); } catch (e) { ok('Video malo avisa', /No se pudo leer|máximo es 200/.test(e.message)); }
  igual('Cuenta fotos y videos', [J.cuantos(['f-1', 'v-1', 'drv-2']), J.cuantos(['v-1', 'v-2']), J.cuantos(['f-1'])], ['2 fotos y 1 video', '2 videos', '1 foto']);

  // collage
  function vecinas(l, c) { return l.filter(function (x, i) { return (i % c && l[i - 1] === x) || (i >= c && l[i - c] === x); }).length; }
  [2, 3, 4, 5, 9, 24, 400].forEach(function (n) { var ids = []; for (var i = 0; i < n; i++) ids.push('f' + i); var l = J.repartir(ids, 4, 6); ok('Collage con ' + n + ': sin vecinas iguales', l.length === 24 && !vecinas(l, 4)); });
  igual('Collage con una', J.repartir(['a'], 3, 3).join(''), 'aaaaaaaaa');
  igual('Collage: mismo orden siempre', J.repartir(['a', 'b', 'c', 'd', 'e'], 4, 6), J.repartir(['a', 'b', 'c', 'd', 'e'], 4, 6));
  var muchas = []; for (var i = 0; i < 400; i++) muchas.push('f' + i); ok('Collage: reparte las recientes', J.repartir(muchas, 4, 6).every(function (x) { return +x.slice(1) < 24; }));

  // programas
  ['memoria', 'wifi'].forEach(function (eq) {
    var t = J.ino.generar({ equipo: eq, nombre: 'Pila */ "x"', canales: [{ n: 'sonda_1', u: '°C', p: 'centro' }, { n: 'humedad', u: '%', p: 'suelo' }], minutos: 15, pin: 5 });
    ok('Programa ' + eq + ': canales, pin e intervalo', /INTERVALO_MIN = 15;/.test(t) && /PIN_SONDAS = 5;/.test(t) && t.indexOf('"sonda_1", "humedad"') > 0 && /SONDA\[N\] = \{ 0, -1 \}/.test(t));
    ok('Programa ' + eq + ': sin claves adentro', !pareceSecreto(t) && !J.pareceSecreto(t));
    ok('Programa ' + eq + ': llaves y paréntesis cuadran', ['{}', '()'].every(function (p) { var s = t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(\\.|[^"\\])*"|'(\\.|[^'\\])'/g, '').replace(/\/\/.*/g, ''); return s.split(p[0]).length === s.split(p[1]).length; }));
  });
  ok('secretos.h se reconoce como secreto', pareceSecreto(J.ino.secretos('https://script.google.com/macros/s/' + Array(40).join('A') + '/exec', 'x', 'y')));
  igual('Porcentajes: por dibujo si falta un área', J.porcentajes([{ 'Polígono': '0,0 10,0 10,10 0,10', Plantas: '3' }, { 'Polígono': '0,0 30,0 30,10 0,10', Plantas: '1', 'Área m²': '9' }]), [{ terreno: 25, plantas: 75 }, { terreno: 75, plantas: 25 }]);
}
