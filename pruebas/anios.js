/* Dos años de datos inventados, solo para el simulador. */
function llenarAnios() {
  var med = [], cos = [], hb = SIM.hoja('Bitácora 2026 en adelante'), h = Date.now(), f = function (d) { return Utilities.formatDate(new Date(h - d * 864e5), '', 'yyyy-MM-dd'); }, rel = [];
  for (var d = 730, i = 0; d > 0; d -= 3, i++) {
    ['centro', 'arriba'].forEach(function (p, k) { med.push({ ID: 'x-m' + i + p, 'Fecha y hora': f(d) + ' 09:00', Sistema: 'compost', Medida: 'Temperatura', Valor: String(Math.round((48 + 14 * Math.sin(i / 7) - k * 8) * 10) / 10), Unidad: '°C', Punto: p, Origen: 'mano', Registra: 'Carlos' }); });
    if (i % 3 === 0) { cos.push({ ID: 'x-c' + i, Fecha: f(d), Cultivo: ['Café', 'Plátano', 'Limón', 'Banano'][i % 4], Cantidad: String(1 + i % 9), Unidad: 'kg', Origen: 'mano', Registra: 'Joan' }); rel.push(['#' + (10 + i) + '.1', f(d), 'Joan', 'Joan, Carlos', 'Se volteó la pila y se desyerbó el sector ' + i % 7 + '.', '—', 'Plátano.', '—']); }
  }
  agregar_(tabla_('Mediciones'), med); agregar_(tabla_('Cosechas'), cos);
  hb.getRange(hb.getLastRow() + 1, 1, rel.length, 8).setValues(rel);
  SIM.llamar({ accion: 'sensor_crear', pin: '123456', pinAdmin: '654321', id: 'x-s1', sensor: { Nombre: 'Pila de compost', Sistema: 'compost', Equipo: 'memoria', Canales: 'sonda_1 | °C | centro\nsonda_2 | °C | abajo', 'Cada cuántos min': '30' } });
  var l = []; for (var m = 0; m < 730 * 12; m++) { var t = Utilities.formatDate(new Date(h - m * 72e5), '', 'yyyy-MM-dd HH:mm:ss'); l.push([t, 'sonda_1', Math.round((50 + 9 * Math.sin(m / 40)) * 100) / 100], [t, 'sonda_2', Math.round((41 + 6 * Math.sin(m / 33)) * 100) / 100]); }
  while (l.length) SIM.llamar({ accion: 'lecturas_subir', pin: '123456', sensor: 'x-s1', lecturas: l.splice(0, 3000), marcas: [] });
}
