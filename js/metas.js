/* Metas: crear, editar y sumar avances. Cada avance viaja con su ID: dos teléfonos sin señal no se pisan. */
(function () {
  'use strict';
  var el = J.el;
  function editar(g) {
    var n = J.campo('Meta', { placeholder: 'Ej. Invernadero listo' }, g && g.Nombre), u = J.campo('Qué se cuenta', { placeholder: 'días, pasos, plantas…' }, g && g.Unidad), t = J.campo('Llegar a', { inputmode: 'decimal' }, g && g.Total), a = J.campo('Va en', { inputmode: 'decimal' }, g ? g.Actual : '0');
    var h = J.hoja(g ? 'Cambiar meta' : 'Nueva meta', [n, u, el('div', { class: 'dos' }, [a, t]), J.boton('Guardar', function () {
      if (!n.i.value.trim()) { h.msg('Falta el nombre.', 'err'); return; }
      if (!(J.num(t.i.value) > 0) || J.num(a.i.value) === null) { h.msg('Los dos números hacen falta.', 'err'); return; }
      var f = { ID: g ? g.ID : 'meta-' + J.uuid().slice(0, 13), Nombre: n.i.value.trim(), Unidad: u.i.value.trim(), Total: String(J.num(t.i.value)), Estado: 'Activa' };
      if (!g || String(J.num(a.i.value)) !== g.Actual) f.Actual = String(J.num(a.i.value));
      h.cerrar(); J.guardar({ tabla: 'Metas', fila: f });
    }), g ? J.borrar('Metas', g.ID, h) : null]);
    n.i.focus();
  }
  J.pantalla('metas', { titulo: 'Metas', pintar: function (c) {
    var l = J.t('Metas'), m = el('main', {}); c.appendChild(J.cabeza('Metas', '', '')); c.appendChild(m);
    l.forEach(function (g) {
      var a = J.num(g.Actual) || 0, t = J.num(g.Total) || 1, ya = a >= t;
      m.appendChild(el('div', { class: 'meta1' }, [el('button', { type: 'button', class: 'cuerpo', 'aria-label': 'Cambiar ' + g.Nombre, onclick: function () { editar(g); } }, [
        el('div', { style: 'display:flex;justify-content:space-between;gap:8px;align-items:baseline' }, [el('span', { class: 'titulo', style: 'font-size:25px', text: g.Nombre }), el('b', { style: 'flex:none', text: J.cifra(a) + ' de ' + J.cifra(t) })]),
        el('div', { class: 'prog' }, [el('i', { class: ya ? 'ya' : '', style: 'width:' + Math.min(100, a / t * 100) + '%' })]), el('div', { class: 'gris', text: (g.Estado === 'Propuesta' ? 'Propuesta. ' : '') + J.mayus(g.Unidad) })]),
      el('button', { type: 'button', class: 'red lleno', 'aria-label': 'Sumar un avance a ' + g.Nombre, text: '+', onclick: async function () { await J.encolar('avance', { id: J.uuid(), meta: g.ID, suma: 1 }); J.aviso(ya ? 'Sumado' : a + 1 >= t ? 'Meta cumplida' : 'Va en ' + J.cifra(a + 1)); J.repintar(); J.enviar(); } })]));
    });
    if (l.length) m.appendChild(J.boton('Nueva meta', function () { editar(null); }, 'sol')); else m.appendChild(J.vacio('', 'Crear la primera meta', function () { editar(null); }, 'alto'));
  } });
})();
