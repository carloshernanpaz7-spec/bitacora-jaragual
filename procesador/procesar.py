"""Procesador de la Bitácora El Jaragual (corre en el computador de Carlos).

Cada ejecución:
  1. Si no hay internet, termina.
  2. Pide al Apps Script los pendientes, el glosario y las respuestas nuevas.
  3. Si no hay pendientes, termina sin abrir Claude Code.
  4. Si los hay, corre `claude -p --output-format json` UNA vez con todos (hasta 10).
  5. Valida el JSON y envía los resultados al Apps Script.

Uso:
  pythonw procesar.py              ejecución normal (la que lanza la tarea programada)
  python  procesar.py --configurar guarda URL, PIN y el token de Claude Code
  python  procesar.py --probar     ejecución normal mostrando el registro en pantalla
  python  procesar.py --estado     muestra la configuración y las últimas líneas del registro

Solo usa la biblioteca estándar de Python.
"""
import ctypes
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from ctypes import wintypes

BASE = os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), "BitacoraJaragual")
CONFIG = os.path.join(BASE, "config.json")
REGISTRO = os.path.join(BASE, "registro.log")
INTENTOS = os.path.join(BASE, "intentos.json")
RESULTADOS_SIN_ENVIAR = os.path.join(BASE, "resultados-sin-enviar.json")
CLAUDE_CFG = os.path.join(BASE, "claude-config")  # configuración aislada: sin CLAUDE.md, skills, hooks ni MCP
VACIA = os.path.join(BASE, "vacia")               # carpeta de trabajo vacía
TRABAJO = os.path.join(BASE, "trabajo")           # instrucciones temporales
CREDENCIAL = "BitacoraJaragual/claude-token"
MAX_INTENTOS = 3
MODELO = "sonnet"
TIMEOUT_CLAUDE = 600
CONSOLA = False

PATRON_AUTH = re.compile(
    r"not logged in|please run /login|login expired|invalid api key|oauth token (has )?(been )?(revoked|expired)|"
    r"invalid authentication credentials|authentication_error|authentication_failed|reached its time limit|\b401\b",
    re.I,
)
PATRON_LIMITE = re.compile(r"usage limit|rate.?limit|\b429\b|limit reached|overloaded|\b529\b", re.I)


# ---------------------------------------------------------------- registro local
def log(texto):
    linea = time.strftime("%Y-%m-%d %H:%M:%S") + "  " + texto
    if CONSOLA:
        print(linea)
    try:
        os.makedirs(BASE, exist_ok=True)
        lineas = []
        if os.path.exists(REGISTRO):
            with open(REGISTRO, encoding="utf-8", errors="replace") as f:
                lineas = f.read().splitlines()[-999:]
        lineas.append(linea)
        with open(REGISTRO, "w", encoding="utf-8") as f:
            f.write("\n".join(lineas) + "\n")
    except OSError:
        pass


def leer_json(ruta, defecto):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def escribir_json(ruta, datos):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    tmp = ruta + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=1)
    os.replace(tmp, ruta)


# ---------------------------------------------------------------- Administrador de credenciales de Windows
class CREDENTIAL(ctypes.Structure):
    _fields_ = [
        ("Flags", wintypes.DWORD), ("Type", wintypes.DWORD), ("TargetName", wintypes.LPWSTR),
        ("Comment", wintypes.LPWSTR), ("LastWritten", wintypes.FILETIME), ("CredentialBlobSize", wintypes.DWORD),
        ("CredentialBlob", ctypes.POINTER(ctypes.c_ubyte)), ("Persist", wintypes.DWORD),
        ("AttributeCount", wintypes.DWORD), ("Attributes", ctypes.c_void_p), ("TargetAlias", wintypes.LPWSTR),
        ("UserName", wintypes.LPWSTR),
    ]


def guardar_token(token):
    blob = token.encode("utf-16-le")
    buf = (ctypes.c_ubyte * len(blob)).from_buffer_copy(blob)
    c = CREDENTIAL()
    c.Type = 1  # CRED_TYPE_GENERIC
    c.TargetName = CREDENCIAL
    c.CredentialBlobSize = len(blob)
    c.CredentialBlob = ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte))
    c.Persist = 2  # CRED_PERSIST_LOCAL_MACHINE (solo este usuario en este equipo)
    c.UserName = "claude-code"
    if not ctypes.windll.advapi32.CredWriteW(ctypes.byref(c), 0):
        raise OSError("No se pudo guardar el token en el Administrador de credenciales")


