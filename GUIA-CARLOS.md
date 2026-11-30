# Guía para Carlos

Todo lo que hay que hacer una sola vez, y qué hacer cuando algo falla.
La app ya está publicada en GitHub Pages: **https://carloshernanpaz7-spec.github.io/bitacora-jaragual/**.

---

## A. Poner el backend en la hoja (una sola vez)

1. Abre la hoja **Bitácora El Jaragual** → menú **Extensiones → Apps Script**.
2. En el editor, borra lo que haya en `Código.gs` y pega todo el contenido de [`apps-script/Code.gs`](apps-script/Code.gs).
3. (Opcional, para las pruebas) Botón **+** → **Secuencia de comandos** → nómbralo `Pruebas` y pega [`apps-script/Pruebas.gs`](apps-script/Pruebas.gs).
4. Ícono de engranaje (**Configuración del proyecto**):
   - **Zona horaria**: `(GMT-05:00) Bogotá`.
   - Marca **Mostrar el archivo de manifiesto "appsscript.json"** y, en el editor, reemplaza su contenido por [`apps-script/appsscript.json`](apps-script/appsscript.json).
5. Guarda (ícono de disquete).

## B. Definir el PIN (una sola vez)

6. En **Configuración del proyecto**, baja a **Propiedades del script** → **Agregar propiedad del script**:
   - Propiedad: `PIN`
   - Valor: un número de 6 dígitos o más, que no uses en otra parte.
   - **Guardar**.

   El PIN vive solo ahí y en los teléfonos. Nunca va en el repositorio.

## C. Crear las pestañas (una sola vez)

7. En el editor, arriba, elige la función **`configurar`** y dale **Ejecutar**.
8. Google pide permisos: **Revisar permisos** → tu cuenta → si dice "Google no verificó esta app": **Configuración avanzada → Ir a … (no seguro)** → **Permitir**. (Es tu propio script).
9. Al terminar, la hoja tiene:
   - En "Bitácora 2026 en adelante": columnas **I "Relato original"** y **J "Dudas de la IA"** (no se borró ni movió nada), y en **E1** el estado del procesador.
   - Pestañas nuevas: **Bandeja**, **Glosario** (precargado con 34 términos de la hoja), **Palabras por confirmar** y **Uso**.
   - Recarga la hoja: aparece el menú **Bitácora**.
10. (Opcional) Elige **`ejecutarPruebas`** → **Ejecutar** → **Ver → Registros**. Debe decir `43 pruebas bien, 0 fallaron`.

## D. Publicarlo como aplicación web (una sola vez)

11. **Implementar → Nueva implementación** → engranaje → **Aplicación web**.
    - Descripción: `Bitácora`
    - **Ejecutar como: Yo**
    - **Quién tiene acceso: Cualquier persona**
12. **Implementar** → copia la **URL de la aplicación web** (termina en `/exec`). Guárdala: es la "URL del Apps Script".

> **Si algún día cambias Code.gs:** **Implementar → Gestionar implementaciones → lápiz → Versión: Nueva versión → Implementar.** Así la URL no cambia y no hay que reconfigurar los teléfonos.

## E. Configurar tu teléfono y generar el enlace para tu papá

13. En tu celular abre **https://carloshernanpaz7-spec.github.io/bitacora-jaragual/** → escribe la URL `/exec` y el PIN → **Guardar y probar**.
14. Menú del navegador → **Agregar a pantalla de inicio** (o **Instalar app**).
15. En la app: **Ajustes → Compartir enlace de configuración** → WhatsApp → tu papá (y Joan).
    El enlace lleva la URL y el PIN después del `#`: el `#` nunca viaja a ningún servidor, pero el chat lo guarda. No lo publiques en grupos.
16. Si prefieres hacerlo desde el computador: abre la app en el navegador, configúrala, y usa **Ajustes → Compartir enlace de configuración** (lo copia).

## F. Instalar el procesador en tu computador (una sola vez)

Requisitos: Claude Code instalado (`claude --version`) y Python 3 (ya los tienes).

17. Abre PowerShell y crea el token de un año para el procesador:
    ```powershell
    claude setup-token
    ```
    Se abre el navegador; autoriza. Al final la terminal muestra un token que empieza por `sk-ant-oat…`. **Cópialo** (no se guarda solo).
18. En la carpeta del repositorio:
    ```powershell
    powershell -ExecutionPolicy Bypass -File .\procesador\instalar.ps1
    ```
    Te pide la URL `/exec`, el PIN y el token (no se ven al escribir). El token queda en el **Administrador de credenciales de Windows** (`BitacoraJaragual/claude-token`), no en un archivo de texto.
    Al final prueba la conexión con la hoja y una llamada mínima a Claude.
19. Listo. La tarea **"Bitacora El Jaragual - procesador"** corre al iniciar sesión y cada 30 minutos, sin ventanas. Si el computador estaba apagado o suspendido, corre apenas puede. Sin pendientes no abre Claude Code. Entre ejecuciones no queda nada corriendo.

Qué hace cada ejecución: si no hay internet termina; pide los pendientes (hasta 10); si no hay, termina; si hay, llama **una vez** a `claude -p` con todos, desde una carpeta vacía, con configuración aislada (sin tu CLAUDE.md, skills, hooks ni MCP), sin herramientas, un solo turno y salida acotada; valida el JSON y lo manda a la hoja.

