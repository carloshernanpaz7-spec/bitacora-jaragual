/**
 * Pruebas automáticas de la lógica de Code.gs (sin tocar la hoja real).
 * - En Apps Script: pega este archivo como "Pruebas.gs", elige ejecutarPruebas y dale ▶ Ejecutar.
 * - En el navegador: abre pruebas/index.html (carga Code.gs + este archivo).
 */

function repoMemoria_(bitacora) {
  const m = { bandeja: [], bitacora: (bitacora || []).map(function (r) { return r.slice(); }), consultas: [], escriturasBitacora: 0 };
  m.bandejaBuscar = function (id) {
    for (let i = 0; i < m.bandeja.length; i++) {
      const r = m.bandeja[i];
      if (r[0] === id) return { fila: i, id: id, fechaVisita: r[2], registra: r[3], estaban: r[4], relato: r[5], estado: r[6] };
    }
    return null;
  };
  m.bandejaAgregar = function (f) { m.bandeja.push(f.slice()); };
  m.bandejaMarcar = function (b, estado, visita, error) { m.bandeja[b.fila][6] = estado; m.bandeja[b.fila][7] = visita; m.bandeja[b.fila][8] = error; b.estado = estado; };
  m.bitacoraFilas = function () { return m.bitacora.map(function (r) { return [r[0], r[1]]; }); };
  m.bitacoraAgregar = function (f) { m.bitacora.push(f.slice()); m.escriturasBitacora++; };
  m.consultaAgregar = function (f) { m.consultas.push(f.slice()); };
  return m;
}

