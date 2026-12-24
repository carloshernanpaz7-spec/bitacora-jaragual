"""La única puerta por donde las revisiones, las preguntas y las novedades llaman a Claude.

Hoy usa la suscripción de Carlos, con Claude Code en su computador. Para pasar a una clave de API
basta con escribir _por_api y poner "motor": "api" en config.json. Está sin hacer a propósito: no se activa sola.
También guarda la pausa cuando se llega al límite del plan y limpia lo que no debe salir a internet.
"""
import json
import re

import procesar as P

LUGARES = r"el jaragual|jaragual|guacar[ií]|sonso|vereda \w+|corregimiento \w+|finca de \w+"
PERSONAS = ("Carlos", "Joan", "Johnny")
AVISO = {"limite": "Se llegó al límite del plan de Claude. Primero van los relatos; las revisiones y preguntas esperan y siguen solas.",
         "auth": "Hay que volver a iniciar sesión en Claude Code en el computador de Carlos. Las preguntas quedan guardadas."}


def _por_suscripcion(cfg, instrucciones, mensaje, web, pdf):
    extra = ("WebSearch,WebFetch", 60, 1500) if web else ()
    return P.correr_claude(cfg, P.leer_token(), instrucciones, mensaje, *extra, **({"pdf": pdf} if pdf else {}))


def _por_api(cfg, instrucciones, mensaje, web, pdf):
    raise RuntimeError("La clave de API no está activada")


MOTORES = {"suscripcion": _por_suscripcion, "api": _por_api}


def preguntar(cfg, tipo, instrucciones, mensaje, web=False, pdf=None):
    """Una llamada. Devuelve (estado, texto, detalle); estado: ok, auth, limite o fallo. La anota en la pestaña Uso."""
    salida = MOTORES[cfg.get("motor") or "suscripcion"](cfg, instrucciones, mensaje, web, pdf)
    estado, _, uso, detalle = P.interpretar_salida(*salida, [])
    texto = ""
    if estado == "ok":
        texto = json.loads(salida[0])["result"]
        P.quitar_pausa()
    elif estado in AVISO:
        P.poner_pausa(estado)
    try:
        P.llamar(cfg, "ia_uso", {"uso": dict(uso, tipo=tipo, resultado="ok" if estado == "ok" else detalle[:200])})
    except Exception as e:  # noqa: BLE001 — con un Apps Script anterior no hay dónde anotarlo
        if "desconocida" not in str(e):
            P.log("No se pudo anotar el consumo: %s" % e)
    return estado, texto, detalle


def objeto(texto):
    o = P.extraer_json(texto)
    if not isinstance(o, dict):
        raise ValueError("La respuesta no es un objeto JSON")
    return o


def sin_claves(texto, cfg=None):
    """Quita de lo que lee Claude cualquier enlace, coordenada, clave o el PIN, aunque alguien los haya escrito en un relato."""
    t = re.sub(r"(?:https?://|www\.)\S+", "[enlace]", str(texto))
    t = re.sub(r"[-+]?\d{1,3}[.,]\d{4,}\s*°?\s*[NSEWO]?\s*[,;/ ]\s*[-+]?\d{1,3}[.,]\d{4,}(?:\s*°?\s*[NSEWO]\b)?", "[coordenadas]", t)
    t = re.sub(r"\d{1,3}\s*°\s*\d{1,2}\s*['′’]\s*[\d.,]*\s*[\"″”]?\s*[NSEWO]\b", "[coordenadas]", t)
    t = re.sub(r"\b(?:sk-ant-|AKfyc|AIza)[\w-]{8,}", "[clave]", t)
    t = re.sub(r"\b[\w.+-]+@[\w-]+\.\w[\w.]*", "[correo]", t)
    for k in ("pin", "url"):
        v = str((cfg or {}).get(k) or "")
        if len(v) >= 4:
            t = re.sub(r"(?<!\w)" + re.escape(v) + r"(?!\w)", "[clave]", t)
    return t


def para_buscar(texto, cfg=None):
    """La pregunta que sale a internet: una frase sin personas, lugar, enlaces, números de registro ni claves. '' si no queda nada útil."""
    t = sin_claves(re.sub(r"\s+", " ", texto if isinstance(texto, str) else ""), cfg)
    t = re.sub(r"\[(?:enlace|coordenadas|clave|correo)\]|#\s*\d+(?:\.\d+)?|\b(?:%s|%s)\b" % ("|".join(PERSONAS), LUGARES), " ", t, flags=re.I)
    t = re.sub(r"\s+([,.;:?])", r"\1", re.sub(r"\s+", " ", t)).strip(" ,;:-")
    return t[:300] if len(re.findall(r"\w{3,}", t)) >= 3 else ""