def leer_token():
    if os.name != "nt":
        return os.environ.get("BJ_CLAUDE_TOKEN", "")
    p = ctypes.POINTER(CREDENTIAL)()
    if not ctypes.windll.advapi32.CredReadW(CREDENCIAL, 1, 0, ctypes.byref(p)):
        return ""
    try:
        n = p.contents.CredentialBlobSize
        return bytes(p.contents.CredentialBlob[:n]).decode("utf-16-le")
    finally:
        ctypes.windll.advapi32.CredFree(p)


# ---------------------------------------------------------------- red
def hay_internet():
    for host in ("script.google.com", "api.anthropic.com"):
        try:
            socket.create_connection((host, 443), timeout=6).close()
            return True
        except OSError:
            continue
    return False


def llamar(cfg, accion, datos=None, timeout=60):
    cuerpo = {"accion": accion, "pin": cfg["pin"]}
    cuerpo.update(datos or {})
    req = urllib.request.Request(
        cfg["url"], data=json.dumps(cuerpo, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "text/plain;charset=utf-8"}, method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:  # urllib sigue la redirección de Apps Script
        texto = r.read().decode("utf-8")
    try:
        j = json.loads(texto)
    except ValueError:
        raise RuntimeError("El Apps Script no respondió JSON (¿URL equivocada o sin publicar?)")
    if not j.get("ok"):
        raise RuntimeError("Apps Script: " + str(j.get("error")))
    return j


# ---------------------------------------------------------------- lectura de la salida de Claude Code
def extraer_json(texto):
    """Primer objeto JSON de un texto (tolera ```json y texto alrededor)."""
    s = (texto or "").strip()
    for candidato in (s, re.sub(r"^```(?:json)?\s*|\s*```\s*$", "", s)):
        try:
            return json.loads(candidato)
        except ValueError:
            pass
    i, j = s.find("{"), s.rfind("}")
    if i >= 0 and j > i:
        try:
            return json.loads(s[i:j + 1])
        except ValueError:
            pass
    raise ValueError("La respuesta de la IA no es JSON legible")


def _texto(v):
    if isinstance(v, list):
        v = "\n".join(str(x).strip() for x in v if x is not None and str(x).strip())
    if v is None:
        return "—"
    v = str(v).strip()
    return v or "—"


def validar_resultado(o, id_):
    """Limpia un resultado; devuelve dict listo para el Apps Script o {'id', 'error'}."""
    if not isinstance(o, dict):
        return {"id": id_, "error": "Resultado con formato inválido"}
    r = {
        "id": id_,
        "hecho": _texto(o.get("hecho")),
        "compras": _texto(o.get("compras")),
        "cosecha": _texto(o.get("cosecha")),
        "observaciones": _texto(o.get("observaciones")),
        "dudas": [str(d) for d in (o.get("dudas") or []) if isinstance(d, (str, int, float)) and str(d).strip()],
        "correcciones": [
            {"original": str(c["original"]), "correcto": str(c["correcto"])}
            for c in (o.get("correcciones") or [])
            if isinstance(c, dict) and c.get("original") and c.get("correcto")
        ],
        "palabras_por_confirmar": [
            {"palabra": str(p["palabra"])[:80], "frase": str(p.get("frase") or "")[:400],
             "sugerencias": [str(s).strip() for s in (p.get("sugerencias") or []) if s and str(s).strip() not in ("—", "-", "")][:3]}
            for p in (o.get("palabras_por_confirmar") or [])
            if isinstance(p, dict) and p.get("palabra")
        ],
    }
    if all(r[k] == "—" for k in ("hecho", "compras", "cosecha", "observaciones")):
        return {"id": id_, "error": "La IA devolvió todos los campos vacíos"}
    return r


def interpretar_salida(stdout, stderr, codigo, ids):
    """Lee lo que imprimió `claude -p --output-format json`.

    Devuelve (estado, resultados, uso, mensaje):
      'ok'      -> resultados por cada id (con 'error' los que no se pudieron leer)
      'auth'    -> sesión vencida o sin iniciar: no se toca ningún registro
      'limite'  -> límite de uso o servicio saturado: se reintenta en la próxima ejecución
      'fallo'   -> otro error pasajero: cuenta un intento por registro
    """
    uso = {"tokensEntrada": "", "tokensSalida": "", "costo": ""}
    todo = (stdout or "") + "\n" + (stderr or "")
    try:
        sal = json.loads((stdout or "").strip())
    except ValueError:
        sal = None
    if not isinstance(sal, dict):
        if PATRON_AUTH.search(todo):
            return "auth", [], uso, "Sesión de Claude Code vencida o sin iniciar"
        if PATRON_LIMITE.search(todo):
            return "limite", [], uso, "Límite de uso de Claude alcanzado"
        return "fallo", [], uso, "Claude Code terminó con código %s sin JSON: %s" % (codigo, todo.strip()[:300])

    u = sal.get("usage") or {}
    try:
        uso["tokensEntrada"] = int(u.get("input_tokens") or 0) + int(u.get("cache_read_input_tokens") or 0) + int(u.get("cache_creation_input_tokens") or 0)
        uso["tokensSalida"] = int(u.get("output_tokens") or 0)
    except (TypeError, ValueError):
        pass
    if sal.get("total_cost_usd") is not None:
        uso["costo"] = round(float(sal.get("total_cost_usd") or 0), 5)

    if sal.get("credential_expires_at"):
        uso["vence"] = str(sal["credential_expires_at"])

    texto = sal.get("result")
    if sal.get("is_error") or codigo != 0 or not isinstance(texto, str):
        detalle = str(texto or sal.get("subtype") or "")
        if sal.get("api_error_status") in (401, 403) or sal.get("api_error_type") == "authentication_error" \
                or PATRON_AUTH.search(detalle) or PATRON_AUTH.search(todo):
            return "auth", [], uso, "Sesión de Claude Code vencida o sin iniciar"
        if sal.get("api_error_status") in (429, 529) or PATRON_LIMITE.search(detalle):
            return "limite", [], uso, "Límite de uso de Claude alcanzado"
        return "fallo", [], uso, "Claude Code devolvió error: " + detalle[:300]

    try:
        o = extraer_json(texto)
    except ValueError:
        return "ok", [{"id": i, "error": "JSON ilegible de la IA"} for i in ids], uso, "JSON ilegible"
    lista = o if isinstance(o, list) else (o.get("resultados") if isinstance(o, dict) else None)
    if not isinstance(lista, list):
        return "ok", [{"id": i, "error": "La IA no devolvió la lista de resultados"} for i in ids], uso, "Sin lista"
    por_id = {str(r.get("id")): r for r in lista if isinstance(r, dict) and r.get("id")}
    resultados = [validar_resultado(por_id[i], i) if i in por_id else {"id": i, "error": "La IA no devolvió este registro"} for i in ids]
    return "ok", resultados, uso, ""


# ---------------------------------------------------------------- Claude Code
def entorno_claude(token):
    env = dict(os.environ)
    for k in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "ANTHROPIC_MODEL",
              "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"):
        env.pop(k, None)  # una clave de API suelta ganaría a la suscripción en modo -p
    env.update({
        "CLAUDE_CONFIG_DIR": CLAUDE_CFG,
        "CLAUDE_CODE_OAUTH_TOKEN": token,
        "CLAUDE_CODE_DISABLE_CLAUDE_MDS": "1",
        "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
        "DISABLE_AUTOUPDATER": "1",
        "CLAUDE_CODE_MAX_OUTPUT_TOKENS": "12000",
    })
    return env


