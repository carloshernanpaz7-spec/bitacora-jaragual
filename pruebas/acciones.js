/* Pruebas de cada acción de Code.gs contra el simulador. */
function probarAcciones(log) {
  var ok = 0, mal = 0, PIN = '123456', ADM = '654321';
  function igual(n, r, e) { var a = JSON.stringify(r), b = JSON.stringify(e); if (a === b) { ok++; log('✔ ' + n); } else { mal++; log('✘ ' + n + '\n    esperado: ' + b + '\n    obtuvo:   ' + a); } }
  function p(accion, d) { return SIM.llamar(Object.assign({ accion: accion, pin: PIN }, d)); }
  function filas(tabla) { return tabla_(tabla).filas; }
  function g(tabla, fila) { return p('guardar', { filas: [{ tabla: tabla, fila: fila }] }); }
  var JPG = [255, 216, 255, 224, 0, 4, 1, 1, 255, 225, 0, 10, 69, 120, 105, 102, 0, 0, 71, 80, 255, 254, 0, 4, 9, 9, 255, 218, 0, 2, 7, 7, 7, 255, 217];
  var b64 = Utilities.base64Encode(JPG);

  /* instalación */
  SIM.reiniciar(SIM.BITACORA); 
  igual('configurar termina sin avisos', configurar(), 'Listo.');
  igual('carga la semilla: 65 plantas', filas('Plantas').length, 65);
  igual('sectores de muestra', filas('Sectores').every(function (s) { return s.Muestra === 'sí'; }), true);
  igual('el mes no se vuelve fecha', filas('Clima')[0].Mes, '2026-12');
  SIM.hoja('Metas').getRange(2, 2).setValue('Cambiada a mano');
  configurar();
  igual('correr configurar otra vez no duplica ni pisa', [filas('Plantas').length, filas('Metas').length, filas('Metas')[0].Nombre, SIM.S.disparadores], [65, 5, 'Cambiada a mano', ['cadaHora']]);
  igual('la bitácora no cambia', SIM.hoja('Bitácora 2026 en adelante').getRange(4, 1, 3, 8).getValues()[1][6], SIM.BITACORA[1][6]);
  igual('crea las carpetas de fotos', carpetas_().length, 7);
  igual('maracúa queda en el glosario', SIM.hoja('Glosario').getRange(2, 1, 60, 1).getValues().some(function (r) { return r[0] === 'maracúa'; }), true);

  /* permisos */
  igual('sin PIN no lee', SIM.llamar({ accion: 'datos' }).pin, false);
  igual('acción heredada de Object no existe', p('constructor').error, 'Acción desconocida: constructor');
  igual('acción vieja "leer" sigue', p('leer').ok, true);
  igual('borrar pide PIN de Carlos', p('archivar', { tabla: 'Metas', id: 'meta-1' }).admin, false);
  igual('PIN de Carlos equivocado', p('admin', { pinAdmin: PIN }).admin, false);
  igual('PIN de Carlos bueno', p('admin', { pinAdmin: ADM }).ok, true);
  SIM.S.props.PIN_ADMIN = PIN; igual('PIN_ADMIN igual al PIN no sirve', p('admin', { pinAdmin: PIN }).ok, false); SIM.S.props.PIN_ADMIN = ADM;

  /* datos y huella */
  var d = p('datos');
  igual('datos trae todo', [d.ok, d.Sistemas.length, d.Tareas.length, d.Novedades.length, d.Clima.length, d.carpetas.length], [true, 3, 5, 3, 4, 7]);
  igual('si nada cambió no lo repite', p('datos', { huella: d.huella }).igual, true);
  igual('datos no trae claves ni coordenadas', /SENSOR_|FINCA_|PIN/.test(JSON.stringify(d)), false);
  var rg = p('registros', { desde: 1, cuantos: 1 });
  igual('registros por páginas', [rg.total, rg.registros[0].visita], [3, '#2.1']);
  igual('registros por persona', p('registros', { registra: 'Joan' }).total, 1);

  /* guardar */
  var m = { ID: 'med-1', 'Fecha y hora': '2026-12-20 10:00', Sistema: 'compost', Medida: 'Temperatura', Valor: '48,5', Unidad: '°C', Registra: 'Johnny', Origen: 'mano' };
  g('Mediciones', m); g('Mediciones', m);
  igual('medida repetida entra una vez', filas('Mediciones').length, 1);
  igual('medida sin valor no entra', g('Mediciones', { ID: 'med-2', Medida: 'Temperatura' }).ok, false);
  igual('persona desconocida', g('Tareas', { ID: 'tt-1', 'Título': 'x', 'Creada por': 'Otro' }).ok, false);
  igual('una fila mala no deja entrar las demás', [p('guardar', { filas: [{ tabla: 'Tareas', fila: { ID: 'tt-2', 'Título': 'buena' } }, { tabla: 'Metas', fila: { ID: 'mm-1' } }] }).ok, !!tabla_('Tareas').buscar('tt-2')], [false, false]);
  g('Tareas', { ID: 't-s1', Estado: 'Hecha', 'Hecha por': 'Johnny' });
  igual('cambia solo lo que llega', [tabla_('Tareas').buscar('t-s1').Estado, tabla_('Tareas').buscar('t-s1')['Título']], ['Hecha', 'Medir el centro de la pila']);
  igual('no escribe en Sensores ni Operaciones', [g('Sensores', { ID: 'zz' }).ok, g('Operaciones', { ID: 'zz' }).ok], [false, false]);
  igual('archivar por guardar no se puede', g('Metas', { ID: 'meta-1', Estado: 'Archivado' }).ok, false);
  igual('insectos: guarda, exige nombre y sale en datos', [g('Insectos', { ID: 'ins-1', Nombre: 'Bicho', Fotos: 'f-1, f-2' }).ok, g('Insectos', { ID: 'ins-2', Grupo: 'Insecto' }).ok, p('datos').Insectos], [true, false, [{ ID: 'ins-1', Nombre: 'Bicho', Fotos: 'f-1, f-2' }]]);
  igual('dibujo inválido', g('Sectores', { ID: 'cafe', 'Polígono': '1,2 <script>' }).ok, false);
  g('Tareas', { ID: 'tt-f', 'Título': '=IMPORTXML("http://x")' });
  igual('un texto con = no es fórmula', tabla_('Tareas').buscar('tt-f')['Título'], '=IMPORTXML("http://x")');
  p('archivar', { tabla: 'Metas', id: 'meta-5', pinAdmin: ADM });
  igual('borrar marca Archivado y no quita la fila', [filas('Metas').length, p('datos').Metas.length], [5, 4]);
  p('avance', { id: 'op-000001', meta: 'meta-2', suma: 1 }); p('avance', { id: 'op-000001', meta: 'meta-2', suma: 1 }); p('avance', { id: 'op-000002', meta: 'meta-2', suma: 1 });
  igual('dos avances distintos suman, el repetido no', tabla_('Metas').buscar('meta-2').Actual, '3');
  var hs = SIM.hoja('Tareas'); hs.getRange(1, 2).setValue('Otra cosa');
  igual('columna renombrada: se agrega y no falla', p('datos').ok, true); hs.getRange(1, 2).setValue('Título');
  hs.getRange(hs.getLastRow() + 1, 2).setValue('Escrita a mano'); completarIds_();
  igual('fila escrita a mano recibe ID', filas('Tareas').some(function (t) { return t['Título'] === 'Escrita a mano' && /^m-/.test(t.ID); }), true);

  /* fotos */
  var f = { id: 'f-0001', carpeta: 'Cosecha', fecha: '2026-12-20 09:00', quien: 'Carlos', grande: b64, mini: b64 };
  p('foto_subir', f); p('foto_subir', f);
  igual('foto repetida entra una vez', [filas('Fotos').length, Object.keys(SIM.S.archivos).filter(function (k) { return /f-0001/.test(SIM.S.archivos[k].nombre); }).length], [1, 2]);
  var v = p('foto_ver', { ids: ['f-0001', 'no-hay'], tam: 'grande' });
  igual('la foto sale sin EXIF', atob(v.fotos['f-0001']).indexOf('Exif'), -1);
  igual('foto que no existe sale vacía', v.fotos['no-hay'], '');
  igual('archivo dañado', p('foto_subir', { id: 'f-0002', carpeta: 'Cosecha', quien: 'Carlos', grande: btoa('hola mundo'), mini: b64 }).error, 'La foto no es un JPEG válido');
  igual('foto enorme', p('foto_subir', { id: 'f-0003', carpeta: 'Cosecha', quien: 'Carlos', grande: 'A'.repeat(6e6), mini: b64 }).ok, false);
  igual('carpeta con nombre raro', p('carpeta_crear', { nombre: '../x' }).ok, false);
  p('carpeta_crear', { nombre: 'Vivero' });
  igual('carpeta nueva queda en Drive', p('datos').carpetas.indexOf('Vivero') >= 0, true);
  var cos = carpeta_('Paisaje').f; SIM.nodo('IMG_1.HEIC', cos.getId(), false, 'image/heic', JPG); SIM.nodo('nota.txt', cos.getId(), false, 'text/plain', [1]);
  revisarFotos(); revisarFotos();
  var dr = filas('Fotos').filter(function (x) { return x['Subida por'] === 'Drive'; });
  igual('foto puesta en Drive aparece una vez, con su fecha', [dr.length, dr[0].Carpeta, dr[0]['Fecha de la foto']], [1, 'Paisaje', '2026-12-12 09:30']);
  igual('no le pide la ubicación a Drive', SIM.S.pedidos.some(function (u) { return /location|imageMediaMetadata(?!\/time)/.test(u); }), false);
  igual('la de Drive también sale limpia', atob(p('foto_ver', { ids: [dr[0].ID], tam: 'grande' }).fotos[dr[0].ID]).indexOf('Exif'), -1);
  p('archivar', { tabla: 'Fotos', id: 'f-0001', pinAdmin: ADM });
  igual('borrar una foto la manda a la papelera', Object.keys(SIM.S.archivos).filter(function (k) { return SIM.S.archivos[k].papelera; }).length, 2);
  SIM.S.archivos[dr[0]['ID en Drive']].papelera = true; revisarFotos();
  igual('la que borran en Drive deja de verse', p('datos').Fotos.length, 0);

  /* videos */
  var PV = 2097152, vb = new Uint8Array(PV * 2 + 1000); for (var iv = 0; iv < vb.length; iv++) vb[iv] = (iv * 7 + (iv >> 9)) & 255; vb.set([0, 0, 0, 16, 102, 116, 121, 112]);
  var parte = function (a, b) { return Utilities.base64Encode(vb.subarray(a, b)); };
  var vid = function (o) { return p('video_subir', Object.assign({ id: 'v-0001', carpeta: 'Cosecha', fecha: '2026-12-21 08:00', quien: 'Joan', tipo: 'video/mp4', tam: vb.length, desde: 0, parte: '' }, o)); };
  igual('video: empieza en cero', vid({ mini: b64 }).sigue, 0);
  igual('video: primera parte', vid({ parte: parte(0, PV) }).sigue, PV);
  igual('video: parte repetida no se duplica', vid({ parte: parte(0, PV) }).sigue, PV);
  SIM.S.fallaVideo = function () { SIM.S.fallaVideo = null; return 503; };
  igual('video: si Drive falla, dice por dónde va', vid({ desde: PV, parte: parte(PV, PV * 2) }).sigue, PV);
  igual('video: segunda parte', vid({ desde: PV, parte: parte(PV, PV * 2) }).sigue, PV * 2);
  igual('video: sin la miniatura no se registra', [vid({ desde: PV * 2, parte: parte(PV * 2) }).sigue, filas('Fotos').some(function (x) { return x.ID === 'v-0001'; })], [vb.length, false]);
  igual('video: queda listo', [vid({ desde: vb.length, mini: b64 }).listo, vid({ mini: b64 }).duplicado, 'VIDEO_v-0001' in SIM.S.props], [true, true, false]);
  var fv = filas('Fotos').filter(function (x) { return x.ID === 'v-0001'; });
  igual('video: una fila, con quién y carpeta', [fv.length, fv[0]['Subida por'], fv[0].Carpeta, SIM.S.archivos[fv[0]['ID en Drive']].tipo], [1, 'Joan', 'Cosecha', 'video/mp4']);
  var v1 = p('video_ver', { id: 'v-0001', desde: 0 }), v2 = p('video_ver', { id: 'v-0001', desde: v1.paso }), junto = atob(v1.parte) + atob(v2.parte);
  igual('video: sale igual a como entró', [v1.tam, junto.length, junto.split('').every(function (c, i) { return c.charCodeAt(0) === vb[i]; })], [vb.length, vb.length, true]);
  igual('video: su imagen es la miniatura', p('foto_ver', { ids: ['v-0001'], tam: 'grande' }).fotos['v-0001'].length > 0, true);
  igual('video: pide PIN', SIM.llamar({ accion: 'video_ver', pin: 'x', id: 'v-0001' }).ok, false);
  igual('video: rechaza lo que no es', [vid({ id: 'v-0002', tipo: 'text/html', mini: b64 }).ok, vid({ id: 'f-0009' }).ok, vid({ id: 'v-0002', tam: 3e8 }).ok, vid({ id: 'v-0002', tam: 12, parte: btoa('hola a todos') }).error], [false, false, false, 'El archivo no es un video válido']);
  SIM.S.subidas = {}; igual('video: si Drive lo olvidó, vuelve a empezar', [vid({ id: 'v-0003' }).sigue, (SIM.S.subidas = {}, vid({ id: 'v-0003', parte: parte(0, PV) }).sigue), vid({ id: 'v-0003', parte: parte(0, PV) }).sigue], [0, 0, PV]);
  revisarFotos(); igual('video: la revisión de Drive no lo repite ni lo da por perdido', filas('Fotos').filter(function (x) { return /v-0001/.test(x.ID) && !x.Estado; }).length + filas('Fotos').filter(function (x) { return x['ID en Drive'] === fv[0]['ID en Drive'] && x.ID !== 'v-0001'; }).length, 1);
  p('archivar', { tabla: 'Fotos', id: 'v-0001', pinAdmin: ADM });
  igual('video borrado: a la papelera y no se ve', [SIM.S.archivos[fv[0]['ID en Drive']].papelera, p('video_ver', { id: 'v-0001', desde: 0 }).ok], [true, false]);

  /* sensores */
  var sn = { Nombre: 'Pila', Sistema: 'compost', Equipo: 'wifi', Canales: 'sonda_1 | °C | centro\nsonda_2 | °C | abajo', 'Cada cuántos min': '30' };
  igual('crear sensor pide PIN de Carlos', p('sensor_crear', { id: 's-1', sensor: sn }).admin, false);
  var clave = p('sensor_crear', { id: 's-1', sensor: sn, pinAdmin: ADM }).clave;
  igual('la clave no queda guardada tal cual', [clave.length, JSON.stringify(SIM.S.props).indexOf(clave), JSON.stringify(SIM.S.libros).indexOf(clave)], [40, -1, -1]);
  function lec(c, l, s) { return SIM.llamar({ accion: 'lectura', sensor: s || 's-1', clave: c, lecturas: l }); }
  igual('lectura sin PIN, con su clave', lec(clave, [{ t: '2026-12-20 08:00:00', v: { sonda_1: 31.25, sonda_2: 28.5 } }]).guardadas, 2);
  igual('reenviarla no duplica', lec(clave, [{ t: '2026-12-20 08:00:00', v: { sonda_1: 31.25, sonda_2: 28.5 } }]).repetidas, 2);
  igual('−127 se descarta', lec(clave, [{ t: '2026-12-20 08:30:00', v: { sonda_1: -127, sonda_2: 29 } }]).descartadas, 1);
  igual('canal inventado se ignora', lec(clave, [{ t: '2026-12-20 09:00:00', v: { otra: 5 } }]).guardadas, 0);
  igual('la clave del sensor no abre nada más', SIM.llamar({ accion: 'datos', pin: clave }).ok, false);
  igual('clave equivocada', lec('x', []).error, 'Clave de sensor inválida');
  SIM.S.cache = {}; var c2 = p('sensor_clave', { sensor: 's-1', pinAdmin: ADM }).clave;
  igual('al cambiar la clave la vieja deja de servir', [lec(clave, [{ v: { sonda_1: 1 } }]).ok, lec(c2, [{ t: '2026-12-20 10:00:00', v: { sonda_1: 40 } }]).ok], [false, true]);
  p('sensor_clave', { sensor: 's-1', anular: true, pinAdmin: ADM });
  igual('clave anulada', lec(c2, [{ v: { sonda_1: 1 } }]).ok, false);
  SIM.S.cache = {}; for (var i = 0; i < 25; i++) lec('mala', []);
  igual('frena los intentos', lec('mala', []).error, 'Demasiados intentos'); SIM.S.cache = {};
  p('sensor_crear', { id: 's-2', sensor: Object.assign({}, sn, { Nombre: 'Memoria', Equipo: 'memoria' }), pinAdmin: ADM });
  var bl = [['2025-12-31 23:30:00', 'sonda_1', 50], ['2026-01-01 00:00:00', 'sonda_1', 60], ['2026-01-01 00:30:00', 'sonda_1', 70]];
  igual('sube un bloque', p('lecturas_subir', { sensor: 's-2', lecturas: bl, marcas: ['2026-01-01 00:10:00'] }).guardadas, 4);
  igual('el mismo bloque no duplica', p('lecturas_subir', { sensor: 's-2', lecturas: bl, marcas: ['2026-01-01 00:10:00'] }), { ok: true, guardadas: 0, repetidas: 4, descartadas: 0 });
  igual('un archivo por año', Object.keys(SIM.S.props).filter(function (k) { return /^LECTURAS_/.test(k); }).sort(), ['LECTURAS_2025', 'LECTURAS_2026']);
  var sem = p('lecturas', { sensor: 's-2', vista: 'semana' }), mes = p('lecturas', { sensor: 's-2', vista: 'mes' });
  igual('semana cruza el año y trae el reinicio', [sem.puntos.length, sem.marcas], [3, ['2026-01-01 00:10:00']]);
  igual('mes: promedio, mínimo y máximo por día', mes.puntos, [['2025-12-31', 'sonda_1', 50, 50, 50], ['2026-01-01', 'sonda_1', 65, 60, 70]]);
  rehacerResumen('2026'); igual('rehacer el resumen da lo mismo', p('lecturas', { sensor: 's-2', vista: 'mes' }).puntos, mes.puntos);
  igual('la fecha de la lectura es texto', typeof SIM.hoja('Lecturas', SIM.S.props.LECTURAS_2026).getRange(2, 2).getValue(), 'string');

  /* programación */
  var ino = '#include "secretos.h"\nvoid setup(){}\nvoid loop(){}';
  p('programa_guardar', { sensor: 's-1', id: 'prog-01', texto: ino, quien: 'Carlos' }); p('programa_guardar', { sensor: 's-1', id: 'prog-01', texto: ino, quien: 'Carlos' });
  var ver = p('programa_versiones', { sensor: 's-1' }).versiones;
  igual('una versión, con quién', [ver.length, ver[0].quien, p('programa_leer', { sensor: 's-1', archivo: ver[0].id }).texto], [1, 'Carlos', ino]);
  igual('no deja leer otro archivo de Drive', p('programa_leer', { sensor: 's-1', archivo: 'hoja' }).ok, false);
  igual('no guarda código con clave', p('programa_guardar', { sensor: 's-1', id: 'prog-02', texto: 'const char* clave = "miclave123";\nvoid setup(){}', quien: 'Carlos' }).ok, false);

  /* clima y novedades */
  igual('pronóstico de 7 días', p('pronostico').dias.length, 7);
  var pedidos = SIM.S.pedidos.length; p('pronostico'); igual('no vuelve a consultar en 3 horas', SIM.S.pedidos.length, pedidos);
  SIM.S.cache = {}; SIM.S.red = function () { throw new Error('caído'); }; igual('si Open-Meteo falla muestra lo último', p('pronostico').dias.length, 7); SIM.S.red = null;
  var nv = { titulo: 'Sombra para café', enlace: 'https://www.cenicafe.org/x', resumen: 'r', en_la_finca: 'q', origen: 'Cenicafé', fecha: '2026-12-01' };
  igual('novedad entra; sin https no', p('novedades_subir', { novedades: [nv, { titulo: 'mala', enlace: 'javascript:alert(1)' }], clima: [{ mes: '2027-02', titular: 'T', enlace: 'https://ideam.gov.co/a', fecha_informe: '2027-01-15', lluvia_min: -20, lluvia_max: 10 }] }), { ok: true, novedades: 1, clima: 1 });
  igual('repetida no entra', p('novedades_subir', { novedades: [nv] }).novedades, 0);
  igual('nadie la ve hasta aprobarla', [p('datos').Novedades.length, p('datos').Clima.length], [3, 4]);
  igual('ver las de aprobar pide PIN de Carlos', p('por_aprobar').admin, false);
  var pa = p('por_aprobar', { pinAdmin: ADM });
  p('decidir', { tabla: 'Novedades', id: pa.Novedades[0].ID, estado: 'aprobada', tarea: 'Probar sombra', pinAdmin: ADM });
  p('decidir', { tabla: 'Clima', id: pa.Clima[0].Mes + '|' + pa.Clima[0]['Fecha del informe'], estado: 'aprobada', pinAdmin: ADM });
  d = p('datos'); igual('aprobada se ve y queda como tarea', [d.Novedades.length, d.Clima.length, d.Tareas.some(function (t) { return t['Título'] === 'Probar sombra'; })], [4, 5, true]);

  /* relatos → datos */
  p('enviar', { registro: { id: 'relato-0001', fechaVisita: '2026-12-20', registra: 'Joan', estaban: ['Joan'], relato: 'Cosechamos plátano.' } });
  var pe = p('pendientes');
  igual('las filas que ya estaban esperan el llenado', pe.directas, []);
  igual('las instrucciones piden cosechas y medidas', /"cosechas"/.test(pe.instrucciones) && /Lombricompost/.test(pe.instrucciones), true);
  var res = { id: 'relato-0001', hecho: 'Se cosechó.', cosecha: 'Plátano', cosechas: [{ cultivo: 'Plátano', cantidad: '', unidad: '' }], medidas: [{ sistema: '', medida: 'Temperatura', valor: '30', unidad: '°C' }] };
  p('resultados', { resultados: [res] }); p('resultados', { resultados: [res] });
  var co = filas('Cosechas'), me = filas('Mediciones').filter(function (x) { return x.Origen === 'relato'; });
  igual('cosecha sin cantidad queda vacía y no se repite', [co.length, co[0].Cantidad, co[0].Origen, co[0].Visita], [1, '', 'relato', '#4.1']);
  igual('medida sin sistema claro queda por confirmar', [me.length, me[0].Estado, me[0].Sistema], [1, 'por confirmar', '']);
  igual('procesador viejo (sin los campos nuevos) sigue', p('resultados', { resultados: [{ id: 'nada', hecho: 'x' }] }).ok, true);
  // el artefacto de Claude escribe directo en la hoja
  var hb = SIM.hoja('Bitácora 2026 en adelante'), nf = hb.getLastRow() + 1;
  hb.getRange(nf, 1, 1, 8).setValues([['#5.1', '2026-12-21', 'Joan', 'Joan', 'Se midió la pila.', '—', '3 kg de limón', 'Centro a 52 °C']]);
  pe = p('pendientes'); igual('detecta la fila del artefacto y no la de la Bandeja', pe.directas, ['bit-5-1-2026-12-21-joan']);
  var dir = [{ id: pe.directas[0], cosechas: [{ cultivo: 'Limón', cantidad: '3', unidad: 'kg' }], medidas: [{ sistema: 'compost', medida: 'Temperatura', valor: '52', unidad: '°C', punto: 'centro' }] }];
  p('resultados', { resultados: [], directas: dir }); p('resultados', { resultados: [], directas: dir });
  igual('una sola vez por fila', [filas('Cosechas').length, p('pendientes').directas], [2, []]);
  hb.getRange(nf, 5).setValue('Se midió la pila dos veces.');
  igual('editar el texto no la repite', p('pendientes').directas, []);
  igual('no cambia el texto de la bitácora', hb.getRange(nf, 7).getValue(), '3 kg de limón');
  var ll = p('llenado'); igual('llenado inicial: las tres de antes', ll.filas.map(function (x) { return x.visita; }), ['#1.1', '#2.1', '#3.1']);
  p('extraidos', { directas: [{ id: ll.filas[1].id, cosechas: [{ cultivo: 'Limón', cantidad: '4', unidad: 'manos', dudoso: true }], medidas: [] }, { id: ll.filas[0].id }] });
  igual('llenado: lo dudoso queda por confirmar', filas('Cosechas')[2].Estado, 'por confirmar');
  igual('llenado: solo falta la que no se guardó', p('llenado').filas.length, 1);

  /* Claude: preguntas, hallazgos y conclusiones */
  SIM.reiniciar(SIM.BITACORA); configurar();
  var antes = JSON.stringify([filas('Mediciones'), filas('Metas'), filas('Fotos'), SIM.hoja('Bitácora 2026 en adelante').getRange(4, 1, 3, 8).getValues()]);
  function pr(id, x) { return p('ia_preguntar', Object.assign({ id: id, pantalla: 'Sistemas', sistema: 'compost', pregunta: '¿Cómo va la pila?', pinAdmin: ADM }, x)); }
  var enc3 = { Consultas: 'ID,Fecha,Pantalla,Sistema,Pregunta,Estado,Respuesta,Enlaces,Basado en,Terminada', Hallazgos: 'ID,Fecha,Tipo,Sistema,Qué vio,Basado en,Qué hacer,Seguridad,Estado,Motivo', Conclusiones: 'Sistema,Texto,Basado en,Fecha' };
  igual('configurar crea las tres pestañas', ['Consultas', 'Hallazgos', 'Conclusiones'].map(function (n) { return SIM.hoja(n).getRange(1, 1, 1, enc3[n].split(',').length).getValues()[0].join() === enc3[n]; }), [true, true, true]);
  igual('preguntar pide PIN de Carlos', [p('ia_preguntar', { id: 'con-0001', pregunta: 'hola qué tal' }).admin, p('ia_ver').admin, p('ia_topes', { revisiones: 9, preguntas: 9 }).admin], [false, false, false]);
  igual('pregunta en espera', [pr('con-0001').ok, filas('Consultas')[0].Estado], [true, 'en espera']);
  igual('el mismo pedido no se repite', [pr('con-0001').duplicada, pr('con-0002', { pregunta: '¿como va la PILA?' }).id, filas('Consultas').length], [true, 'con-0001', 1]);
  pr('con-0003', { sistema: 'lombrices' });
  igual('mirar no toma nada', [p('ia_pendientes').esperando, filas('Consultas')[0].Estado], [2, 'en espera']);
  igual('se toma de a una', [p('ia_pendientes', { tomar: true }).consulta.ID, filas('Consultas').map(function (x) { return x.Estado; })], ['con-0001', ['trabajando', 'en espera']]);
  igual('si el computador se apagó a la mitad, la pregunta vuelve', p('ia_pendientes', { tomar: true }).consulta.ID, 'con-0001');
  igual('límite del plan: vuelve a esperar con aviso', [p('ia_resultado', { id: 'con-0001', estado: 'en espera', aviso: 'Límite' }).ok, filas('Consultas')[0].Estado, p('ia_ver', { pinAdmin: ADM }).aviso], [true, 'en espera', 'Límite']);
  p('ia_pendientes', { tomar: true });
  p('ia_resultado', { id: 'con-0001', estado: 'listo', respuesta: '=SUMA(1) <b>x</b>', enlaces: ['https://www.cenicafe.org/a', 'javascript:alert(1)'], basado: '#2.1' });
  igual('respuesta por aprobar, sin fórmula ni enlace raro', [filas('Consultas')[0].Estado, filas('Consultas')[0].Respuesta, filas('Consultas')[0].Enlaces], ['por aprobar', '=SUMA(1) <b>x</b>', 'https://www.cenicafe.org/a']);
  igual('repetir el resultado no la cambia', [p('ia_resultado', { id: 'con-0001', estado: 'falló' }).omitida, filas('Consultas')[0].Estado], [true, 'por aprobar']);
  igual('nadie la ve sin aprobar', [p('datos').Consultas.length, p('datos').ia], [0, { esperando: 1, porAprobar: 1 }]);
  igual('no se aprueba lo que no tiene respuesta', p('decidir', { tabla: 'Consultas', id: 'con-0003', estado: 'aprobada', pinAdmin: ADM }).ok, false);
  p('decidir', { tabla: 'Consultas', id: 'con-0001', estado: 'aprobada', tarea: 'Medir la pila', pinAdmin: ADM });
  d = p('datos'); igual('aprobada: la ven todos y queda la tarea', [d.Consultas.length, d.Tareas.filter(function (x) { return x['Título'] === 'Medir la pila'; })[0].Sistema], [1, 'compost']);
  p('ia_pendientes', { tomar: true }); p('ia_resultado', { id: 'con-0003', estado: 'falló', respuesta: 'No se pudo' });
  igual('una que falló se reintenta', [pr('', { reintentar: 'con-0003' }).ok, filas('Consultas')[1].Estado], [true, 'en espera']);
  igual('topes', [p('ia_topes', { revisiones: 1, preguntas: 3, pinAdmin: ADM }).topes, p('ia_topes', { revisiones: -1, preguntas: 3, pinAdmin: ADM }).ok, pr('con-0004', { pregunta: 'otra cosa' }).ok, filas('Consultas').length], [{ revisiones: 1, preguntas: 3 }, false, false, 2]);
  p('ia_topes', { revisiones: 1, preguntas: 0, pinAdmin: ADM }); igual('con 0 se apaga', /apagadas/.test(pr('con-0005', { pregunta: 'otra cosa' }).error), true);
  var ha = { tipo: 'falta un dato', sistema: 'compost', que_vio: 'No hay volteo anotado', basado: '#1.1 (2026-11-28)', que_hacer: 'Anotarlo', seguridad: 'media' }, co2 = { sistema: 'compost', texto: 'Cómo va: bien', basado: '#1.1' };
  igual('revisión: hallazgo por aprobar y conclusión', p('ia_revision_subir', { hallazgos: [ha, Object.assign({}, ha, { tipo: 'orden' }), Object.assign({}, ha, { que_vio: 'Otro', basado: '' })], conclusiones: [co2, { sistema: 'no-existe', texto: 'x' }] }), { ok: true, hallazgos: 1, conclusiones: 1 });
  p('ia_revision_subir', { hallazgos: [ha], conclusiones: [Object.assign({}, co2, { texto: 'Cómo va: mejor' })] });
  igual('no se duplican; la conclusión se rehace', [filas('Hallazgos').length, filas('Conclusiones').length, filas('Conclusiones')[0].Texto], [1, 1, 'Cómo va: mejor']);
  p('decidir', { tabla: 'Hallazgos', id: filas('Hallazgos')[0].ID, estado: 'descartada', motivo: 'Ya se hizo', pinAdmin: ADM });
  igual('descartado con motivo; no se ve, pero Claude lo sabe', [filas('Hallazgos')[0].Estado, p('datos').Hallazgos.length, p('ia_contexto').Hallazgos[0].Motivo], ['descartado', 0, 'Ya se hizo']);
  p('ia_uso', { uso: { tipo: 'pregunta', tokensEntrada: 1200, tokensSalida: 300, costo: 0.01 } }); p('ia_uso', { uso: { tipo: 'pregunta', tokensEntrada: 800, tokensSalida: 200 } });
  igual('consumo del mes por tipo', p('ia_ver', { pinAdmin: ADM }).uso, [{ tipo: 'pregunta', llamadas: 2, entrada: 2000, salida: 500 }]);
  SIM.S.props.IA_LATIDO = String(Date.now() - 20 * 60000); igual('minutos sin saber del computador', p('ia_ver', { pinAdmin: ADM }).minutos, 20);
  p('pronostico'); p('foto_subir', {});
  var cx = p('ia_contexto'), tx = JSON.stringify(cx);
  igual('contexto: registros y sin PIN, coordenadas, Drive ni quién registra', [cx.registros.length, /123456|654321|FINCA_|drive\.google|docs\.google|"registra"|"estaban"|Polígono/i.test(tx)], [3, false]);
  igual('nada de esto cambia registros, medidas, fotos ni metas', JSON.stringify([filas('Mediciones'), filas('Metas'), filas('Fotos'), SIM.hoja('Bitácora 2026 en adelante').getRange(4, 1, 3, 8).getValues()]) === antes, true);

  SIM.reiniciar([]); configurar();
  igual('con la bitácora vacía todo responde', ['datos', 'registros', 'leer', 'pendientes', 'llenado', 'ia_pendientes', 'ia_contexto'].map(function (a) { return p(a).ok; }), [true, true, true, true, true, true, true]);
  log('\n' + ok + ' acciones bien, ' + mal + ' fallaron.');
  return { ok: ok, mal: mal };
}
