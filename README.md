# El Jaragual

Página de la finca El Jaragual: bitácora, sistemas, compost, cultivos, sectores, clima, sensores, fotos, tareas y metas. Es una app web instalable (PWA), sin frameworks ni compilación, y abre sin señal. En la bitácora se dicta o se escribe la visita y la app la manda a una Bandeja en Google Sheets. Después, el computador de Carlos ordena los relatos con Claude Code y el Apps Script los escribe en la bitácora.

```
Celular (PWA)  ──POST text/plain──►  Apps Script (Code.gs)  ──►  Hoja "Bitácora El Jaragual"
   cola local IndexedDB                 único que escribe           Bandeja · Glosario · Sistemas · Mediciones…
                                             ▲
Computador de Carlos ── cada 30 min ─────────┘  procesador/procesar.py → claude -p (una vez por tanda)
```

| Carpeta | Qué hay |
|---|---|
| `index.html`, `estilo.css`, `sw.js`, `manifest.webmanifest`, `icons/` | Armazón de la página (se publica en GitHub Pages) |
| `js/nucleo.js`, `js/cola.js` | Navegación por `#/ruta`, datos guardados, componentes y cola sin señal |
| `js/bitacora.js` | La bitácora: dictado, registros, palabras por confirmar, glosario y ajustes |
| `js/` (los demás) | Un archivo por pantalla; `tipos.js` tiene los tipos de sistema, `csv.js` lee archivos de sensores y `arduino.js` arma los programas |
| `apps-script/` | `Code.gs` (lo único que escribe en la hoja y en Drive), `Pruebas.gs`, `appsscript.json` |
| `procesador/` | `procesar.py` (relatos), `novedades.py` (semanal), `revision.py` (revisión diaria y preguntas), `claude_ia.py` (lo único que llama a Claude), instalador de Windows y pruebas |
| `pruebas/` | `index.html` corre las pruebas; `app.html` abre la app con una hoja simulada; `recorrido.js` revisa pantallas y flujos |
| `GUIA-CARLOS.md` | Instalación y mantenimiento, paso a paso |
| `GUIA-PAPA.md` | Media página para leer en voz alta |

**Secretos:** el repositorio es público y no contiene la URL del Apps Script, ni el PIN, ni tokens ni claves. El PIN, el `PIN_ADMIN`, las coordenadas, los ID de Drive y la clave de la API están en las Propiedades del script. La URL y el PIN quedan en cada teléfono (IndexedDB) y en `%LOCALAPPDATA%\BitacoraJaragual\config.json`. El token de Claude Code está en el Administrador de credenciales de Windows.

## Decisiones verificadas (2026-11-29)

- **Dictado:** Web Speech API con `es-CO`. Funciona en Chrome para Android, también con la app instalada, y necesita internet. En iPhone no está disponible dentro de una app agregada a la pantalla de inicio ([WebKit 225298](https://bugs.webkit.org/show_bug.cgi?id=225298)): ahí la app oculta el botón y sugiere el micrófono del teclado. No se suben audios.
- **CORS:** todas las llamadas son POST con `Content-Type: text/plain`, que cuenta como petición simple y no lleva preflight. Apps Script no responde `OPTIONS`, pero su respuesta trae `Access-Control-Allow-Origin: *`.
- **`claude -p` con suscripción:** sin `--bare`, porque ese modo ignora el inicio de sesión de la suscripción. Usa el token de un año de `claude setup-token` (`CLAUDE_CODE_OAUTH_TOKEN`), `CLAUDE_CONFIG_DIR` aislado, `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1`, `--tools ""`, `--max-turns 1`, `--strict-mcp-config`, `--no-session-persistence` y sin `ANTHROPIC_API_KEY`. El uso cuenta contra los límites de la suscripción, que se comparten con claude.ai (ventana de 5 horas y límite semanal). Fuentes: [autenticación](https://code.claude.com/docs/en/authentication), [headless](https://code.claude.com/docs/en/headless), [legal](https://code.claude.com/docs/en/legal-and-compliance), [límites](https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan).
- **Envío en segundo plano:** Android usa Background Sync. iOS no lo tiene, así que allá la cola se envía al abrir la app o al volver la señal.

- **Novedades:** van aparte de los relatos. La búsqueda usa solo `WebSearch` y `WebFetch`; el informe del IDEAM lo baja el programa y se lee en otra llamada sin herramientas. Ninguna recibe el PIN ni archivos del computador. Todo entra por aprobar.
- **Revisión y preguntas:** solo con `PIN_ADMIN`. Una llamada sin herramientas lee los datos de la finca y, si hace falta, escribe la búsqueda; otra con internet recibe solo esa búsqueda. El programa descarta lo que cite un registro que no existe. Todo entra por aprobar, menos la conclusión de cada sistema.
- **Fotos:** el teléfono las vuelve a dibujar a 1.600 px antes de subirlas, y así pierden la ubicación. La app las pide con el PIN; no usa enlaces públicos.
- **Insectos:** pestaña `Insectos`, una fila por especie. `Fotos` lleva los ID de la pestaña `Fotos`, separados por coma; la primera es la portada. Las fotos de la carpeta Bichos que no están en ninguna ficha salen en "Fotos sin ficha".
- **Diseño 3D del invernadero:** es una página aparte. Se abre desde Invernadero y necesita señal.
- **Videos:** MP4 o MOV de hasta 200 MB. El teléfono les borra la ubicación de la cabecera y los sube por partes de 2 MB; si se corta la señal, siguen donde iban. Van en la misma pestaña `Fotos`, con el ID que empieza por `v-`. Los que se ponen directo en Drive no aparecen en la app.
- **Pronóstico:** [Open-Meteo](https://open-meteo.com/en/terms), consultado desde el Apps Script (CC BY 4.0). Es estimado, no medido en la finca.

## Pruebas

```powershell
cd procesador; py -m unittest discover -p "test_*.py"
```
```powershell
py -m http.server 8123 --bind 127.0.0.1
```
Con el servidor abierto: `/pruebas/` corre las de Code.gs y la página, y `/pruebas/app.html?nuevo` abre la app con datos inventados (`&vacia`, `&anios`, `&viejo` y `&sinsenal` cambian el caso). Nada de eso toca la hoja real.