def correr_claude(cfg, token, instrucciones, mensaje):
    for d in (CLAUDE_CFG, VACIA, TRABAJO):
        os.makedirs(d, exist_ok=True)
    ruta_sys = os.path.join(TRABAJO, "instrucciones.txt")
    with open(ruta_sys, "w", encoding="utf-8") as f:
        f.write(instrucciones)
    args = [cfg["claude"], "-p", "--output-format", "json", "--max-turns", "1", "--model", MODELO,
            "--tools", "", "--strict-mcp-config", "--no-session-persistence",
            "--system-prompt-file", ruta_sys]
    flags = 0x08000000 if os.name == "nt" else 0  # CREATE_NO_WINDOW
    try:
        p = subprocess.run(args, input=mensaje, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           cwd=VACIA, env=entorno_claude(token), timeout=TIMEOUT_CLAUDE, creationflags=flags)
        return p.stdout, p.stderr, p.returncode
    except subprocess.TimeoutExpired:
        return "", "Tiempo agotado (%s s)" % TIMEOUT_CLAUDE, -1
    except FileNotFoundError:
        return "", "No encuentro Claude Code en " + cfg["claude"], -2
    finally:
        try:
            os.remove(ruta_sys)
        except OSError:
            pass


def comprobar_sesion(cfg, token):
    out, err, code = correr_claude(cfg, token, "Responde solo con la palabra: listo", "¿Funciona?")
    estado, _, _, _ = interpretar_salida(out, err, code, [])
    return estado == "ok" or (code == 0 and "listo" in (out or "").lower())


