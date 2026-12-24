# Guía para Carlos

La página está en **https://carloshernanpaz7-spec.github.io/bitacora-jaragual/**.

- **Ya tienes la bitácora andando:** haz solo la parte de abajo, "Pasar a la página completa".
- **Desde cero:** haz las partes A a F y después los pasos 6 a 11 de abajo.

---

## Pasar a la página completa

Primero el Apps Script y después la página. Si te detienes a la mitad no pasa nada: la app que tienen hoy sirve con el Apps Script nuevo.

**La hoja**

1. Abre la hoja → **Archivo → Hacer una copia**. Ponle la fecha en el nombre. Esa es la copia de seguridad.
2. **Extensiones → Apps Script**. Antes de cambiar nada, anota qué versión está publicada: **Implementar → Gestionar implementaciones** (dice "Versión N"). Sirve para devolverse.
3. En `Código.gs` borra todo y pega [`apps-script/Code.gs`](apps-script/Code.gs). Si ya lo habías pegado antes de tener las preguntas a Claude, pégalo otra vez: cambió. Para copiarlo, en la carpeta del repositorio:
   ```powershell
   Get-Content .\apps-script\Code.gs -Raw -Encoding UTF8 | Set-Clipboard
   ```
4. En `appsscript.json` borra todo y pega [`apps-script/appsscript.json`](apps-script/appsscript.json). Si no lo ves: engranaje → **Mostrar el archivo de manifiesto**.
5. Si tienes el archivo `Pruebas`, reemplázalo también por [`apps-script/Pruebas.gs`](apps-script/Pruebas.gs). Guarda.
6. Engranaje → **Propiedades del script** → agrega estas tres y guarda:

   | Propiedad | Valor |
   |---|---|
   | `PIN_ADMIN` | Un número tuyo, de 6 dígitos o más, distinto del `PIN`. Con él le preguntas a Claude, apruebas lo que encuentra, creas sensores y borras cosas. No se lo des a nadie: las preguntas gastan de tu plan. |
   | `FINCA_LAT` | Latitud de la finca, con punto. |
   | `FINCA_LON` | Longitud, con el signo menos adelante. |

   Las coordenadas salen de Google Maps: clic derecho sobre la finca. No las pongas en la hoja ni en el repositorio.
7. Elige la función **`configurar`** → **Ejecutar** → **Revisar permisos** → tu cuenta → **Permitir**. Ahora pide también Drive (fotos y lecturas) y conexión a internet (pronóstico).
8. Abajo debe decir `Listo.` Si dice "revisa", falta lo que nombra. Puedes ejecutarla otra vez sin que se dupliquen datos. Crea las pestañas nuevas y las llena con los datos de arranque; no toca los relatos.
9. **Implementar → Gestionar implementaciones → lápiz → Versión: Nueva versión → Implementar.** No uses "Nueva implementación", porque cambia la dirección.
10. Abre la app de siempre en el celular y manda un relato corto. Debe llegar a la Bandeja.

**El computador**

11. En PowerShell, en la carpeta del repositorio y en la rama `revision-ia`, que trae la página completa y a Claude:
    ```powershell
    powershell -ExecutionPolicy Bypass -File .\procesador\instalar.ps1
    ```
    En la dirección, el PIN y el token puedes dar Enter para dejar los que ya están. Quedan tres tareas: la de los relatos, cada 30 minutos; la de novedades, una vez por semana; y la de preguntas, que mira cada 5 minutos.
12. Pasa a Cosechas y Mediciones lo que ya está en la bitácora. Primero lo muestra y pregunta:
    ```powershell
    py "$env:LOCALAPPDATA\BitacoraJaragual\app\procesar.py" --llenado
    ```
    Fíjate en el limón ("unas cuatro manos", es dudoso) y en los 31 °C del 12 de diciembre, que son de la parte alta de la pila.

**La página**

13. Publica:
    ```powershell
    git checkout main
    ```
    ```powershell
    git merge --no-ff --no-edit revision-ia
    ```
    ```powershell
    git push
    ```
14. Espera dos minutos y abre la app en tu celular con señal. Si sale **"Hay una versión nueva"**, tócalo. Entra con la dirección, el PIN y los relatos que ya tenías. A tu papá y a Joan les pasa lo mismo: no hay que mandarles otro enlace.

