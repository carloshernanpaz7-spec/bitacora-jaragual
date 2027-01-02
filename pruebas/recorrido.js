/* Recorre la app de verdad (app.html) contra la hoja simulada.
   En la consola:  await import('./recorrido.js'); await revisarPantallas(); await flujos(); */
window.espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
window.RUTAS = ['inicio', 'bitacora', 'bitacora/nuevo', 'sistemas', 'sistemas/nuevo', 'sistemas/editar/compost', 'sistema/invernadero', 'compost', 'lombrices', 'clima', 'cultivos', 'sectores', 'sectores/editar/cafe', 'invernadero', 'ideas', 'ideas/novedades', 'ideas/claude', 'ideas/sinergia', 'datos', 'sensor', 'sensor/compost', 'programa/nada', 'fotos', 'fotos/Paisaje', 'cosecha', 'metas', 'insectos', 'insectos/nada'];
/** Desborde a lo ancho, letra menor de 16 px, botones de menos de 44 px y textos raros. */
window.revisarPantallas = async function (rutas) {
  var mal = [];
  for (var r of rutas || RUTAS) {
    location.hash = '#/' + r; await espera(120);
    if (document.documentElement.scrollWidth > innerWidth) mal.push(r + ': se sale ' + (document.documentElement.scrollWidth - innerWidth) + ' px');
    if (/undefined|NaN|\[object|null/.test(document.getElementById('app').innerText)) mal.push(r + ': texto raro');
    if (/tuvo un problema/.test(document.body.innerText)) mal.push(r + ': no se pintó');
    var vistos = {};
    document.querySelectorAll('#app *').forEach(function (e) {
      var b = e.getBoundingClientRect(); if (!b.width || !b.height || getComputedStyle(e).visibility === 'hidden') return;
      var propio = [].some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); }), t = parseFloat(getComputedStyle(e).fontSize), q = e.tagName + '.' + (e.getAttribute('class') || '') + ' «' + e.textContent.trim().slice(0, 25) + '»';
      if (propio && !e.closest('svg') && t < 16 && !e.closest('.codigo') && !vistos['l' + q]) { vistos['l' + q] = 1; mal.push(r + ': letra ' + t + ' en ' + q); }
      if (/^(BUTTON|SELECT|INPUT|SUMMARY)$/.test(e.tagName) && e.type !== 'checkbox' && !e.closest('.grande') && Math.min(b.height, b.width) < 43.5 && !e.classList.contains('calfila') && !vistos['b' + q]) { vistos['b' + q] = 1; mal.push(r + ': botón de ' + Math.round(b.width) + '×' + Math.round(b.height) + ' ' + q); }
      if (propio && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !/auto|scroll/.test(getComputedStyle(e).overflowX) && getComputedStyle(e).display !== 'inline' && !e.closest('svg')) mal.push(r + ': texto cortado en ' + q);
    });
  }
  return mal;
};
window.boton = function (t, d) { var b = [].filter.call((d || document).querySelectorAll('button,a'), function (x) { return x.textContent.trim() === t && x.offsetParent !== null; })[0]; if (!b) throw new Error('No está el botón «' + t + '»'); return b; };
window.poner = function (rot, v, d) { var l = [].filter.call((d || document).querySelectorAll('label'), function (x) { return x.textContent.indexOf(rot) === 0 && x.offsetParent !== null; }).pop(); if (!l) throw new Error('No está el campo «' + rot + '»'); var i = document.getElementById(l.htmlFor); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); return i; };
window.hoja = function () { return document.querySelector('dialog[open]'); };
/** Un MP4 que sí se puede ver, con relleno para que pese. */
window.videoFalso = async function (relleno) {
  var c = document.createElement('canvas'); c.width = 320; c.height = 240; var g = c.getContext('2d'), n = 0, r = new MediaRecorder(c.captureStream(20), { mimeType: 'video/mp4' }), l = [];
  r.ondataavailable = function (e) { l.push(e.data); }; r.start(); var t = setInterval(function () { g.fillStyle = 'hsl(' + (n += 20) + ',70%,50%)'; g.fillRect(0, 0, 320, 240); }, 50);
  await espera(1200); clearInterval(t); await new Promise(function (s) { r.onstop = s; r.stop(); });
  var z = new Uint8Array(relleno); new DataView(z.buffer).setUint32(0, relleno); z.set([102, 114, 101, 101], 4);
  return new File(l.concat(z), 'finca.mp4', { type: 'video/mp4', lastModified: Date.now() });
};
window.fotoFalsa = async function (color, w, h, calidad, ruido) {
  var c = document.createElement('canvas'); c.width = w || 1200; c.height = h || 900; var g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.fillRect(c.width * .4, c.height * .4, c.width * .2, c.height * .2);
  if (ruido) { var d = g.getImageData(0, 0, c.width, c.height); for (var i = 0; i < d.data.length; i++) if (i % 4 !== 3) d.data[i] = Math.random() * 255; g.putImageData(d, 0, 0); }
  return new File([await new Promise(function (r) { c.toBlob(r, 'image/jpeg', calidad || .8); })], 'x.jpg', { type: 'image/jpeg', lastModified: Date.now() });
};
window.flujos = async function () {
  var r = [], ok = function (n, b) { r.push((b ? '✔ ' : '✘ ') + n); }, fila = function (t, f) { return tabla_(t).filas.filter(f); }, listo = async function () { await espera(150); for (var i = 0; i < 60 && J.cola.length; i++) { J.enviar(); await espera(150); } await espera(150); };
  window.alert = window.confirm = function () { return true; };
  async function paso(n, f) { try { await f(); } catch (e) { r.push('✘ ' + n + ': ' + e.message); if (hoja()) hoja().close(); } }
  await paso('compost', async function () {
    location.hash = '#/compost'; await espera(150); var i = document.querySelector('.grande input'); i.value = '57,5'; i.dispatchEvent(new Event('input')); ok('Compost: zona de 57,5', /Está sanitizando/.test(document.body.innerText));
    boton('Guardar la medida').click(); await listo(); var m = fila('Mediciones', function (x) { return x.Valor === '57.5'; }); ok('Compost: medida en la hoja', m.length === 1 && m[0].Punto === 'centro' && m[0].Origen === 'mano'); ok('Compost: gráfica', !!document.querySelector('.graf svg'));
  });
  await paso('sistema nuevo', async function () {
    location.hash = '#/sistemas/nuevo'; await espera(150); poner('Nombre', 'Riego de prueba'); boton('Agua').click(); await espera(50); boton('Crear sistema').click(); await listo();
    var s = fila('Sistemas', function (x) { return x.Nombre === 'Riego de prueba'; })[0]; ok('Sistema nuevo con sus medidas', s && s.Tipo === 'Agua' && /Nivel \| cm/.test(s.Medidas)); await espera(100);
    boton('Medir').click(); await espera(100); boton('Lluvia', hoja()).click(); poner('Lluvia', '12', hoja()); boton('Guardar', hoja()).click(); await listo(); ok('Medir desde la lista', fila('Mediciones', function (x) { return x.Sistema === s.ID && x.Medida === 'Lluvia' && x.Valor === '12'; }).length === 1);
    location.hash = '#/sistemas/editar/' + s.ID; await espera(150); boton('Pausar').click(); await listo(); ok('Pausar', fila('Sistemas', function (x) { return x.ID === s.ID; })[0].Estado === 'Pausado');
  });
  await paso('tareas', async function () {
    location.hash = '#/ideas'; await espera(150); boton('Agregar una tarea').click(); await espera(80); poner('Qué hay que hacer', '<img src=x onerror=window.MALO=1> Tarea', hoja()); boton('Guardar', hoja()).click(); await listo();
    ok('Texto con HTML se ve como texto', !window.MALO && /<img src=x/.test(document.body.innerText)); var t = [].filter.call(document.querySelectorAll('.tarea'), function (x) { return /onerror/.test(x.textContent); })[0]; t.click(); await listo(); ok('Tarea hecha', fila('Tareas', function (x) { return /onerror/.test(x['Título']); })[0].Estado === 'Hecha');
  });
  await paso('cultivos', async function () {
    location.hash = '#/cultivos'; await espera(150); boton('Anotar una cosecha').click(); await espera(80); boton('Limón', hoja()).click(); poner('Cuánto', '4', hoja()); poner('Unidad', 'kg', hoja()); boton('Guardar', hoja()).click(); await listo();
    ok('Cosecha anotada', fila('Cosechas', function (x) { return x.Cultivo === 'Limón' && x.Cantidad === '4'; }).length === 1);
  });
  await paso('sector', async function () {
    location.hash = '#/sectores/editar/cafe'; await espera(150); poner('Plantas', '500'); var g = document.querySelector('.plano.editar'), k = [].filter.call(g.querySelectorAll('circle'), function (x) { return x.getAttribute('r') === '20'; })[0], b = k.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, antes = tabla_('Sectores').buscar('cafe')['Polígono'];
    k.setPointerCapture = function () {}; [['pointerdown', 0], ['pointermove', 25], ['pointerup', 25]].forEach(function (e) { k.dispatchEvent(new PointerEvent(e[0], { bubbles: true, pointerId: 1, clientX: x + e[1], clientY: y + e[1] })); }); await espera(50);
    boton('Guardar').click(); await listo(); var s = tabla_('Sectores').buscar('cafe'); ok('Sector: plantas, punto movido y ya no es muestra', s.Plantas === '500' && s['Polígono'] !== antes && s.Muestra === 'no');
  });
  await paso('invernadero', async function () {
    location.hash = '#/invernadero'; await espera(150); document.querySelector('.plano circle.p').dispatchEvent(new MouseEvent('click', { bubbles: true })); await espera(80); boton('Ya está sembrada', hoja()).click(); await listo(); ok('Planta sembrada', fila('Plantas', function (x) { return x.Fecha; }).length === 1);
    document.querySelector('.plano circle.p').dispatchEvent(new MouseEvent('click', { bubbles: true })); await espera(80); boton('Quitar la planta', hoja()).click(); await listo(); ok('Planta quitada', /64 plantas/.test(document.body.innerText));
  });
  await paso('metas', async function () {
    location.hash = '#/metas'; await espera(150); var id = J.t('Metas')[0].ID, a = +J.t('Metas')[0].Actual || 0; document.querySelector('.red.lleno').click(); await espera(60); document.querySelector('.red.lleno').click(); await listo(); ok('Meta: dos avances', +tabla_('Metas').buscar(id).Actual === a + 2);
  });
  await paso('sensor', async function () {
    location.hash = '#/sensor/compost'; await espera(150); boton('Con memoria').click(); await espera(80); poner('Nombre', 'Pila'); boton('Listo').click(); await espera(150); poner('PIN de Carlos', '111111', hoja()); boton('Seguir', hoja()).click(); await espera(250); ok('PIN de Carlos equivocado avisa', /incorrecto/.test(hoja().innerText));
    poner('PIN de Carlos', '654321', hoja()); boton('Seguir', hoja()).click(); await espera(500); var s = fila('Sensores', function (x) { return x.Nombre === 'Pila'; })[0]; ok('Sensor de memoria creado', !!s && s.Equipo === 'memoria' && /PIN_SONDAS/.test(document.body.innerText));
    var t = 'fecha_hora,sonda_1_C,sonda_2_C\n', d = new Date(Date.now() - 3 * 864e5), n = 0; for (var i = 0; i < 140; i++) { var z = new Date(+d + i * 18e5), f = J.ms ? z.getFullYear() + '-' + J.dos(z.getMonth() + 1) + '-' + J.dos(z.getDate()) + ' ' + J.dos(z.getHours()) + ':' + J.dos(z.getMinutes()) + ':00' : ''; t += i === 50 ? f + ',REINICIO,\n' : f + ',' + (45 + 12 * Math.sin(i / 15)).toFixed(2) + ',' + (i === 9 ? '-127.00' : (35 + 5 * Math.sin(i / 20)).toFixed(2)) + '\n'; }
    location.hash = '#/datos/' + s.ID; await espera(200); J.previaCsv(J.uno('Sensores', s.ID), 'DATOS.CSV', J.csv.abrir(t)); await espera(100); ok('Vista previa dice cuántas quitó', /277 lecturas/.test(hoja().innerText) && /Quité 1/.test(hoja().innerText)); boton('Guardar', hoja()).click(); await listo(); await J.leerDatos(); await espera(700);
    ok('Archivo subido y graficado', !!document.querySelector('.graf svg') && /Datos hasta/.test(document.body.innerText)); var total = archivoLecturas_(String(new Date().getFullYear()), false).getSheetByName('Lecturas').getLastRow();
    J.previaCsv(J.uno('Sensores', s.ID), 'DATOS.CSV', J.csv.abrir(t)); await espera(100); boton('Guardar', hoja()).click(); await listo(); ok('El mismo archivo no se duplica', archivoLecturas_(String(new Date().getFullYear()), false).getSheetByName('Lecturas').getLastRow() === total);
    for (var v of ['Mes', 'Año']) { boton(v).click(); await espera(400); ok('Datos: ' + v, !!document.querySelector('.graf svg')); }
    location.hash = '#/programa/' + s.ID; await espera(300); boton('Cambiar').click(); await espera(80); var q = hoja().querySelector('textarea'); q.value = 'const char* ssid = "MiCasa1234";\nvoid setup(){}\nvoid loop(){}'; boton('Guardar', hoja()).click(); ok('Avisa si el código trae una clave', /lleva una clave/.test(hoja().innerText));
    q.value = '// mio\nvoid setup(){}\nvoid loop(){}'; boton('Guardar', hoja()).click(); await listo(); boton('Versiones').click(); await espera(300); ok('Versiones con quién y cuándo', /\d:\d\d.*(Carlos|Papá|Joan)/.test(hoja().innerText)); hoja().close();
  });
  await paso('fotos', async function () {
    for (var c of ['#c33', '#3a3', '#36c', '#cc3']) await J.guardarFoto(await fotoFalsa(c), { carpeta: 'Cosecha' }); var grande = await fotoFalsa('#888', 5000, 3600, 1, true); ok('Foto de prueba de ' + (grande.size / 1e6).toFixed(0) + ' MB', grande.size > 12e6); await J.guardarFoto(grande, { carpeta: 'Paisaje' }); await listo();
    ok('Fotos en Drive y en la hoja', fila('Fotos', function (x) { return x.Carpeta === 'Cosecha'; }).length === 4 && fila('Fotos', function (x) { return x.Carpeta === 'Paisaje'; }).length === 1);
    location.hash = '#/cosecha'; await espera(700); var p = document.querySelectorAll('.pedazo'); ok('Collage sin texto', p.length >= 9 && !document.querySelector('.plancha').innerText.trim() && [].every.call(p, function (x) { return x.firstChild.src; })); p[4].click(); await espera(150); ok('Toca y abre', !!document.querySelector('.entera')); document.querySelector('.entera').click(); ok('Toca y vuelve', !document.querySelector('.entera'));
  });
  await paso('insectos', async function () {
    ok('Diseño en 3D: enlace', (location.hash = '#/invernadero', await espera(150), /^https:\/\/invernadero-el-jaragual\.vercel\.app/.test(boton('Ver el diseño en 3D').href)));
    var a = await J.guardarFoto(await fotoFalsa('#553'), { carpeta: 'Bichos' }), b = await J.guardarFoto(await fotoFalsa('#845'), { carpeta: 'Bichos' }); await listo(); location.hash = '#/insectos'; await espera(250); ok('Insectos: fotos sin ficha', /Fotos sin ficha \(2\)/i.test(document.body.innerText));
    document.querySelector('.rejilla button').click(); await espera(100); boton('Crear ficha nueva', hoja()).click(); await espera(100); boton('Guardar', hoja()).click(); ok('Insectos: pide el nombre', /Falta el nombre/.test(hoja().innerText));
    poner('Nombre común', 'Bicho <img src=x onerror=window.MALO3=1>', hoja()); poner('Nombre científico', 'Especie inventada', hoja()); boton('Milpiés', hoja()).click(); boton('Probable', hoja()).click(); poner('De dónde sale', 'https://example.org/a\njavascript:alert(1)', hoja()); boton('Guardar', hoja()).click(); await listo();
    var f = fila('Insectos', function (x) { return x['Nombre científico'] === 'Especie inventada'; })[0]; ok('Insectos: ficha en la hoja con su foto', !!f && f.Grupo === 'Milpiés' && f['Identificación'] === 'Probable' && [a, b].indexOf(f.Fotos) >= 0);
    ok('Insectos: abre la ficha, texto como texto', location.hash === '#/insectos/' + f.ID && !window.MALO3 && /<img src=x/.test(document.body.innerText) && document.querySelectorAll('#pantalla main a[target]').length === 1);
    boton('Escribir').click(); await espera(100); ok('Insectos: escribir va a su campo', document.activeElement.tagName === 'TEXTAREA'); poner('Cómo se comporta', 'Texto de prueba', hoja()); boton('Guardar', hoja()).click(); await listo(); ok('Insectos: cambiar no borra lo demás', tabla_('Insectos').buscar(f.ID).Comportamiento === 'Texto de prueba' && !!tabla_('Insectos').buscar(f.ID).Fotos);
    location.hash = '#/insectos'; await espera(200); document.querySelector('.rejilla button').click(); await espera(100); hoja().querySelector('.ops button').click(); await listo(); ok('Insectos: segunda foto a la misma ficha', tabla_('Insectos').buscar(f.ID).Fotos.split(', ').length === 2 && !/Fotos sin ficha/i.test(document.body.innerText));
    RUTAS.push('insectos/' + f.ID);
  });
  await paso('novedades', async function () {
    SIM.llamar({ accion: 'novedades_subir', pin: '123456', novedades: [{ titulo: 'Nueva', enlace: 'https://www.cenicafe.org/x', resumen: 'r', en_la_finca: 'f', origen: 'Cenicafé', fecha: '2026-12-20', tipo: 'Estudio revisado' }], clima: [] });
    await J.leerDatos(); location.hash = '#/ideas/novedades'; await espera(200); ok('Por aprobar no se ve', !/Nueva/.test(document.body.innerText)); boton('Por aprobar (Carlos)').click(); await espera(300); poner('Tarea para la próxima', 'Probar lo nuevo', hoja()); boton('Aprobar', hoja()).click(); await espera(500); hoja().close(); await J.leerDatos(); J.repintar(); ok('Aprobada se ve y quedó tarea', /Nueva/.test(document.body.innerText) && fila('Tareas', function (x) { return x['Título'] === 'Probar lo nuevo'; }).length === 1);
  });
  await paso('relato', async function () {
    location.hash = '#/bitacora/nuevo'; await espera(200); var a = document.querySelector('#tabNuevo textarea'); a.value = 'Relato de prueba desde la página nueva'; a.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('enviar').click(); await espera(600); await listo();
    var b = SIM.hoja('Bandeja'), v = b.getRange(2, 1, b.getLastRow() - 1, 9).getValues(); ok('Relato en la Bandeja', v.filter(function (x) { return /página nueva/.test(x[5]); }).length === 1); location.hash = '#/bitacora'; await espera(400); ok('Relato en Registros', /Relato de prueba/.test(document.body.innerText));
  });
  await paso('claude', async function () { await flujoClaude(ok); });
  await paso('videos', async function () {
    var a = await videoFalso(5e6); ok('Video de prueba de ' + (a.size / 1e6).toFixed(0) + ' MB', a.size > 5e6);
    var id = await J.guardarArchivo(a, { carpeta: 'Paisaje' }); location.hash = '#/fotos/Paisaje'; await espera(200); ok('Video a la vista mientras sube', !!document.querySelector('.esvideo') && /1 video/.test(document.body.innerText));
    var antes = LLAMADAS.length; J.enviar(); for (var i = 0; i < 100 && LLAMADAS.slice(antes).indexOf('video_subir') < 0; i++) await espera(10); await J.guardar([{ tabla: 'Tareas', fila: { ID: 'tar-video', 'Título': 'Entró mientras subía', Estado: 'Pendiente' } }]); await listo(); for (i = 0; i < 60 && J.cola.length; i++) await espera(200);
    var f = fila('Fotos', function (x) { return x.ID === id; })[0]; ok('Video entero en Drive y en la hoja', !!f && SIM.S.archivos[f['ID en Drive']].bytes.length === a.size && !J.cola.length);
    var k = LLAMADAS.lastIndexOf('guardar'); ok('Lo demás no espera al video', LLAMADAS.indexOf('video_subir') < k && k < LLAMADAS.lastIndexOf('video_subir'));
    await J.leerDatos(); J.repintar(); await espera(200); document.querySelector('.esvideo').click(); await espera(900); var v = hoja().querySelector('video'); ok('Se ve de una vez en el que lo subió', !!v && v.videoWidth > 0 && !v.error); hoja().close();
    await J.local.quitar('fotos', 'video:' + id); document.querySelector('.esvideo').click(); await espera(400); boton('Ver video', hoja()).click(); for (i = 0; i < 40 && !hoja().querySelector('video'); i++) await espera(150); await espera(700);
    v = hoja().querySelector('video'); ok('Se trae por partes y se ve en otro', !!v && v.videoWidth > 0 && !v.error); hoja().close(); location.hash = '#/cosecha'; await espera(300); ok('Cosecha lleva a los videos', !!boton('Fotos y videos'));
    location.hash = '#/fotos/Paisaje'; await espera(150); boton('Subir fotos o videos').click(); await espera(80); ok('Deja escoger video', !!boton('Grabar video', hoja()) && !!boton('Tomar foto', hoja())); hoja().close();
  });
  return r;
};
/** Claude de punta a punta. El computador lo hace esta prueba, con respuestas inventadas. */
window.flujoClaude = async function (ok) {
  var pc = function (a, d) { return SIM.llamar(Object.assign({ accion: a, pin: '123456' }, d)); }, texto = function () { return document.body.innerText; }, con = function () { return tabla_('Consultas').filas; };
  async function pin() { await espera(120); if (hoja() && /Solo Carlos/.test(hoja().innerText)) { poner('PIN de Carlos', '654321', hoja()); boton('Seguir', hoja()).click(); } await espera(400); }
  for (var x of [['sistemas', 'Sistemas'], ['compost', 'Compost'], ['bitacora', 'Bitácora'], ['cultivos', 'Cultivos'], ['datos', 'Datos'], ['ideas', 'Ideas']]) { location.hash = '#/' + x[0]; await espera(200); var b; try { b = boton('Preguntar a Claude'); } catch (e) { b = null; } ok('Botón en ' + x[1], !!b); }
  location.hash = '#/compost'; await espera(150); boton('Preguntar a Claude').click(); await espera(100); boton('Busca qué dicen los estudios', hoja()).click(); ok('Opción rápida', hoja().querySelector('textarea').value === 'Busca qué dicen los estudios' && /Sobre: Compost/.test(hoja().innerText));
  boton('Preguntar', hoja()).click(); await pin(); ok('Pregunta en la hoja, con su sistema', con().length === 1 && con()[0].Sistema === 'compost' && con()[0].Estado === 'en espera');
  location.hash = '#/ideas/claude'; await espera(200); try { boton('Mis preguntas (1)').click(); } catch (e) { /* ya las trajo */ } await pin(); for (var i = 0; i < 30 && !/esté prendido/.test(texto()); i++) await espera(100); ok('Computador apagado: lo dice', /Esperando a que el computador de Carlos esté prendido/.test(texto()));
  var ver = async function () { location.hash = '#/ideas'; await espera(120); location.hash = '#/ideas/claude'; await espera(400); };
  pc('ia_pendientes'); await ver(); ok('En espera', /\nEn espera\n/.test(texto())); var id = pc('ia_pendientes', { tomar: true }).consulta.ID; await ver(); ok('Trabajando', /\nTrabajando\n/.test(texto()));
  pc('ia_resultado', { id: id, estado: 'listo', respuesta: 'Lo que muestran los datos: marcó 31 °C.\n\nIdea de Claude: <img src=x onerror=window.MALO2=1>\n\nPara la próxima subida: Medir la pila', enlaces: ['https://www.cenicafe.org/a'], basado: '#2.1 (2026-12-12)' });
  await J.leerDatos(); await ver(); ok('Lista, por aprobar', /Listo, por aprobar/.test(texto())); boton('Leer y decidir').click(); await espera(400); ok('Respuesta como texto, con su enlace', !window.MALO2 && /<img src=x/.test(hoja().innerText) && /cenicafe/.test(boton('Fuente 1', hoja()).href)); boton('Aprobar', hoja()).click(); await espera(400); hoja().close(); await J.leerDatos(); await espera(200);
  ok('Aprobada: sale en Respuestas', /Respuestas/.test(texto())); [].filter.call(document.querySelectorAll('button'), function (z) { return z.textContent === 'Volver tarea'; }).pop().click(); await espera(100); ok('Se vuelve tarea', hoja().querySelector('input').value === 'Medir la pila'); boton('Guardar', hoja()).click(); await espera(500);
  ok('Tarea con su sistema', tabla_('Tareas').filas.some(function (t) { return t['Título'] === 'Medir la pila' && t.Sistema === 'compost'; }));
  pc('ia_revision_subir', { hallazgos: [{ tipo: 'sugerencia', sistema: 'compost', que_vio: 'Vio algo raro', basado: '#1.1 (2026-11-28)', que_hacer: 'Revisar', seguridad: 'media' }], conclusiones: [{ sistema: 'compost', texto: 'Cómo va: tibia\nFalta: otra medida', basado: '#2.1 (2026-12-12)' }] });
  await J.leerDatos(); await espera(200); ok('Hallazgo sin aprobar no se ve', !/Vio algo raro/.test(texto())); for (i = 0; i < 40 && !/Por aprobar \(1\)/.test(texto()); i++) { await J.leerDatos(); await espera(150); } boton('Por aprobar (1)').click(); await espera(400); poner('Si lo descartas', 'Ya se sabe', hoja()); boton('Descartar', hoja()).click(); await espera(300); hoja().close();
  ok('Descartado con motivo', tabla_('Hallazgos').filas[0].Motivo === 'Ya se sabe'); location.hash = '#/compost'; await espera(200); ok('Conclusión en la ficha', /Cómo va: tibia/.test(texto()) && /Según Claude/.test(texto()));
  Object.defineProperty(navigator, 'onLine', { get: function () { return !window.SIN_RED; }, configurable: true }); window.SIN_RED = true;
  boton('Preguntar a Claude').click(); await espera(100); hoja().querySelector('textarea').value = 'Pregunta sin señal'; boton('Preguntar', hoja()).click(); await espera(200); ok('Sin señal queda en el teléfono', con().length === 1 && J.lsGet('jg_preguntas', []).length === 1);
  location.hash = '#/ideas/claude'; await espera(200); ok('Sin señal se ve en Sin enviar', /Sin enviar/i.test(texto()) && /Pregunta sin señal/.test(texto())); window.SIN_RED = false; dispatchEvent(new Event('online')); await espera(2300); ok('Al volver la señal sale sola, una vez', con().length === 2 && !J.lsGet('jg_preguntas', []).length); delete navigator.onLine;
  J.ajustesClaude(); await pin(); poner('Preguntas por día', '5', hoja()); boton('Guardar', hoja()).click(); await espera(200); ok('Topes en Ajustes', SIM.S.props.IA_TOPE_PREG === '5'); hoja().close();
};
