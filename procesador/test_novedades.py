"""Pruebas de las novedades y de lo nuevo del procesador.  Correr:  py -m unittest discover -p "test_*.py" """
import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import novedades as N  # noqa: E402
import procesar as P  # noqa: E402


def nov(**x):
    return dict({"titulo": "T", "enlace": "https://www.cenicafe.org/a", "fecha": "2026-12-01", "origen": "Cenicafé", "tipo": "Estudio revisado", "resumen": "R", "en_la_finca": "F"}, **x)


def cli(**x):
    return dict({"mes": "2027-01", "titular": "Muy seco", "lluvia_min": -30, "lluvia_max": -90, "temperatura": "+2 °C", "recomendaciones": ["a", 3, "", "b"],
                 "fuente": "IDEAM", "enlace": "https://www.ideam.gov.co/x", "fecha_informe": "2026-12-17"}, **x)


def val(o, **k):
    return N.validar(json.dumps(o), abre=k.pop("abre", lambda u: True), **k)


def sobre(o):
    return json.dumps({"type": "result", "is_error": False, "result": json.dumps(o), "usage": {}})


class Validar(unittest.TestCase):
    def test_maximo_tres(self):
        self.assertEqual(len(val({"novedades": [nov(enlace="https://fao.org/%d" % i) for i in range(6)]})[0]), 3)

    def test_fuentes(self):
        for u in ("http://cenicafe.org/a", "https://cenicafe.org.malo.com/a", "https://tienda.com/a", "https://127.0.0.1/a", "https://u:p@fao.org/", "https://fao.org:8443/a", "javascript:alert(1)", 'https://fao.org/"><b>'):
            self.assertEqual(val({"novedades": [nov(enlace=u)]})[0], [], u)
        self.assertEqual(len(val({"novedades": [nov(enlace="https://revistas.unal.edu.co/a")]})[0]), 1)

    def test_enlace_que_no_abre_repetida_e_incompleta(self):
        self.assertEqual(val({"novedades": [nov()]}, abre=lambda u: False)[0], [])
        self.assertEqual(val({"novedades": [nov()]}, vistos=[nov()["enlace"]])[0], [])
        self.assertEqual(val({"novedades": [nov(en_la_finca="")]})[0], [])

    def test_clima(self):
        hoy = N.datetime.date(2026, 12, 24)
        v = lambda x: N.validar_clima(json.dumps({"clima": [x]}), hoy)  # noqa: E731
        c = v(cli(enlace="https://malo.com"))[0]
        self.assertEqual((c["lluvia_min"], c["lluvia_max"], c["recomendaciones"], c["enlace"]), (-90, -30, ["a", "3", "b"], N.INFORME_IDEAM))
        for x in (dict(mes="enero"), dict(titular=""), dict(fecha_informe="ayer"), dict(fecha_informe="2026-01-21")):
            self.assertEqual(v(cli(**x)), [])
        self.assertIsNone(v(cli(lluvia_min=None))[0]["lluvia_min"])

    def test_corta_en_frase(self):
        self.assertEqual(N._frases("Una. Dos. " + "x" * 700, 700), "Una. Dos.")
        self.assertEqual(N._frases("corto", 700), "corto")
        self.assertLessEqual(len(N._frases("palabra " * 200, 700)), 700)

    def test_basura(self):
        self.assertEqual(val({"novedades": "x"}), ([], []))
        for f in (N.validar, lambda t: N.validar_clima(t, None)):
            with self.assertRaises(ValueError):
                f("no hay nada")

    def test_red_de_la_casa(self):
        self.assertFalse(N._publico("127.0.0.1"))
        self.assertFalse(N._publico("192.168.1.1"))

    def test_una_por_semana(self):
        h = 3600
        self.assertTrue(N.toca({}, 1e9))
        self.assertFalse(N.toca({"ultima_bien": 1e9 - 3 * 24 * h}, 1e9))
        self.assertFalse(N.toca({"ultimo_intento": 1e9 - 5 * h}, 1e9))
        self.assertTrue(N.toca({"ultima_bien": 1e9 - 7 * 24 * h, "ultimo_intento": 1e9 - 24 * h}, 1e9))


class Relatos(unittest.TestCase):
    def test_cosechas_y_medidas(self):
        r = P.validar_resultado({"hecho": "x", "cosechas": [{"cultivo": "Limón", "cantidad": 4, "unidad": "manos", "dudoso": True}, {"cultivo": ""}, "x"],
                                 "medidas": [{"medida": "Temperatura", "valor": 31, "sistema": None}, {"medida": "pH"}]}, "a")
        self.assertEqual(r["cosechas"], [{"cultivo": "Limón", "cantidad": "4", "unidad": "manos", "dudoso": True}])
        self.assertEqual(r["medidas"], [{"sistema": "", "medida": "Temperatura", "valor": "31", "unidad": "", "punto": "", "dudoso": False}])
        self.assertEqual(P.validar_resultado({"hecho": "x"}, "a")["cosechas"], [])

    def test_directas(self):
        s = sobre({"resultados": [], "directas": [{"id": "bit-1", "cosechas": [{"cultivo": "Café"}]}, {"id": "otra"}]})
        self.assertEqual([x["id"] for x in P.leer_directas(s, ["bit-1", "bit-2"])], ["bit-1"])
        self.assertEqual(P.leer_directas("basura", ["a"]), [])