**Las fotos**

15. En Drive, abre la carpeta **Registro fotográfico**, que está junto a la hoja, y sube a cada carpeta las fotos de `fotos-iniciales`. En una hora aparecen en la app. Para verlas ya: Apps Script → función **`revisarFotos`** → **Ejecutar**.
    También puedes subirlas desde la app, que les quita la ubicación antes de guardarlas.

**Privacidad**

16. En Drive, quita **"Cualquier persona con el enlace"** de la hoja y de la carpeta de fotos: **Compartir → Acceso general → Restringido**. Los dos enlaces quedaron en el historial público del repositorio. La app sigue igual, porque lee con el PIN. Si Joan o tu papá abren la hoja directamente, compártesela a su correo.

**Los datos de muestra**

17. Los sectores del mapa son inventados. En **Sectores**, toca cada uno → **Cambiar este sector** y mueve los puntos con el dedo. Al guardar deja de ser muestra.

## Devolverse a la versión anterior

- **La página:** en `main`, si lo último que publicaste fue la unión del paso 13:
  ```powershell
  git revert --no-edit -m 1 HEAD
  ```
  ```powershell
  git push
  ```
  Los teléfonos conservan la configuración y lo que esté pendiente.
- **El Apps Script:** **Gestionar implementaciones → lápiz →** la versión que anotaste en el paso 2 **→ Implementar**. La dirección no cambia. Las pestañas nuevas pueden quedarse: la versión anterior no las usa.
- **La hoja:** no hace falta devolverla. Si algo quedó mal, copia lo que necesites desde la copia del paso 1.

## Claude en la página

**Probarlo**

1. Mira qué encontraría, sin guardar nada:
   ```powershell
   py "$env:LOCALAPPDATA\BitacoraJaragual\app\revision.py" --probar
   ```
2. En el celular: **Compost → Preguntar a Claude**, escribe algo y pon tu `PIN_ADMIN`. Con el computador prendido, empieza en 5 minutos o menos.
3. La respuesta sale en **Ideas → Claude**. Ábrela y toca **Aprobar** o **Descartar**. Tu papá y Joan solo ven lo aprobado.

**Cómo funciona**

- Una vez al día revisa lo nuevo y trae tres hallazgos o menos. Si no hay nada nuevo, no llama a Claude.
- El cuadro "Según Claude" de cada sistema sale sin que lo apruebes. Lo ven todos.
- Si descartas un hallazgo, escribe por qué. No lo repite, salvo que haya un dato nuevo.
- Nunca cambia registros, medidas, fotos ni metas.
- Los topes y el consumo del mes están en **Bitácora → Ajustes → Claude**. El costo es una estimación: no se cobra aparte, gasta de los límites de tu plan.
- Si se llega al límite del plan, los relatos van primero y las preguntas esperan.

**Apagarlo**

- Solo la revisión o solo las preguntas: pon su tope en 0 en **Ajustes → Claude**.
- Todo:
  ```powershell
  Disable-ScheduledTask -TaskName 'Bitacora El Jaragual - preguntas'
  ```
- Para prenderlo otra vez:
  ```powershell
  Enable-ScheduledTask -TaskName 'Bitacora El Jaragual - preguntas'
  ```
  Los relatos y las novedades siguen igual en los dos casos.

