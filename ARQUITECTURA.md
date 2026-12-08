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
│      LLM) — atajos fijos, WhatsApp, correo, cámara, red...  │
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
3. Si es una orden con un atajo conocido (WhatsApp, correo, cámara, red, apps de trabajo, etc.), `main.py` la resuelve directo, sin pasar por el LLM.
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
| `src/Coder_agent/` | Generación y ejecución de código con sandbox y detección de riesgo |
| `src/Creative_agent/` | Generación de imágenes (NVIDIA NIM, respaldo Pollinations AI) |
| `src/Electronics components/` | Comunicación serial con Arduino/ESP32 y detección de placas por WMI |
| `src/Emails/` | IMAP/SMTP, redacción asistida y confirmación de envío |
| `src/Phone/` | WhatsApp — canal Android (ADB) con fallback a canal PC (protocolo `whatsapp://`) |
| `src/Maps/` | World Explorer (`explorer_service.py`) — geocodificación global y reversa vía OpenStreetMap Nominatim, fichas Wikipedia y enlaces Google Maps / Street View |
| `src/Network/` | Diagnóstico de red, velocidad, escaneo de puertos y detección de intrusos |
| `src/Camara/` | Visión puntual y vigilancia continua |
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
        │  (guarda el callback en memoria, con timestamp, TTL de 60s)
        ▼
Usuario responde algo corto (≤4 palabras) que coincide con FRASES_CONFIRMAR/CANCELAR
        │
        ▼
GestorConfirmacion.procesar_respuesta() → ejecuta el callback correspondiente
```

Cada uno de los 4 flujos que necesitan confirmación (WhatsApp, Correo, Coder, Electronics) tiene su **propia instancia** de `GestorConfirmacion` — no comparten estado entre sí, así que puedes tener una confirmación de WhatsApp y una de Electronics pendientes al mismo tiempo sin que se pisen.

El enrutador en `main.py` que decide si una respuesta corta es `"confirma"` o `"cancela"` tiene su **propio** filtro de palabras clave (más amplio que el interno) — ver `es_confirmacion` / `es_cancelacion` en `ejecutar_orden()`. Ambos filtros exigen que la respuesta sea corta (`≤4 palabras`) para evitar que palabras comunes como `"dale"` o `"ejecuta"` secuestren órdenes largas no relacionadas.

## Esfera 3D y estados

La esfera del dashboard (`src/Interfaces/web/esfera.js`) refleja 4 estados, sincronizados por WebSocket desde `main.py`:

| Estado | Color | Cuándo |
|---|---|---|
| `ESPERA` | Azul | Inactivo, sin hablar ni escuchar |
| `ESCUCHANDO` | Verde | Micrófono capturando activamente |
| `PROCESANDO` | Naranja | Generando la respuesta de voz (puede tardar varios segundos en silencio) |
| `HABLANDO` | Rojo | El audio está sonando de verdad — no antes |

La transición a `HABLANDO` ocurre en el instante exacto en que `pygame.mixer.music.play()` va a ejecutarse (vía el callback `avisar_reproduciendo` que `Elevenlabs_client.hablar()` expone), no desde que REVAN "decide" hablar — esto evita que la esfera se vea roja durante el tramo silencioso de generación de audio.

## World Explorer 3D

Módulo de geolocalización y proyección orbital (`src/Maps/explorer_service.py` + `src/Interfaces/web/info_world.js` + `src/Gui/styles/info_world.css`):

- **Entrada dual:** Funciona tanto por voz/chat (herramienta `recomendar_lugar_mundo` en `NimClient`) como por búsqueda manual en el dashboard (`POST /api/world-explorer/buscar`).
- **Resolución planetaria sin listas fijas:** Convierte cualquier nombre de lugar mediante Nominatim (`/search`) o detecta coordenadas decimales crudas (`lat, lng`) mediante geocodificación inversa (`/reverse`), enriqueciendo con resumen y fotografía desde la API REST de Wikipedia.
- **Proyección en vivo:** `servidor.py` emite el evento `"world_explorer_preview"` por `/ws`; `dashboard.js` conmuta automáticamente a la vista `#view-world`, vuela la cámara de `Globe.gl` hasta el objetivo, traza el arco desde Guadalajara y despliega la tarjeta HUD con acceso directo a Google Maps y Street View 360°.

## Voz

`Elevenlabs_client.py` intenta primero un servidor de clonación de voz local compatible con la API de OpenAI (`[http://127.0.0.1:3900/v1/audio/speech](http://127.0.0.1:3900/v1/audio/speech)`, pensado para algo como OmniVoice Studio) y, si no responde en 1.5 segundos o la generación se pasa de `timeout_omnivoice` (40s), cae automáticamente a Microsoft Edge TTS como respaldo. Ambos caminos bloquean hasta que el audio termina de sonar (`pygame.mixer.music.get_busy()`), lo cual es intencional: así se garantiza que la esfera nunca vuelva a azul mientras el audio sigue sonando.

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

`servidor.py` mantiene un único WebSocket (`/ws`) al que se conectan todas las vistas (dashboard general, esfera, World Explorer, coder, creative, rendimiento), además de endpoints REST puntuales como `/api/world-explorer/buscar` o `/modulos/world`. Los mensajes del socket llevan un campo `"tipo"` que cada vista filtra:

- `"chat"` / `"log"` — texto para el panel de telemetría.
- `"estado"` — color y estado de la esfera 3D.
- `"world_explorer_preview"` — coordenadas, ficha fotográfica y enlaces de Google Maps para proyectar un destino en el Globo 3D.
- `"rendimiento_update"` — snapshot de `Productividad/rendimiento_general.py` (hardware, agentes, módulos), emitido cada 4 segundos por un hilo en `main.py` mientras el sistema está activo. **Hay un único emisor** — evita duplicar esta lógica en `servidor.py`, ya se intentó antes y causó datos inconsistentes entre dos formas distintas del mismo mensaje.

## Limitaciones conocidas (honestas, no listadas para quedar bien)

- **Sin tests automatizados.** `test/ominitest.py` es un script de debugging manual, no una suite real.
- **Logging mixto (`print()` + `logging`).** Parte del sistema aún imprime directo por consola sin niveles ni rotación de archivos.
- **`main.py` es un router procedural** de `if`/`elif` por palabras clave para los atajos rápidos; conviven dos paradigmas de enrutamiento (ese router local + el tool-calling de `NimClient`).
- **Credenciales en JSON plano**, sin cifrado en reposo — asumido aceptable solo porque REVAN corre local, no en un servidor expuesto.
- **`memoria_semantica`** se guarda pero no se consulta — funcionalidad a medio conectar.
- Un modelo de function-calling relativamente chico (Llama 3.1 8B vía NVIDIA NIM) es notablemente menos confiable que uno grande generando JSON largo o estructurado — de ahí las capas defensivas en `NimClient._ejecutar_herramienta` (normalización de argumentos, detección de tool-calls mal formateados como texto plano).