# ---------------------------------------------------------------- ejecución
def reportar_estado(cfg, estado, mensaje):
    try:
        llamar(cfg, "estado", {"estado": estado, "mensaje": mensaje})
    except Exception as e:  # noqa: BLE001
        log("No se pudo reportar el estado '%s': %s" % (estado, e))


def enviar_resultados(cfg, resultados, uso):
    escribir_json(RESULTADOS_SIN_ENVIAR, {"resultados": resultados, "uso": uso})  # por si se cae la red ahora
    r = llamar(cfg, "resultados", {"resultados": resultados, "uso": uso}, timeout=120)
    os.remove(RESULTADOS_SIN_ENVIAR)
    return r


def ejecutar():
    cfg = leer_json(CONFIG, None)
    if not cfg or not cfg.get("url") or not cfg.get("pin"):
        log("Falta configurar: corre  python procesar.py --configurar")
        return 2
    if not hay_internet():
        log("Sin internet; termino.")
        return 0

    # resultados de una ejecución anterior que no alcanzaron a enviarse (el Apps Script ignora los ya escritos)
    viejos = leer_json(RESULTADOS_SIN_ENVIAR, None)
    if viejos:
        try:
            r = enviar_resultados(cfg, viejos["resultados"], viejos.get("uso") or {})
            log("Reenviados resultados anteriores: %d escritos." % len(r.get("escritos", [])))
        except Exception as e:  # noqa: BLE001
            log("Aún no se pueden reenviar resultados anteriores: %s" % e)
            return 1

    try:
        datos = llamar(cfg, "pendientes")
    except Exception as e:  # noqa: BLE001
        log("No se pudo leer la bandeja: %s" % e)
        return 1
    pendientes = datos.get("pendientes") or []
    token = leer_token()

    if not pendientes:
        if (datos.get("procesador") or {}).get("estado") == "detenido" and token:
            if comprobar_sesion(cfg, token):
                reportar_estado(cfg, "ok", "")
                log("Sin pendientes. La sesión de Claude Code volvió a funcionar: estado ok.")
                return 0
        log("Sin pendientes.")
        return 0

    if not token:
        log("No hay token de Claude Code guardado.")
        reportar_estado(cfg, "detenido", "")
        return 3

    ids = [p["id"] for p in pendientes]
    log("Procesando %d relato(s): %s" % (len(ids), ", ".join(ids)))
    out, err, code = correr_claude(cfg, token, datos["instrucciones"], datos["mensaje"])
    estado, resultados, uso, mensaje = interpretar_salida(out, err, code, ids)
    uso["modo"] = "computador"

    if estado == "auth":
        log("DETENIDO: " + mensaje)
        reportar_estado(cfg, "detenido", mensaje)
        return 3
    if estado == "limite":
        log("Límite de uso: se reintenta en la próxima ejecución.")
        reportar_estado(cfg, "error", "Límite de uso de Claude alcanzado; se reintenta solo.")
        return 1
    if estado == "fallo":
        intentos = leer_json(INTENTOS, {})
        agotados = []
        for i in ids:
            intentos[i] = intentos.get(i, 0) + 1
            if intentos[i] >= MAX_INTENTOS:
                agotados.append(i)
        log("Fallo pasajero (%s). Intentos: %s" % (mensaje, {i: intentos[i] for i in ids}))
        if not agotados:
            escribir_json(INTENTOS, intentos)
            return 1
        resultados = [{"id": i, "error": "Falló %d veces: %s" % (MAX_INTENTOS, mensaje[:200])} for i in agotados]
        for i in agotados:
            intentos.pop(i, None)
        escribir_json(INTENTOS, intentos)

    try:
        r = enviar_resultados(cfg, resultados, uso)
    except Exception as e:  # noqa: BLE001
        log("No se pudieron enviar los resultados (quedan guardados para la próxima): %s" % e)
        return 1
    intentos = leer_json(INTENTOS, {})
    for x in resultados:
        intentos.pop(x["id"], None)
    escribir_json(INTENTOS, intentos)
    log("Escritos: %s · Errores: %s · Omitidos: %s · Tokens: %s/%s" % (
        [x["visita"] for x in r.get("escritos", [])], len(r.get("errores", [])), len(r.get("omitidos", [])),
        uso.get("tokensEntrada"), uso.get("tokensSalida")))
    dias = dias_para_vencer(uso.get("vence"))
    if dias is not None and dias <= 14:
        reportar_estado(cfg, "error", "El token de Claude Code vence en %d días: Carlos debe renovarlo (claude setup-token)." % max(dias, 0))
    return 0