**Las condiciones de Anthropic.** [La página legal](https://code.claude.com/docs/en/legal-and-compliance) dice que la suscripción es para el uso normal de quien la paga, y que no se puede usar para atender pedidos de otras personas. Por eso solo tú preguntas. No habla de tareas programadas como estas. Si tienes dudas, pregúntale a Anthropic. Si algún día la usan más personas, toca pasar a una clave de API: el cambio va en `procesador/claude_ia.py` y hoy está apagado.

## Novedades y clima

- Entran por aprobar. En la app: **Ideas → Novedades → Por aprobar**, con tu `PIN_ADMIN`.
- Para ver qué encontraría, sin enviar nada:
  ```powershell
  py "$env:LOCALAPPDATA\BitacoraJaragual\app\novedades.py" --probar
  ```
- Para buscar ya y enviarlas: lo mismo con `--ya`.
- Hay semanas sin ninguna. Es a propósito: solo pasa lo que tenga un enlace que abra y una fuente conocida.

## Sensores

- **Datos → Conectar un sensor**. La app arma la lista de compras, los cables y el programa.
- **Con memoria:** el Arduino guarda en la tarjeta. Sacas la tarjeta y subes el archivo en **Datos → Subir archivo .CSV**. Subir el mismo archivo dos veces no duplica nada.
- **Con wifi:** la app te da un archivo `secretos.h` con la clave del sensor. Sale una sola vez. Escribe ahí el nombre y la clave del wifi en tu computador; no lo pegues en la app ni en el repositorio.
- Si se pierde un equipo, borra el sensor en la app y su clave deja de servir.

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
10. (Opcional) Elige **`ejecutarPruebas`** → **Ejecutar** → **Ver → Registros**. Debe decir `51 pruebas bien, 0 fallaron`.

## D. Publicarlo como aplicación web (una sola vez)

11. **Implementar → Nueva implementación** → engranaje → **Aplicación web**.
    - Descripción: `Bitácora`
    - **Ejecutar como: Yo**
    - **Quién tiene acceso: Cualquier persona**
12. **Implementar** → copia la **URL de la aplicación web** (termina en `/exec`). Guárdala: es la "URL del Apps Script". Si después la necesitas: **Bitácora → Ajustes → Copiar dirección**, que la copia completa.

> **Si algún día cambias Code.gs:** **Implementar → Gestionar implementaciones → lápiz → Versión: Nueva versión → Implementar.** Así la URL no cambia y no hay que reconfigurar los teléfonos.

## E. Configurar tu teléfono y generar el enlace para tu papá

13. En tu celular abre **https://carloshernanpaz7-spec.github.io/bitacora-jaragual/** → escribe la URL `/exec` y el PIN → **Guardar y probar**.
14. Menú del navegador → **Agregar a pantalla de inicio** (o **Instalar app**).
15. En la app: **Bitácora → Ajustes → Compartir enlace de configuración** → WhatsApp → tu papá (y Joan).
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
35. En tu teléfono: **Bitácora → Ajustes → Cambiar dirección o PIN**, y manda un enlace de configuración nuevo a los demás.

## L. Pruebas

**Automáticas**
- Code.gs (numeración `#N.k` con normalización de fechas, que un ID no se escriba dos veces y lectura del JSON): paso 10, o abre `https://carloshernanpaz7-spec.github.io/bitacora-jaragual/pruebas/`.
- Procesador (lectura del JSON de `claude -p`, sesión vencida, límite de uso):
  ```powershell
  cd procesador; py -m unittest discover -p "test_*.py"
  ```

**Manuales**
1. *Cola sin señal*: en el celular, con la app instalada, pon **modo avión** → escribe un relato → **Enviar a la bitácora** → debe decir "Guardado en el teléfono. Pendiente de enviar…" y mostrar "Pendiente de enviar (1)". Cierra la app. Quita el modo avión y abre la app (o espera: en Android se envía solo en segundo plano) → el aviso desaparece y en la **Bandeja** aparece la fila `pendiente`.
2. *Ejecución completa*: envía este relato desde la app:
   > Hoy subimos con Joan, le echamos sardinaza a la pila del compost y la tapamos con panales de huevo. Compramos dos galones de gasolina. Cosechamos como 3 manos de banano. Hay que revisar el chirimbolo de la manguera.

   Luego corre `procesar.py --probar`. Debe quedar: fila nueva en la bitácora con "cerdaza", la columna J con `'sardinaza' → 'cerdaza'`, la fila de la Bandeja en `procesado` con su `#N.k`, una línea en **Uso** y "chirimbolo" en **Palabras por confirmar** (y en la app). Respóndela desde la app y revisa que la bitácora, la columna J y el Glosario se actualicen.

## M. Actualizar la app

Cambia los archivos, haz `git push` y GitHub Pages publica en uno o dos minutos. Sube el número de `VERSION` en `sw.js` (`bj-v2` → `bj-v3`) para que los teléfonos descarguen la versión nueva la próxima vez que abran la app con señal: les sale el botón "Hay una versión nueva".