function ejecutarPruebas(log) {
  log = log || function (s) { if (typeof Logger !== 'undefined') Logger.log(s); else console.log(s); };
  let ok = 0, mal = 0;
  function igual(nombre, real, esperado) {
    const a = JSON.stringify(real), b = JSON.stringify(esperado);
    if (a === b) { ok++; log('✔ ' + nombre); } else { mal++; log('✘ ' + nombre + '\n    esperado: ' + b + '\n    obtuvo:   ' + a); }
  }
  function lanza(nombre, f) {
    try { f(); mal++; log('✘ ' + nombre + ' (no lanzó error)'); } catch (e) { ok++; log('✔ ' + nombre); }
  }

  // --- normalización de fechas ---
  igual('fecha texto AAAA-MM-DD', normFecha('2026-11-28'), '2026-11-28');
  igual('fecha texto sin ceros', normFecha('2026-1-5'), '2026-01-05');
  igual('fecha con hora', normFecha('2026-11-28 09:15'), '2026-11-28');
  igual('fecha con barras AAAA/MM/DD', normFecha('2026/11/28'), '2026-11-28');
  igual('fecha D/M/AAAA (Colombia)', normFecha('5/12/2026'), '2026-12-05');
  igual('fecha como Date de Sheets', normFecha(new Date(2026, 10, 28)), '2026-11-28');
  igual('fecha como número de serie', normFecha(46354), '2026-11-28');
  igual('fecha inválida 31 de febrero', normFecha('2026-02-31'), '');
  igual('fecha vacía', normFecha(''), '');
  igual('texto sin fecha', normFecha('5 de octubre'), '');

  // --- numeración #N.k ---
  igual('hoja vacía → #1.1', calcularVisita([], '2026-11-28'), '#1.1');
  const base = [['#1.1', '2026-11-28'], ['#2.1', new Date(2026, 11, 5)], ['#2.2', '2026-12-05']];
  igual('misma fecha (texto) que visita 1 → #1.2', calcularVisita(base, '2026-11-28'), '#1.2');
  igual('misma fecha que una guardada como Date → #2.3', calcularVisita(base, '2026-12-05'), '#2.3');
  igual('fecha nueva → N más alto + 1', calcularVisita(base, '2026-12-12'), '#3.1');
  igual('fecha nueva anterior a las demás también toma N+1', calcularVisita(base, '2026-11-01'), '#3.1');
  igual('ignora filas sin número', calcularVisita([['', '2026-11-28'], ['nota', '']], '2026-11-28'), '#1.1');
  igual('acepta visita sin #', calcularVisita([['4.1', '2026-12-20']], '2026-12-20'), '#4.2');
  igual('fecha de entrada como D/M/AAAA', calcularVisita(base, '28/11/2026'), '#1.2');
  lanza('fecha inválida lanza error', function () { calcularVisita(base, 'mañana'); });

  // --- el mismo ID no se escribe dos veces ---
  const repo = repoMemoria_([['#1.1', '2026-11-28', 'Carlos', 'Carlos', 'x', '—', '—', '—', '', '']]);
  const reg = { id: 'abc12345-0001', fechaVisita: '2026-11-28', registra: 'Joan', estaban: ['Joan', 'Johnny'], relato: 'Volteamos la sardinaza.' };
  igual('primer envío entra', recibirRelato(repo, reg, '2026-11-28 10:00').duplicado, false);
  igual('reenvío desde la cola no duplica', recibirRelato(repo, reg, '2026-11-28 10:05').duplicado, true);
  igual('la Bandeja tiene una sola fila', repo.bandeja.length, 1);

  const resultado = { id: 'abc12345-0001', hecho: 'Se volteó la cerdaza.', compras: '', cosecha: [], observaciones: 'Pendiente: regar.',
    correcciones: [{ original: 'sardinaza', correcto: 'cerdaza' }], dudas: [], palabras_por_confirmar: [{ palabra: 'chumbimba', frase: 'la chumbimba', sugerencias: ['a', 'b', 'c', 'd'] }] };
  const r1 = aplicarResultados(repo, [resultado]);
  igual('primer resultado se escribe con #1.2', r1.escritos, [{ id: 'abc12345-0001', visita: '#1.2' }]);
  const r2 = aplicarResultados(repo, [resultado]);
  igual('segundo resultado del mismo ID se omite', r2.escritos.length, 0);
  igual('…y queda registrado como omitido', r2.omitidos[0].motivo, 'ya estaba procesado');
  igual('la bitácora se escribió una sola vez', repo.escriturasBitacora, 1);
  const fila = repo.bitacora[1];
  igual('columna I lleva el relato original', fila[8], 'Volteamos la sardinaza.');
  igual('vacíos quedan como —', [fila[5], fila[6]], ['—', '—']);
  igual('columna J anota la corrección y la consulta', fila[9], "• 'sardinaza' → 'cerdaza'\n• Por confirmar: 'chumbimba'");
  igual('Bandeja marcada procesado con su número', [repo.bandeja[0][6], repo.bandeja[0][7]], ['procesado', '#1.2']);
  igual('se crea la consulta con máximo 3 sugerencias', repo.consultas[0][5], 'a | b | c');
  igual('ID desconocido se omite', aplicarResultados(repo, [{ id: 'zzz', hecho: 'x' }]).omitidos[0].motivo, 'no existe en la Bandeja');

  // dos IDs en la misma tanda, mismo día → #N.k consecutivos
  const repo2 = repoMemoria_([]);
  recibirRelato(repo2, { id: 'id-0000-aaa', fechaVisita: '2026-12-01', registra: 'Carlos', estaban: ['Carlos'], relato: 'a' }, '');
  recibirRelato(repo2, { id: 'id-0000-bbb', fechaVisita: '2026-12-01', registra: 'Joan', estaban: ['Joan'], relato: 'b' }, '');
  const r3 = aplicarResultados(repo2, [{ id: 'id-0000-aaa', hecho: 'a' }, { id: 'id-0000-bbb', hecho: 'b' }, { id: 'id-0000-aaa', hecho: 'a' }]);
  igual('misma tanda: #1.1 y #1.2, y el repetido se omite', r3.escritos.map(function (x) { return x.visita; }).concat([r3.omitidos.length]), ['#1.1', '#1.2', 1]);

  // --- lectura del JSON del procesador ---
  igual('JSON limpio', extraerJSON('{"resultados":[]}'), { resultados: [] });
  igual('JSON dentro de ```json', extraerJSON('```json\n{"a":1}\n```'), { a: 1 });
  igual('JSON con texto alrededor', extraerJSON('Aquí va:\n{"a":1}\nListo.'), { a: 1 });
  lanza('texto sin JSON lanza error', function () { extraerJSON('no pude ordenar'); });
  const rt = resultadosDeTexto('esto no es json', ['x1', 'x2']);
  igual('JSON ilegible → cada registro queda en error', rt.map(function (r) { return r.error; }), ['JSON ilegible de la IA', 'JSON ilegible de la IA']);
  const rf = resultadosDeTexto('{"resultados":[{"id":"x1","hecho":"h"}]}', ['x1', 'x2']);
  igual('registro que falta en la respuesta → error', rf[1].error, 'La IA no devolvió este registro');
  igual('resultado todo vacío no se acepta', normalizarResultado({ id: 'x', hecho: '', compras: '—' }).ok, false);
  igual('listas se unen por líneas', normalizarResultado({ id: 'x', hecho: ['a', 'b'] }).r.hecho, 'a\nb');

  // --- corrección de palabras ---
  igual('reemplaza palabra completa', reemplazarPalabra('la sardinaza y sardinazas', 'sardinaza', 'cerdaza'), 'la cerdaza y sardinazas');
  igual('reemplaza con tildes alrededor', reemplazarPalabra('ñsardinaza, sardinaza.', 'sardinaza', 'cerdaza'), 'ñsardinaza, cerdaza.');

  // --- página completa: funciones puras ---
  igual('número con coma decimal', [num_('31,2'), num_('1.234,5'), num_('1234.5'), num_('abc'), num_('')], [31.2, 1234.5, 1234.5, '', '']);
  igual('marca de fila directa', claveDirecta('#3.1', '2026-12-13', 'Joan'), 'bit-3-1-2026-12-13-joan');
  const dd = [['#1.1', '2026-11-28', 'Carlos', '', 'a'], ['#2.1', '2026-12-05', 'Joan', '', 'b'], ['', '', '', '', '']];
  igual('fila que vino de la Bandeja no es directa', filasDirectas(dd, { '1.1': 1 }, {}).map(function (f) { return f.visita; }), ['#2.1']);
  igual('fila directa ya hecha no vuelve', filasDirectas(dd, { '1.1': 1 }, { 'bit-2-1-2026-12-05-joan': 1 }).length, 0);
  igual('sin valor dicho no hay medida', filasDeRelato({ medidas: [{ medida: 'Temperatura', valor: '' }] }, { id: 'x' }, []).Mediciones.length, 0);
  igual('lecturas repetidas y errores de sonda', (function () { const r = lecturasNuevas({ 's|t1|a': 1 }, [{ s: 's', t: 't1', c: 'a', v: 1 }, { s: 's', t: 't2', c: 'a', v: -127 }, { s: 's', t: 't3', c: 'a', v: 2 }, { s: 's', t: 't3', c: 'a', v: 2 }]); return [r.nuevas.length, r.repetidas, r.descartadas]; })(), [1, 2, 1]);
  igual('detecta claves en el código', ['WiFi.begin("casa", "clave123")', 'const char* PASSWORD = "secreta1";', '#define CLAVE "abcd1234"', '#include "secretos.h"\nWiFi.begin(WIFI_RED, WIFI_CLAVE);'].map(pareceSecreto), [true, true, true, false]);
  lanza('JPEG cortado', function () { limpiarJpeg([255, 216, 255, 225, 0, 90, 1]); });

  log('\n' + ok + ' pruebas bien, ' + mal + ' fallaron.');
  return { ok: ok, mal: mal };
}