def dias_para_vencer(iso):
    """Días que faltan para que venza la credencial ('2026-12-27T06:36:58.578Z')."""
    if not iso:
        return None
    try:
        t = time.mktime(time.strptime(iso[:19], "%Y-%m-%dT%H:%M:%S")) - time.timezone
        return int((t - time.time()) // 86400)
    except (ValueError, OverflowError):
        return None


def configurar():
    os.makedirs(BASE, exist_ok=True)
    cfg = leer_json(CONFIG, {}) or {}
    print("Configuración del procesador de la Bitácora El Jaragual\n")
    url = input("URL del Apps Script (termina en /exec) [%s]: " % (cfg.get("url") or "")).strip() or cfg.get("url", "")
    import getpass
    pin = getpass.getpass("PIN (no se ve al escribir; Enter para dejar el actual): ").strip() or cfg.get("pin", "")
    claude = shutil.which("claude") or cfg.get("claude") or os.path.join(os.path.expanduser("~"), ".local", "bin", "claude.exe")
    print("Claude Code: " + claude)
    print("\nPega el token de `claude setup-token` (empieza por sk-ant-oat…). Enter para dejar el actual.")
    token = getpass.getpass("Token: ").strip()
    if token:
        guardar_token(token)
        print("Token guardado en el Administrador de credenciales de Windows.")
    escribir_json(CONFIG, {"url": url, "pin": pin, "claude": claude})
    print("\nProbando la conexión con el Apps Script…")
    try:
        d = llamar({"url": url, "pin": pin}, "leer")
        print("Conexión correcta. Estado del procesador en la hoja: %s" % d.get("procesador", {}).get("estado"))
    except Exception as e:  # noqa: BLE001
        print("No funcionó: %s" % e)
    if leer_token():
        print("Probando la sesión de Claude Code (una llamada mínima)…")
        print("Sesión correcta." if comprobar_sesion({"claude": claude}, leer_token()) else "La sesión NO funciona: revisa el token.")


def estado():
    cfg = leer_json(CONFIG, {}) or {}
    print("Carpeta:        " + BASE)
    print("Apps Script:    " + (cfg.get("url") or "(sin configurar)"))
    print("PIN guardado:   " + ("sí" if cfg.get("pin") else "no"))
    print("Claude Code:    " + (cfg.get("claude") or "(sin configurar)"))
    print("Token guardado: " + ("sí" if leer_token() else "no"))
    print("Sin enviar:     " + ("sí, hay resultados guardados" if os.path.exists(RESULTADOS_SIN_ENVIAR) else "nada"))
    print("\nÚltimas líneas del registro (%s):" % REGISTRO)
    if os.path.exists(REGISTRO):
        with open(REGISTRO, encoding="utf-8", errors="replace") as f:
            print("\n".join(f.read().splitlines()[-25:]))


def con_candado(f):
    """Evita dos ejecuciones a la vez (tarea programada + ejecución manual)."""
    os.makedirs(BASE, exist_ok=True)
    ruta = os.path.join(BASE, "procesar.lock")
    import msvcrt
    fh = open(ruta, "a+")
    try:
        msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError:
        log("Ya hay otra ejecución en curso; termino.")
        fh.close()
        return 0
    try:
        return f()
    finally:
        try:
            msvcrt.locking(fh.fileno(), msvcrt.LK_UNLCK, 1)
        except OSError:
            pass
        fh.close()


def main(argv):
    global CONSOLA
    if "--configurar" in argv:
        configurar()
        return 0
    if "--estado" in argv:
        estado()
        return 0
    CONSOLA = "--probar" in argv and sys.stdout is not None
    try:
        return con_candado(ejecutar)
    except Exception as e:  # noqa: BLE001 — nunca dejar la tarea colgada
        log("Error inesperado: %r" % e)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
