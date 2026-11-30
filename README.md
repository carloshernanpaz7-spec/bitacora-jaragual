# Bitácora El Jaragual

App web instalable (PWA) para la bitácora de visitas de la finca El Jaragual. Funciona sin Claude: se dicta o se escribe la visita y la app la manda a una Bandeja en Google Sheets. Después, el computador de Carlos ordena los relatos con Claude Code y el Apps Script los escribe en la bitácora.

```
Celular (PWA)  ──POST text/plain──►  Apps Script (Code.gs)  ──►  Hoja "Bitácora El Jaragual"
   cola local IndexedDB                 único que escribe           Bandeja · Glosario · Palabras por confirmar · Uso
                                             ▲
Computador de Carlos ── cada 30 min ─────────┘  procesador/procesar.py → claude -p (una vez por tanda)
```

| Carpeta | Qué hay |
|---|---|
| `index.html`, `app.js`, `cola.js`, `sw.js`, `manifest.webmanifest`, `icons/` | La PWA (se publica en GitHub Pages) |
| `apps-script/` | `Code.gs` (backend), `Pruebas.gs` (pruebas automáticas), `appsscript.json` |
| `procesador/` | `procesar.py`, `instalar.ps1` / `desinstalar.ps1` (Programador de tareas de Windows), `test_procesar.py` |
| `pruebas/` | Página que corre las pruebas de Code.gs en el navegador |
| `GUIA-CARLOS.md` | Instalación y mantenimiento, paso a paso |
| `GUIA-PAPA.md` | Media página para leer en voz alta |

**Secretos:** el repositorio es público y no contiene la URL del Apps Script, ni el PIN, ni tokens ni claves. El PIN y la clave de la API están en las Propiedades del script. La URL y el PIN quedan en cada teléfono (IndexedDB) y en `%LOCALAPPDATA%\BitacoraJaragual\config.json`. El token de Claude Code está en el Administrador de credenciales de Windows.

## Decisiones verificadas (2026-11-29)

- **Dictado:** Web Speech API con `es-CO`. Funciona en Chrome para Android, también con la app instalada, y necesita internet. En iPhone no está disponible dentro de una app agregada a la pantalla de inicio ([WebKit 225298](https://bugs.webkit.org/show_bug.cgi?id=225298)): ahí la app oculta el botón y sugiere el micrófono del teclado. No se suben audios.
- **CORS:** todas las llamadas son POST con `Content-Type: text/plain`, que cuenta como petición simple y no lleva preflight. Apps Script no responde `OPTIONS`, pero su respuesta trae `Access-Control-Allow-Origin: *`.
- **`claude -p` con suscripción:** sin `--bare`, porque ese modo ignora el inicio de sesión de la suscripción. Usa el token de un año de `claude setup-token` (`CLAUDE_CODE_OAUTH_TOKEN`), `CLAUDE_CONFIG_DIR` aislado, `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1`, `--tools ""`, `--max-turns 1`, `--strict-mcp-config`, `--no-session-persistence` y sin `ANTHROPIC_API_KEY`. El uso cuenta contra los límites de la suscripción, que se comparten con claude.ai (ventana de 5 horas y límite semanal). Fuentes: [autenticación](https://code.claude.com/docs/en/authentication), [headless](https://code.claude.com/docs/en/headless), [legal](https://code.claude.com/docs/en/legal-and-compliance), [límites](https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan).
- **Envío en segundo plano:** Android usa Background Sync. iOS no lo tiene, así que allá la cola se envía al abrir la app o al volver la señal.

## Pruebas

```powershell
cd procesador; py -m unittest -v test_procesar      # procesador: 15 pruebas
```
Las pruebas de Code.gs (43) se corren con `ejecutarPruebas` en el editor de Apps Script o abriendo `/pruebas/` en la página publicada.
