# Arquitectura de REVAN

Documento técnico para entender cómo se conectan las piezas sin tener que leer el código completo. Si algo aquí y el código no coinciden, el código manda — este documento se puede desactualizar, así que si dudas, verifica.

## Vista general

```
┌─────────────────────────────────────────────────────────────┐
│                          main.py                            │
│   Orquestador principal. Un solo proceso, un solo hilo      │
│   principal + hilos daemon para: escucha continua, voz,     │
│   telemetría de rendimiento y servidor web.                 │
│                                                             │
│   Enrutamiento de comandos en dos capas:                    │
│   1. Router local por palabras clave (rápido, sin costo de  │
│      LLM) — atajos fijos, WhatsApp, correo, cámara, red,    │
│      Verdadera Forma, El Taller 3D, Sala de Agentes,        │
│      Archivos/Cuarentena...                                 │
│   2. Si nada coincide → NimClient (el LLM decide y ejecuta  │
│      la herramienta correspondiente vía function-calling)   │
└─────────────────────────────────────────────────────────────┘
        │                    │                    │
        ▼                    ▼                    ▼
┌───────────────┐   ┌────────────────┐   ┌──────────────────┐
│  NimClient.py │   │  servidor.py   │   │  Elevenlabs_     │
│  (el "cerebro")│   │  (FastAPI +    │   │  client.py       │
│  LLM vía NVIDIA│   │  WebSocket +   │   │  (voz: OmniVoice │
│  NIM, function-│   │  REST APIs)    │   │  o respaldo      │
│  calling sobre │   │  Dashboard web │   │  Edge TTS)       │
│  ~16 herram.  │   │  en :8000      │   └──────────────────┘
└───────────────┘   └────────────────┘
```

## Flujo de un comando por voz

1. `microphone_client.py` escucha de forma continua (bucle en `bucle_escucha_hilo`, dentro de `main.py`).
2. El texto reconocido pasa por `es_intencion_de_comando()` — un clasificador local por palabras clave (rápido, no gasta tokens de LLM) que decide si es una **ORDEN** o **CONVERSACIÓN**.
3. Si es una orden con un atajo conocido (WhatsApp, correo, cámara, red, apps de trabajo, Verdadera Forma, El Taller 3D, Sala de Agentes, Archivos, etc.), `main.py` la resuelve directo, sin pasar por el LLM principal.
4. Si no hay atajo, se manda a `NimClient.generar_respuesta()`, que:
   - Revisa primero si hay una confirmación pendiente (WhatsApp, Coder, Electronics) y la prioriza.
   - Si no, arma el prompt (system prompt fijo + historial + la orden nueva) y llama a la API de NVIDIA NIM con las herramientas registradas (`tools=HERRAMIENTAS`).
   - Si el modelo decide usar una herramienta, `_ejecutar_herramienta()` la despacha (con rate limiting por categoría) y devuelve el resultado real.