class Servidor(BaseHTTPRequestHandler):
    respuestas, recibido = {}, []

    def do_POST(self):
        d = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        Servidor.recibido.append(d)
        b = json.dumps(Servidor.respuestas.get(d["accion"], {"ok": False, "error": "Acción desconocida: " + d["accion"]})).encode()
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b)

    def log_message(self, *a):
        pass


class DePuntaAPunta(unittest.TestCase):
    """Con un Apps Script de mentira y sin llamar a la IA."""

    def setUp(self):
        self.s = HTTPServer(("127.0.0.1", 0), Servidor)
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
        self.d = tempfile.TemporaryDirectory()
        r = lambda n: os.path.join(self.d.name, n)  # noqa: E731
        Servidor.recibido, Servidor.respuestas = [], {}
        self.salida, self.pedido = sobre({"resultados": []}), []

        def claude(cfg, token, ins, men, *a, **k):
            self.pedido.append((ins, men, a, k))
            return (sobre({"clima": [cli(fecha_informe=N.datetime.date.today().isoformat())]}) if k.get("pdf") else self.salida), "", 0
        self.p = [mock.patch.multiple(P, BASE=self.d.name, CONFIG=r("c.json"), REGISTRO=r("r.log"), INTENTOS=r("i.json"), RESULTADOS_SIN_ENVIAR=r("s.json"),
                                      leer_token=lambda: "t", hay_internet=lambda: True, correr_claude=claude), mock.patch.object(N, "ESTADO", r("n.json"))]
        [x.start() for x in self.p]
        P.escribir_json(P.CONFIG, {"url": "http://127.0.0.1:%d" % self.s.server_port, "pin": "PINSECRETO", "claude": "x"})

    def tearDown(self):
        [x.stop() for x in self.p]
        self.s.shutdown()
        self.s.server_close()
        self.d.cleanup()

    def enviado(self, accion):
        return [d for d in Servidor.recibido if d["accion"] == accion]

    def test_directa_una_sola_llamada(self):
        Servidor.respuestas = {"pendientes": {"ok": True, "pendientes": [], "directas": ["bit-1"], "mensajeDirectas": " FILAS", "mensaje": "", "instrucciones": "I"}, "resultados": {"ok": True}}
        self.salida = sobre({"resultados": [], "directas": [{"id": "bit-1", "cosechas": [{"cultivo": "Café", "cantidad": "2"}], "medidas": []}]})
        self.assertEqual(P.ejecutar(), 0)
        self.assertEqual(len(self.pedido), 1)
        self.assertEqual(self.enviado("resultados")[0]["directas"][0]["cosechas"][0]["cultivo"], "Café")

    def test_directa_que_nunca_vuelve(self):
        Servidor.respuestas = {"pendientes": {"ok": True, "pendientes": [], "directas": ["bit-1"], "mensaje": "", "instrucciones": "I"}, "resultados": {"ok": True}}
        for _ in range(3):
            P.ejecutar()
        self.assertEqual([len(x["directas"]) for x in self.enviado("resultados")], [0, 0, 1])
        self.assertIn("error", self.enviado("resultados")[2]["directas"][0])

    def test_apps_script_anterior(self):
        Servidor.respuestas = {"pendientes": {"ok": True, "pendientes": [], "instrucciones": "I", "mensaje": ""}}
        self.assertEqual(P.ejecutar(), 0)
        self.assertEqual(self.pedido, [])

    def test_llenado_pregunta(self):
        Servidor.respuestas = {"llenado": {"ok": True, "filas": [{"id": "bit-1", "visita": "#2.1", "fecha": "2026-12-12", "registra": "Carlos"}], "instrucciones": "I", "mensaje": "M"}, "extraidos": {"ok": True, "directas": {"hechas": 1}}}
        self.salida = sobre({"resultados": [], "directas": [{"id": "bit-1", "medidas": [{"medida": "Temperatura", "valor": "31", "unidad": "°C", "sistema": "Compost", "punto": "arriba"}]}]})
        with mock.patch("builtins.print"):
            P.llenado(lambda _: "n")
            self.assertEqual(self.enviado("extraidos"), [])
            P.llenado(lambda _: "s")
        self.assertEqual(self.enviado("extraidos")[0]["directas"][0]["medidas"][0]["valor"], "31")

    def test_novedades(self):
        Servidor.respuestas = {"datos": {"ok": True, "Sistemas": [{"Nombre": "Compost"}], "Cultivos": [{"Nombre": "Café"}]}, "novedades_subir": {"ok": True, "novedades": 1, "clima": 1}}
        self.salida = sobre({"novedades": [nov()]})
        with mock.patch.object(N, "validar", lambda t, v: N_validar(t, v, lambda u: True)), mock.patch.object(N, "informe", lambda: b"%PDF-1"):
            self.assertEqual(N.ejecutar(), 0)
            self.assertEqual(N.ejecutar(), 0)  # la misma semana no vuelve a buscar
        self.assertEqual(len(self.pedido), 2)
        for ins, men, _, _ in self.pedido:
            self.assertNotIn("PINSECRETO", ins + men)
            self.assertNotIn("127.0.0.1", ins + men)
        self.assertEqual((self.pedido[0][2], self.pedido[1][2][0]), ((), "WebSearch,WebFetch"))  # el PDF va sin herramientas
        e = self.enviado("novedades_subir")[0]
        self.assertEqual((len(e["novedades"]), len(e["clima"])), (1, 1))

    def test_novedades_con_apps_script_anterior(self):
        self.assertEqual(N.ejecutar(), 1)
        self.assertEqual(self.pedido, [])


N_validar = N.validar

if __name__ == "__main__":
    unittest.main()
