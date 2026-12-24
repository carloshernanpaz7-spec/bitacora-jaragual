/* Claude dentro de la página: preguntar, ver en qué va cada pregunta, hallazgos, conclusiones, topes y consumo.
   Preguntar pide el PIN de Carlos: usa su suscripción. Lo que responde Claude lo ven todos cuando él lo aprueba. */
(function () {
  'use strict';
  var el = J.el, LS = 'jg_preguntas', mio = null, reloj = null, enviando = false, pedido = false;
  var RAPIDAS = ['Revisa si algo está mal', 'Busca qué dicen los estudios', 'Qué hago en la próxima subida'];
  var ESPERA_PC = 'Esperando a que el computador de Carlos esté prendido';
  var USOS = { computador: 'Relatos', nube: 'Relatos (nube)' };
  function borradores() { return J.lsGet(LS, []); }
  function quitarBorrador(id) { J.lsSet(LS, borradores().filter(function (b) { return b.id !== id; })); }
  function nombre(id) { var s = J.uno('Sistemas', id); return s ? s.Nombre : ''; }
  function enClaude() { var r = J.ruta(); return r.r === 'ideas' && r.p[0] === 'claude'; }

  /** Texto de Claude: siempre como texto, con el rótulo de cada parte en negrilla. */
  J.partes = function (t) {
    return el('div', { class: 'partes' }, String(t || '').split('\n').filter(function (l) { return l.trim(); }).map(function (l) {
      var m = l.match(/^([A-ZÁÉÍÓÚÑ][^:.\d]{2,32}):\s*(.*)$/);
      return el('p', {}, m ? [el('b', { text: m[1] + (m[2] ? ': ' : '') }), m[2]] : [l]);
    }));
  };
  J.fuentes = function (t) {
    var l = String(t || '').split('\n').map(J.enlaceSeguro).filter(Boolean);
    return l.length ? el('div', { class: 'ligas' }, l.map(function (u, i) { return el('a', { class: 'enlace', href: u, target: '_blank', rel: 'noopener noreferrer', text: 'Fuente ' + (i + 1) }); })) : null;
  };

  /* ---------- preguntar ---------- */
  J.preguntar = function (pantalla, sistema) {
    var t = J.campo('Tu pregunta', { tag: 'textarea', rows: 4, maxlength: 2000 }), partes = [], h;
    if (J.puedeDictar && J.puedeDictar()) {
      var mic = el('button', { class: 'mic peq', type: 'button', 'data-dicta': t.i.id, 'aria-label': 'Dictar la pregunta' }); mic.appendChild(J.$('mic').firstElementChild.cloneNode(true));
      t.appendChild(mic);
    }
    partes.push(J.opciones(RAPIDAS, null, function (v) { t.i.value = v; }, { class: 'ops', 'aria-label': 'Preguntas rápidas' }), t,
      el('div', { class: 'gris', text: 'Sobre: ' + (nombre(sistema) || pantalla) }), J.boton('Preguntar', function () {
        var v = t.i.value.trim();
        if (v.length < 4) { h.msg('Escribe la pregunta.', 'err'); return; }
        var l = borradores(), b = { id: 'con-' + J.uuid(), pantalla: pantalla, sistema: sistema || '', pregunta: v, fecha: J.ahora() };
        l.push(b); J.lsSet(LS, l); // primero al teléfono: no se pierde aunque falte la señal o el PIN
        h.cerrar();
        if (!J.enLinea()) { J.aviso('Guardada en el teléfono. Se manda desde Ideas, en Claude, cuando haya señal.'); J.repintar(); return; }
        J.conAdmin(function (pin) { mandar(b, pin); });
        if (enClaude()) J.repintar();
      }));
    h = J.hoja('Preguntar a Claude', partes);
    J.msgDictado = h.msg; h.alCerrar = function () { J.msgDictado = null; if (J.detenerDictado) J.detenerDictado(); };
  };
  J.botonPreguntar = function (pantalla, sistema) { return J.boton('Preguntar a Claude', function () { J.preguntar(pantalla, sistema); }, 'alt'); };
  async function mandar(b, pin, callado) {
    try {
      var r = await J.pedir('ia_preguntar', { id: b.id, pantalla: b.pantalla, sistema: b.sistema, pregunta: b.pregunta, pinAdmin: pin });
      quitarBorrador(b.id);
      J.aviso(r.duplicada && r.id !== b.id ? 'Esa pregunta ya estaba en espera.' : enClaude() ? 'En espera.' : 'En espera. La respuesta sale en Ideas, en Claude.');
      if (enClaude()) await traer(pin); else mio = null;
      return true;
    } catch (e) { if (!callado || !e.red) J.aviso(e.red ? 'Sin señal. Quedó guardada en el teléfono.' : e.message, 'err'); if (enClaude()) J.refrescar(); return false; }
  }
  async function mandarTodas(pin) { // si ya se puso el PIN, lo guardado sale solo al volver la señal
    if (enviando) return; enviando = true;
    try { for (var b of borradores()) if (!await mandar(b, pin, true)) break; } finally { enviando = false; }
  }
  addEventListener('online', function () { if (borradores().length) setTimeout(function () { J.siAdmin(mandarTodas); }, 1500); });

  /* ---------- en qué va ---------- */
  async function traer(pin) {
    try { mio = await J.pedir('ia_ver', { pinAdmin: pin }); } catch (e) { if (!mio) { J.aviso(e.message, 'err'); return; } }
    if (!enClaude()) return;
    J.refrescar(); clearTimeout(reloj);
    if (mio && mio.consultas.some(function (c) { return c.Estado === 'en espera' || c.Estado === 'trabajando'; })) reloj = setTimeout(function () { if (enClaude() && !document.hidden) J.siAdmin(traer); }, 20000);
  }
  J.estadoPregunta = function (c, minutos) {
    var dormido = minutos === null || minutos === undefined || minutos > (c.Estado === 'trabajando' ? 45 : 15); // mientras trabaja no avisa: una búsqueda se demora
    if (c.Estado === 'en espera') return dormido ? ESPERA_PC : 'En espera';
    if (c.Estado === 'trabajando') return dormido ? ESPERA_PC : 'Trabajando';
    return { 'por aprobar': 'Listo, por aprobar', aprobada: 'Listo', listo: 'Listo', 'falló': 'Falló' }[c.Estado] || c.Estado;
  };
  J.verRespuesta = function (c, extra) {
    return el('div', { class: 'nov' }, [el('div', { class: 'gris', text: [J.fecha(c.Fecha), nombre(c.Sistema) || c.Pantalla].filter(Boolean).join(', ') }), el('div', { class: 'titulo', style: 'margin-top:4px', text: c.Pregunta }), J.partes(c.Respuesta), J.fuentes(c.Enlaces),
      c['Basado en'] ? el('p', { class: 'gris', text: 'Basado en: ' + c['Basado en'] }) : null].concat(extra || []));
  };
  J.verHallazgo = function (x, extra) {
    return el('div', { class: 'nov' }, [el('div', { class: 'gris', text: [J.mayus(x.Tipo), nombre(x.Sistema), J.fecha(x.Fecha)].filter(Boolean).join(', ') }), el('p', { text: x['Qué vio'] }), el('p', {}, [el('b', { text: 'Qué hacer: ' }), x['Qué hacer']]),
      el('p', { class: 'gris', text: 'Basado en: ' + x['Basado en'] + '. Seguridad: ' + x.Seguridad + '.' })].concat(extra || []));
  };
  function tareaDe(titulo, porque, sistema) { return J.boton('Volver tarea', function () { J.nuevaTarea(sistema, null, { 'Título': titulo, 'Por qué': porque }); }, 'alt peq'); }
  function siguiente(c) { var m = String(c.Respuesta).match(/Para la próxima subida: (.*)/); return m ? m[1] : ''; }

  /** Pestaña Claude de Ideas. */
  J.pintarClaude = function (m) {
    var hal = J.t('Hallazgos').slice().reverse(), con = J.t('Consultas').slice().reverse(), sin = borradores(), ia = (J.datos && J.datos.ia) || {};
    m.appendChild(J.botonPreguntar('Ideas'));
    if (sin.length) m.appendChild(el('section', {}, [J.h2('Sin enviar')].concat(sin.map(function (b) {
      return el('div', { class: 'caja sol' }, [el('b', { text: b.pregunta }), el('div', { class: 'gris', text: 'Guardada en el teléfono, ' + J.fecha(b.fecha) }), el('div', { class: 'dos' }, [J.boton('Enviar', function () { J.conAdmin(function (pin) { mandar(b, pin); }); }, 'peq'), J.boton('Quitar', function () { if (confirm('¿Quitar esta pregunta?')) { quitarBorrador(b.id); J.repintar(); } }, 'alt peq')])]);
    }))));
    if (mio) {
      var vivas = mio.consultas.filter(function (c) { return c.Estado !== 'aprobada'; }).reverse();
      if (mio.aviso) m.appendChild(el('div', { class: 'caja sol', text: mio.aviso }));
      m.appendChild(el('section', {}, [J.h2('Tus preguntas')].concat(vivas.length ? vivas.map(function (c) {
        var e = J.estadoPregunta(c, mio.minutos);
        return el('div', { class: 'nov' }, [el('div', { class: 'gris', text: [J.fecha(c.Fecha), nombre(c.Sistema) || c.Pantalla].filter(Boolean).join(', ') }), el('div', { class: 'titulo', style: 'margin-top:4px', text: c.Pregunta }), el('p', { class: 'estado' + (c.Estado === 'falló' ? ' mal' : ''), text: e }),
          c.Respuesta && c.Estado !== 'por aprobar' ? el('p', { text: c.Respuesta }) : null, c.Estado === 'por aprobar' ? J.boton('Leer y decidir', J.porAprobar, 'peq') : null,
          c.Estado === 'falló' ? J.boton('Volver a intentar', function () { J.conAdmin(async function (pin) { try { await J.pedir('ia_preguntar', { reintentar: c.ID, pinAdmin: pin }); await traer(pin); } catch (x) { J.aviso(x.message, 'err'); } }); }, 'alt peq') : null]);
      }) : [el('p', { text: 'Ninguna en curso.' })])));
      m.appendChild(el('div', { class: 'gris', text: 'Hoy: ' + mio.hoy + ' de ' + mio.topes.preguntas + ' preguntas.' }));
    }
    m.appendChild(el('div', { class: 'dos' }, [J.boton('Por aprobar' + (ia.porAprobar ? ' (' + ia.porAprobar + ')' : ''), J.porAprobar, 'alt'),
      mio ? J.boton('Revisar todo ahora', function () { J.conAdmin(function (pin) { mandar({ id: 'con-' + J.uuid(), pantalla: 'Revisión', sistema: '', pregunta: 'Revisar todo ahora' }, pin); }); }, 'alt') : J.boton('Mis preguntas' + (ia.esperando ? ' (' + ia.esperando + ')' : ''), function () { J.conAdmin(traer); }, 'alt')]));
    m.appendChild(el('section', {}, [J.h2('Hallazgos')].concat(hal.length ? hal.map(function (x) { return J.verHallazgo(x, [tareaDe(x['Qué hacer'], x['Qué vio'], x.Sistema)]); }) : [el('p', { text: 'Todavía no hay ninguno aprobado.' })])));
    if (con.length) m.appendChild(el('section', {}, [J.h2('Respuestas')].concat(con.map(function (c) { return J.verRespuesta(c, [tareaDe(siguiente(c), c.Pregunta, c.Sistema)]); }))));
    if (!pedido) { pedido = true; J.siAdmin(traer); } // al entrar a la pestaña se vuelve a mirar
  };
  J.salirClaude = function () { clearTimeout(reloj); reloj = null; pedido = false; };

  /** Cuadro corto en la ficha de un sistema. */
  J.conclusion = function (id) {
    var c = J.t('Conclusiones').filter(function (x) { return x.Sistema === id; })[0];
    return c ? el('div', { class: 'caja' }, [J.partes(c.Texto), el('div', { class: 'gris', text: 'Según Claude, ' + J.fecha(c.Fecha) + (c['Basado en'] ? '. Basado en: ' + c['Basado en'] : '') })]) : null;
  };

  /* ---------- ajustes: topes y consumo ---------- */
  J.ajustesClaude = function () {
    J.conAdmin(async function (pin) {
      var r; try { r = await J.pedir('ia_ver', { pinAdmin: pin }); } catch (e) { J.aviso(e.message, 'err'); var a = J.$('ajMsg'); a.textContent = e.message; a.className = 'msg err'; return; }
      var a1 = J.campo('Revisiones automáticas por día', { inputmode: 'numeric' }, r.topes.revisiones), a2 = J.campo('Preguntas por día', { inputmode: 'numeric' }, r.topes.preguntas), total = 0;
      var h = J.hoja('Claude', [el('div', { class: 'gris', text: r.minutos === null ? 'El computador todavía no se ha conectado.' : r.minutos > 15 ? ESPERA_PC + '.' : 'El computador está respondiendo.' }), r.aviso ? el('div', { class: 'caja sol', text: r.aviso }) : null, el('div', { class: 'dos' }, [a1, a2]), el('div', { class: 'gris', text: 'Con 0 se apaga.' }),
        J.boton('Guardar', async function () { h.msg('Guardando…'); try { await J.pedir('ia_topes', { revisiones: a1.i.value, preguntas: a2.i.value, pinAdmin: pin }); h.msg('Guardado.', 'ok'); } catch (e) { h.msg(e.message, 'err'); } }),
        el('section', { style: 'margin-top:20px' }, [J.h2('Consumo de ' + J.MESES[+r.mes.slice(5) - 1])].concat(r.uso.map(function (u) {
          total += u.entrada + u.salida;
          return el('div', { class: 'fila' }, [el('span', { text: USOS[u.tipo] || J.mayus(u.tipo) }), el('span', { text: u.llamadas + (u.llamadas === 1 ? ' vez, ' : ' veces, ') + J.cifra(Math.ceil((u.entrada + u.salida) / 1000)) + ' mil tokens' })]);
        })).concat([el('p', { text: r.uso.length ? 'En total, ' + J.cifra(Math.ceil(total / 1000)) + ' mil tokens.' : 'Nada este mes.' })]))]);
    });
  };
})();