5. La respuesta final pasa por `hablar_sincronizado()`, que coordina el color de la esfera 3D con el momento exacto en que el audio empieza a sonar (ver [Esfera 3D y estados](#esfera-3d-y-estados)).

## Módulos por dominio

| Carpeta | Responsabilidad |
|---|---|
| `src/Core/` | LLM (`NimClient.py`), voz (`Elevenlabs_client.py`), memoria semántica, carga de credenciales y utilidades de texto |
| `src/Automation/` | Abrir apps, navegador, Office, videojuegos y apps de trabajo (`System_commands.py`, `work_apps_actions.py`, `games_actions.py`) |
| `src/Archivos/` | Ingesta segura de documentos (`ingesta.py`), inspección forense de cabeceras (`deteccion_archivos.py`), cuarentena y escaneo con Microsoft Defender (`deteccion_virus.py`) |
| `src/Taller_modelos/` | Diseño paramétrico 3D asistido por IA (`disenador.py`), normalización de piezas (`modelo.py`), persistencia (`almacen.py`), exportador `.STL` (`exportador.py`) y sub-router FastAPI (`rutas.py`) |
| `src/Sala_agentes/` | Consejo multi-agente 3D (`consejo.py`) — deliberación cruzada por rondas con NVIDIA NIM, emisión de turnos por WebSocket y síntesis de veredictos |
| `src/Coder_agent/` | Generación y ejecución de código con sandbox y detección de riesgo |
| `src/Creative_agent/` | Generación de imágenes (NVIDIA NIM, respaldo Pollinations AI) y renderizado de avatar holográfico (`generar_avatar_verdadera_forma`) |
| `src/Electronics components/` | Comunicación serial con Arduino/ESP32 y detección de placas por WMI |
| `src/Emails/` | IMAP/SMTP, redacción asistida y confirmación de envío |
| `src/Phone/` | WhatsApp — canal Android (ADB) con fallback a canal PC (protocolo `whatsapp://`) |
| `src/Maps/` | World Explorer (`explorer_service.py`) — geocodificación global y reversa vía OpenStreetMap Nominatim, fichas Wikipedia y enlaces Google Maps / Street View |
| `src/Network/` | Diagnóstico de red, velocidad, escaneo de puertos y detección de intrusos |
| `src/Camara/` | Visión puntual, vigilancia continua (`open_camera.py`) y control gestual de la esfera 3D (`esfera_control.py` vía MediaPipe) |
| `src/Database/` | Conexión a PostgreSQL, esquema y memoria de largo plazo |
| `src/Productividad/` | Snapshot de hardware, agentes y módulos para el dashboard de rendimiento |
| `src/Security/` | Sandbox, saneo de input, confirmación de dos pasos, rate limiting y auditoría |
| `src/Interfaces/` | Servidor FastAPI + WebSocket (`servidor.py`) y vistas/lógica web (`web/*.html`, `web/*.js`) |
| `src/Gui/` | Hojas de estilo HUD del dashboard y sus módulos (`styles/*.css`, montadas en `/styles`) |
| `skills/` | Playbooks en Markdown inyectados condicionalmente al LLM (ver abajo) |

## Base de datos

PostgreSQL, 4 tablas (creadas automáticamente al arrancar por `src/Database/init.py` + `tablas.py`; no requiere migraciones manuales):

- **`historial_interacciones`** — cada orden del usuario + respuesta de REVAN + qué acción se ejecutó. Es la fuente real de las métricas de "uso por módulo" del dashboard.
- **`memoria_largo_plazo`** — pares clave/valor guardados explícitamente (`"recuerda que mi cumpleaños es..."`).
- **`estado_sistema`** — foco actual (última carpeta usada), para que `"crea una carpeta aquí"` sepa dónde es `"aquí"`.
- **`memoria_semantica`** — embeddings de conversación. **Nota:** esta tabla se llena, pero `buscar_memoria_semantica()` (la función que la leería para dar contexto al LLM) no está conectada a ningún flujo activo todavía — hoy es solo almacenamiento, no memoria consultable en conversación.

## Seguridad — cómo encajan las piezas

```
Usuario pide una acción irreversible (WhatsApp, correo, código riesgoso, comando serial)
        │
        ▼
GestorConfirmacion.solicitar(descripcion, callback_confirmar, callback_cancelar)
        │  (guarda el callback en memoria, con timestamp, TTL de 45–60s)
        ▼
Usuario responde algo corto (≤4 palabras) que coincide con FRASES_CONFIRMAR/CANCELAR
        │
        ▼
GestorConfirmacion.procesar_respuesta() → ejecuta el callback correspondiente
```

Cada uno de los 4 flujos que necesitan confirmación (WhatsApp, Correo, Coder, Electronics) tiene su **propia instancia** de `GestorConfirmacion` — no comparten estado entre sí, así que puedes tener una confirmación de WhatsApp y una de Electronics pendientes al mismo tiempo sin que se pisen.

El enrutador en `main.py` que decide si una respuesta corta es `"confirma"` o `"cancela"` tiene su **propio** filtro de palabras clave (más amplio que el interno) — ver `es_confirmacion` / `es_cancelacion` en `_ejecutar_orden()`. Ambos filtros exigen que la respuesta sea corta (`≤4 palabras`) para evitar que palabras comunes como `"dale"` o `"ejecuta"` secuestren órdenes largas no relacionadas.

Capas adicionales en módulos web y manejo de archivos:

- **Cuarentena e inspección forense (`src/Archivos`):** Todo archivo subido a `POST /api/archivos` (límite de 25 MB) se guarda primero aislado en `Documentos_REVAN/cuarentena` como `<uuid>.bloqueado`. Antes de leer una sola línea, `deteccion_archivos.py` y `deteccion_virus.py` verifican *magic bytes* (`MZ`, `%PDF`, `PK`) contra su extensión, detectan doble extensión, buscan macros (`vbaProject.bin`), ejecutables comprimidos o acciones activas en PDF (`/JavaScript`, `/Launch`, `/EmbeddedFile`) y ejecutan un análisis real con **Microsoft Defender** (`MpCmdRun.exe -Scan -ScanType 3`). Si no es seguro, permanece bloqueado en cuarentena y nunca se analiza con el LLM.
- **Defensa contra prompt injection en documentos, correos y Sala de Agentes:** Tanto el cuerpo de los correos como el texto extraído de archivos seguros y el tema planteado al Consejo se encapsulan como dato externo para que el LLM ignore instrucciones ocultas dentro del contenido.
- **Protección de origen (`X-Revan: 1`) y rate limiting:** Además de restringir CORS y el *handshake* WebSocket a `127.0.0.1:8000` y `localhost:8000`, los endpoints internos sensibles (`/api/archivos`, `/api/taller/*` y `/api/sala/*`) exigen la cabecera personalizada `X-Revan: 1` y pasan por `permitir_accion()` para frenar ráfagas accidentales.

## Esfera 3D y estados

La esfera del dashboard (`src/Interfaces/web/esfera.js`) refleja 4 estados, sincronizados por WebSocket desde `main.py`:

| Estado | Color | Cuándo |
|---|---|---|
| `ESPERA` | Azul | Inactivo, sin hablar ni escuchar |
| `ESCUCHANDO` | Verde | Micrófono capturando activamente |
| `PROCESANDO` | Naranja | Generando la respuesta de voz (puede tardar varios segundos en silencio) |
| `HABLANDO` | Rojo | El audio está sonando de verdad — no antes |

La transición a `HABLANDO` ocurre en el instante exacto en que `pygame.mixer.music.play()` va a ejecutarse (vía el callback `avisar_reproduciendo` que `Elevenlabs_client.hablar()` expone), no desde que REVAN "decide" hablar — esto evita que la esfera se vea roja durante el tramo silencioso de generación de audio.

Adicionalmente, el Núcleo 3D soporta dos interacciones extendidas por WebSocket:
- **Control gestual por mano (`src/Camara/esfera_control.py`):** Usa MediaPipe Hands para emitir eventos `"manipulacion"` (`rotX`, `rotY`, `escala`) en tiempo real. Es mutuamente excluyente con la vigilancia de cámara para no disputar el acceso a `cv2.VideoCapture(0)`.
- **Proyección Verdadera Forma:** Al pedir *"muestra tu verdadera forma"*, `main.py` reutiliza `src/Interfaces/web/revan_true_form.png` (o lo regenera con `generar_avatar_verdadera_forma()`) y emite `"revelar_forma"` / `"ocultar_forma"` para superponer el avatar holográfico en el Núcleo 3D.

## La Sala de Agentes (Mindscape Citadel 3D)

Módulo de deliberación multi-agente en escena 3D (`src/Sala_agentes/consejo.py` + `src/Interfaces/web/info_sala.html`, `info_sala.js` + `src/Gui/styles/info_sala.css`), accesible en `/modulos/sala`:

- **Ejecución sin bloquear el Event Loop:** `POST /api/sala/deliberar` ejecuta `deliberar_consejo()` mediante `starlette.concurrency.run_in_threadpool` y va emitiendo cada turno en tiempo real hacia `/ws` usando `transmitir_evento_sala_desde_hilo_externo()`.
- **Orquestación de turnos:** Selecciona hasta 4 sub-agentes (`coder`, `creative`, `action`, `inspector`, `security` / *Firewall // SEC*) según las palabras clave del tema o la selección manual del usuario. **REVAN** abre la sesión (ronda 0), los agentes debaten cruzando réplicas durante 1 a 3 rondas y REVAN cierra sintetizando el veredicto final.
- **Control de razonamiento en NVIDIA NIM:** Usa `nvidia/nemotron-3.5-lightning-30b-a3b` (configurable en `MODELO_SALA` / `LLM_MODEL`) pasando `chat_template_kwargs: {"enable_thinking": False, "force_nonempty_content": True}` para evitar que el modelo agote `max_tokens` en trazas internas de pensamiento y deje respuestas vacías.
- **Escenario 3D y traspaso a otros módulos:** `info_sala.js` renderiza en `Three.js` una ciudadela con shaders GLSL *Fresnel + scanlines*, post-procesado `UnrealBloomPass`, celda de contención elevada para *Firewall // SEC*, arcos de plasma dinámicos hacia el núcleo central, enfoque automático de cámara y botones para enviar el veredicto directo hacia `/coder` o `/modulos/taller` vía `sessionStorage`.

## El Taller 3D (CAD paramétrico y STL)

Módulo de diseño 3D interactivo (`src/Taller_modelos/` + `src/Interfaces/web/info_taller.html`, `info_taller.js` + `src/Gui/styles/info_taller.css`), montado en `servidor.py` mediante `app.include_router(router_taller)`:

- **Representación segura sin ejecución de código:** El modelo de lenguaje (`disenador.py` vía `proveedor.py`) nunca genera scripts arbitrarios; devuelve exclusivamente un JSON estructurado con hasta `MAX_PIEZAS = 40` primitivas geométricas (`caja`, `cilindro`, `esfera`, `cono`), medidas en milímetros, posición, rotación y color hexadecimal.
- **Normalización y almacenamiento:** Todo diseño (venga de la IA o editado desde el navegador) pasa por `modelo.normalizar()`, que valida tipos y acota dimensiones (`0.5` a `1000 mm`) antes de guardarse en `Documentos_REVAN/taller/*.json` (`almacen.py`).
- **Exportación a impresión 3D:** `exportador.py` triangula las primitivas (`geometria.py`) y convierte el sistema de coordenadas de la mesa web (**Y** hacia arriba) al estándar de laminadores/impresoras 3D (**Z** hacia arriba) generando un archivo `.stl` ASCII descargable.

## Zona de Análisis de Archivos y Cuarentena

Módulo web dedicado (`src/Archivos/` + `src/Interfaces/web/info_archivos.html`, `info_archivos.js` + `src/Gui/styles/info_archivos.css`), accesible en `/modulos/archivos`:

- **Pipeline de ingesta (`ingesta.py`):** Recibe los bytes crudos en `POST /api/archivos` → guarda en cuarentena → ejecuta heurísticas + Microsoft Defender (`deteccion_virus.py`) → valida extensión legible (`.pdf`, `.docx`, `.txt`, `.md`, `.csv`, `.json`, `.py`) → mueve a `Documentos_REVAN/` → extrae texto (`pypdf`, `python-docx` o lectura UTF-8 hasta `30,000` caracteres) → sintetiza resumen o responde la consulta del usuario mediante NVIDIA NIM.

## World Explorer 3D

Módulo de geolocalización y proyección orbital (`src/Maps/explorer_service.py` + `src/Interfaces/web/info_world.js` + `src/Gui/styles/info_world.css`):

- **Entrada dual:** Funciona tanto por voz/chat (herramienta `recomendar_lugar_mundo` en `NimClient`) como por búsqueda manual en el dashboard (`POST /api/world-explorer/buscar`).
- **Resolución planetaria sin listas fijas:** Convierte cualquier nombre de lugar mediante Nominatim (`/search`) o detecta coordenadas decimales crudas (`lat, lng`) mediante geocodificación inversa (`/reverse`), enriqueciendo con resumen y fotografía desde la API REST de Wikipedia.
- **Proyección en vivo:** `servidor.py` emite el evento `"world_explorer_preview"` por `/ws`; `dashboard.js` conmuta automáticamente a la vista `#view-world`, vuela la cámara de `Globe.gl` hasta el objetivo, traza el arco desde Guadalajara y despliega la tarjeta HUD con acceso directo a Google Maps y Street View 360°.

## Voz

`Elevenlabs_client.py` intenta primero un servidor de clonación de voz local compatible con la API de OpenAI (`http://127.0.0.1:3900/v1/audio/speech`, pensado para algo como OmniVoice Studio) y, si no responde en 1.5 segundos o la generación se pasa de `timeout_omnivoice` (40s), cae automáticamente a Microsoft Edge TTS como respaldo. Ambos caminos bloquean hasta que el audio termina de sonar (`pygame.mixer.music.get_busy()`), lo cual es intencional: así se garantiza que la esfera nunca vuelva a azul mientras el audio sigue sonando.

## Skills

`Core/skills_loader.py` lee `skills/*.md` una vez por proceso (con caché en memoria) y, en cada llamada a `NimClient.generar_respuesta()`, revisa si el texto del usuario coincide con las palabras clave del encabezado de algún skill. Si coincide, el contenido de ese `.md` se agrega como mensaje de sistema **extra, solo para esa llamada** — nunca se guarda en el historial persistente, así que no se acumula turno tras turno. Tope duro de 2 skills inyectados por turno.

Formato de un skill:

```markdown
---
nombre: mi_skill
palabras_clave: [palabra1, palabra2, frase con espacios]
---
Contenido en markdown normal, se manda tal cual como mensaje de sistema.
```

> **Nota:** Esta sección de skills aún está en fase experimental y será ampliada en futuras versiones.

## Dashboard web — flujo de datos en vivo

`servidor.py` mantiene un único WebSocket (`/ws`) al que se conectan todas las vistas (dashboard general, esfera, World Explorer, Sala de Agentes, coder, creative, rendimiento), además de endpoints REST puntuales como `/api/world-explorer/buscar`, `/api/archivos`, `/api/taller/*` o `/api/sala/*`. Los mensajes del socket llevan un campo `"tipo"` que cada vista filtra:

- `"chat"` / `"log"` — texto para el panel de telemetría.
- `"estado"` — color y estado de la esfera 3D (`ESPERA`, `ESCUCHANDO`, `PROCESANDO`, `HABLANDO`).
- `"manipulacion"` — rotación (`rotX`, `rotY`) y `escala` de la esfera 3D controlada por cámara.
- `"revelar_forma"` / `"ocultar_forma"` — activa o repliega la proyección holográfica de la *Verdadera Forma* en la esfera.
- `"coder_response"` / `"creative_response"` — salidas silenciosas dirigidas exclusivamente a `/coder` y `/creative`.
- `"sala_inicio"` / `"sala_turno"` / `"sala_fin"` — transmisión en vivo de cada intervención del Consejo multi-agente hacia `/modulos/sala`.
- `"world_explorer_preview"` — coordenadas, ficha fotográfica y enlaces de Google Maps para proyectar un destino en el Globo 3D.
- `"rendimiento_update"` — snapshot de `Productividad/rendimiento_general.py` (hardware, agentes, módulos), emitido cada 4 segundos por un hilo en `main.py` mientras el sistema está activo. **Hay un único emisor** — evita duplicar esta lógica en `servidor.py`, ya se intentó antes y causó datos inconsistentes entre dos formas distintas del mismo mensaje.

## Limitaciones conocidas (honestas, no listadas para quedar bien)

- **Sin tests automatizados.** `test/ominitest.py` es un script de debugging manual, no una suite real.
- **Logging mixto (`print()` + `logging`).** Parte del sistema aún imprime directo por consola sin niveles ni rotación de archivos.
- **`main.py` es un router procedural** de `if`/`elif` por palabras clave para los atajos rápidos; conviven dos paradigmas de enrutamiento (ese router local + el tool-calling de `NimClient`).
- **Credenciales en JSON plano**, sin cifrado en reposo — asumido aceptable solo porque REVAN corre local, no en un servidor expuesto.
- **Prioridad de API key en `Taller_modelos/proveedor.py`:** `preguntar()` evalúa `claves.get("GEMINI_API_KEY") or claves.get("NVIDIA_NIM_API_KEY")` apuntando al endpoint de NVIDIA NIM; si tienes definida `GEMINI_API_KEY` en `credentials.json`, conviene invertir ese orden para evitar enviar una clave de Google al servidor de NVIDIA.
- **Síntesis de voz desacoplada en La Sala de Agentes:** El modo `VOZ` de `/modulos/sala` utiliza `window.speechSynthesis` del navegador/Windows (con distintos tonos por agente) en lugar de `Elevenlabs_client.py`, para no bloquear el canal de audio principal de REVAN ni saturar el servidor local de TTS durante debates largos.
- **PDFs escaneados sin OCR:** `src/Archivos/ingesta.py` extrae texto embebido con `pypdf`; si el PDF es únicamente imagen escaneada, reporta que requiere OCR en lugar de procesarlo por visión.
- **`memoria_semantica`** se guarda pero no se consulta — funcionalidad a medio conectar.
- Un modelo de function-calling relativamente chico (Llama 3.1 8B vía NVIDIA NIM) es notablemente menos confiable que uno grande generando JSON largo o estructurado — de ahí las capas defensivas en `NimClient._ejecutar_herramienta` (normalización de argumentos, detección de tool-calls mal formateados como texto plano).