## G. Ver pendientes y errores

20. **Pestaña Bandeja**: cada relato que llega. Estado `pendiente` (espera al procesador), `procesado` (con su número `#N.k`) o `error` (con el mensaje en la columna Error).
21. **Celda E1** de "Bitácora 2026 en adelante": "Procesador funcionando · fecha" o el aviso rojo de detenido.
22. **Pestaña Uso**: fecha de cada ejecución con relatos, cuántos procesó, tokens y costo estimado que reporta `claude -p`.
23. **Registro local** de las últimas 1.000 líneas: `%LOCALAPPDATA%\BitacoraJaragual\registro.log`, o:
    ```powershell
    py "$env:LOCALAPPDATA\BitacoraJaragual\app\procesar.py" --estado
    ```

## H. Volver a procesar uno a mano

24. En **Bandeja**, en la fila del registro: cambia **Estado** a `pendiente` y borra la columna **Error**.
25. Espera la siguiente ejecución, o córrela ya:
    ```powershell
    Start-ScheduledTask -TaskName 'Bitacora El Jaragual - procesador'
    ```
    o, viendo lo que pasa:
    ```powershell
    py "$env:LOCALAPPDATA\BitacoraJaragual\app\procesar.py" --probar
    ```
    Nota: un registro que ya está `procesado` nunca se vuelve a escribir. Si quieres rehacer uno ya escrito, borra primero su fila en la bitácora y luego ponlo en `pendiente`.

## I. Si dice "Procesador detenido"

Significa que el token de Claude Code venció o se revocó (la app y la celda E1 lo muestran). Los relatos no se pierden: esperan en la Bandeja.

26. `claude setup-token` → copia el token nuevo.
27. `py "$env:LOCALAPPDATA\BitacoraJaragual\app\procesar.py" --configurar` → Enter en URL y PIN (los deja igual) → pega el token.
28. En la próxima ejecución el estado vuelve a "funcionando" solo.

El procesador también avisa (en amarillo) cuando faltan 14 días o menos para que venza el token.

## J. Activar el modo nube (opcional; está apagado)

Sirve si tu computador va a estar apagado mucho tiempo. Usa la API de Anthropic con **Claude Haiku 5.5** (`claude-haiku-5-5`), que se cobra aparte de tu suscripción (unos USD 0,10 por millón de tokens de entrada y 0,50 por millón de salida: una tanda típica cuesta menos de un centavo).

29. Crea una clave en **https://platform.claude.com** (Console) → API keys.
30. En Apps Script → **Configuración del proyecto → Propiedades del script** → `ANTHROPIC_API_KEY` = la clave.
31. En la hoja: menú **Bitácora → Activar modo nube**. Crea un activador cada hora: si no hay pendientes no hace ninguna llamada; si hay, los manda todos en una sola llamada.
32. Para probarlo ya: **Bitácora → Procesar con la nube ahora**. Para apagarlo: **Bitácora → Desactivar modo nube**.

Puedes dejar los dos modos activos: un registro nunca se escribe dos veces.

## K. Cambiar el PIN

33. Cambia la propiedad `PIN` en Apps Script.
34. Corre `procesar.py --configurar` con el PIN nuevo.
35. En tu teléfono: **Ajustes → Cambiar dirección o PIN**, y manda un enlace de configuración nuevo a los demás.

## L. Pruebas

**Automáticas**
- Code.gs (numeración `#N.k` con normalización de fechas, que un ID no se escriba dos veces y lectura del JSON): paso 10, o abre `https://carloshernanpaz7-spec.github.io/bitacora-jaragual/pruebas/`.
- Procesador (lectura del JSON de `claude -p`, sesión vencida, límite de uso):
  ```powershell
  cd procesador; py -m unittest -v test_procesar
  ```

**Manuales**
1. *Cola sin señal*: en el celular, con la app instalada, pon **modo avión** → escribe un relato → **Enviar a la bitácora** → debe decir "Guardado en el teléfono. Pendiente de enviar…" y mostrar "Pendiente de enviar (1)". Cierra la app. Quita el modo avión y abre la app (o espera: en Android se envía solo en segundo plano) → el aviso desaparece y en la **Bandeja** aparece la fila `pendiente`.
2. *Ejecución completa*: envía este relato desde la app:
   > Hoy subimos con Joan, le echamos sardinaza a la pila del compost y la tapamos con panales de huevo. Compramos dos galones de gasolina. Cosechamos como 3 manos de banano. Hay que revisar el chirimbolo de la manguera.

   Luego corre `procesar.py --probar`. Debe quedar: fila nueva en la bitácora con "cerdaza", la columna J con `'sardinaza' → 'cerdaza'`, la fila de la Bandeja en `procesado` con su `#N.k`, una línea en **Uso** y "chirimbolo" en **Palabras por confirmar** (y en la app). Respóndela desde la app y revisa que la bitácora, la columna J y el Glosario se actualicen.

## M. Actualizar la app

Cambia los archivos, haz `git push` y GitHub Pages publica en uno o dos minutos. Sube el número de `VERSION` en `sw.js` (`bj-v1` → `bj-v2`) para que los teléfonos descarguen la versión nueva la próxima vez que abran la app con señal.
