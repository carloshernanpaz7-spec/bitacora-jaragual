"""Pruebas de la lectura del JSON del procesador.  Correr:  py -m unittest -v test_procesar"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import procesar as P  # noqa: E402

IDS = ["id-aaaa-0001", "id-bbbb-0002"]


def salida(result, **extra):
    """Imita la salida real de `claude -p --output-format json` (forma verificada el 2026-11-29)."""
    o = {"type": "result", "subtype": "success", "is_error": False, "num_turns": 1, "result": result,
         "total_cost_usd": 0.0123, "usage": {"input_tokens": 10, "cache_creation_input_tokens": 700,
                                             "cache_read_input_tokens": 0, "output_tokens": 300},
         "credential_expires_at": "2026-12-27T06:36:58.578Z"}
    o.update(extra)
    return json.dumps(o)


BUENO = {"resultados": [
    {"id": IDS[0], "hecho": "Se volteó la cerdaza.", "compras": "—", "cosecha": ["4 manos de banano", "1 mano de plátano"],
     "observaciones": "", "correcciones": [{"original": "sardinaza", "correcto": "cerdaza"}], "dudas": [],
     "palabras_por_confirmar": [{"palabra": "chumbimba", "frase": "la chumbimba", "sugerencias": ["a", "b", "c", "d"]}]},
    {"id": IDS[1], "hecho": "Se guadañó el sector 2.", "compras": "gasolina", "cosecha": "—", "observaciones": "—"},
]}


class LecturaJSON(unittest.TestCase):
    def test_salida_correcta(self):
        estado, res, uso, _ = P.interpretar_salida(salida(json.dumps(BUENO)), "", 0, IDS)
        self.assertEqual(estado, "ok")
        self.assertEqual([r["id"] for r in res], IDS)
        self.assertEqual(res[0]["cosecha"], "4 manos de banano\n1 mano de plátano")
        self.assertEqual(res[0]["observaciones"], "—")
        self.assertEqual(res[0]["correcciones"], [{"original": "sardinaza", "correcto": "cerdaza"}])
        self.assertEqual(len(res[0]["palabras_por_confirmar"][0]["sugerencias"]), 3)
        self.assertEqual(uso["tokensEntrada"], 710)
        self.assertEqual(uso["tokensSalida"], 300)
        self.assertEqual(uso["costo"], 0.0123)

    def test_json_dentro_de_bloque_de_codigo(self):
        estado, res, _, _ = P.interpretar_salida(salida("```json\n" + json.dumps(BUENO) + "\n```"), "", 0, IDS)
        self.assertEqual(estado, "ok")
        self.assertNotIn("error", res[0])

    def test_json_con_texto_alrededor(self):
        estado, res, _, _ = P.interpretar_salida(salida("Aquí está:\n" + json.dumps(BUENO) + "\nListo."), "", 0, IDS)
        self.assertNotIn("error", res[1])

    def test_json_ilegible_marca_error_sin_reintentar(self):
        estado, res, _, _ = P.interpretar_salida(salida("No pude ordenar {esto"), "", 0, IDS)
        self.assertEqual(estado, "ok")  # 'ok' = se envía al Apps Script, que los marca como error
        self.assertEqual([r["error"] for r in res], ["JSON ilegible de la IA"] * 2)

    def test_falta_un_registro(self):
        solo_uno = {"resultados": [BUENO["resultados"][0]]}
        _, res, _, _ = P.interpretar_salida(salida(json.dumps(solo_uno)), "", 0, IDS)
        self.assertEqual(res[1], {"id": IDS[1], "error": "La IA no devolvió este registro"})

    def test_id_inventado_se_ignora(self):
        raro = {"resultados": [dict(BUENO["resultados"][0], id="otro")]}
        _, res, _, _ = P.interpretar_salida(salida(json.dumps(raro)), "", 0, IDS[:1])
        self.assertIn("error", res[0])

    def test_campos_todos_vacios(self):
        vacio = {"resultados": [{"id": IDS[0], "hecho": "", "compras": "—"}]}
        _, res, _, _ = P.interpretar_salida(salida(json.dumps(vacio)), "", 0, IDS[:1])
        self.assertEqual(res[0]["error"], "La IA devolvió todos los campos vacíos")

    def test_lista_suelta_en_vez_de_objeto(self):
        _, res, _, _ = P.interpretar_salida(salida(json.dumps(BUENO["resultados"])), "", 0, IDS)
        self.assertNotIn("error", res[0])


class Autenticacion(unittest.TestCase):
    def test_token_invalido_401(self):  # salida real con un token falso
        s = salida("Failed to authenticate. API Error: 401 OAuth access token is invalid.", is_error=True,
                   api_error_status=401, api_error_type="authentication_error")
        self.assertEqual(P.interpretar_salida(s, "", 1, IDS)[0], "auth")

    def test_sin_sesion(self):  # salida real sin credenciales
        s = salida("Not logged in · Please run /login", is_error=True, api_error_status=None)
        self.assertEqual(P.interpretar_salida(s, "", 1, IDS)[0], "auth")

    def test_sesion_vencida_texto_plano(self):
        self.assertEqual(P.interpretar_salida("Login expired · Please run /login", "", 1, IDS)[0], "auth")

    def test_limite_de_uso(self):
        s = salida("Claude usage limit reached. Your limit will reset at 5pm", is_error=True, api_error_status=429)
        self.assertEqual(P.interpretar_salida(s, "", 1, IDS)[0], "limite")

    def test_fallo_pasajero(self):
        self.assertEqual(P.interpretar_salida("", "Tiempo agotado (600 s)", -1, IDS)[0], "fallo")

    def test_aviso_de_vencimiento(self):
        _, _, uso, _ = P.interpretar_salida(salida(json.dumps(BUENO)), "", 0, IDS)
        self.assertEqual(uso["vence"], "2026-12-27T06:36:58.578Z")
        self.assertIsInstance(P.dias_para_vencer(uso["vence"]), int)


class Entorno(unittest.TestCase):
    def test_quita_clave_de_api_y_aisla_configuracion(self):
        os.environ["ANTHROPIC_API_KEY"] = "sk-prueba"
        env = P.entorno_claude("tok")
        self.assertNotIn("ANTHROPIC_API_KEY", env)
        self.assertEqual(env["CLAUDE_CODE_OAUTH_TOKEN"], "tok")
        self.assertEqual(env["CLAUDE_CODE_DISABLE_CLAUDE_MDS"], "1")
        self.assertTrue(env["CLAUDE_CONFIG_DIR"].endswith("claude-config"))
        del os.environ["ANTHROPIC_API_KEY"]


if __name__ == "__main__":
    unittest.main()
