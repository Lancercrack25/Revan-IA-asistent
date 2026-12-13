# REVAN — Asistente de Escritorio con IA

![Windows](https://img.shields.io/badge/OS-Windows%2010%2F11-0078D6?style=flat-square&logo=windows&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%2B%20WebSocket-009688?style=flat-square&logo=fastapi&logoColor=white)
![NVIDIA NIM](https://img.shields.io/badge/LLM-NVIDIA%20NIM-76B900?style=flat-square&logo=nvidia&logoColor=white)
![Three.js](https://img.shields.io/badge/3D-Three.js%20%2B%20Globe.gl-000000?style=flat-square&logo=threedotjs&logoColor=white)

<img width="820" height="680" alt="image" src="https://github.com/user-attachments/assets/e876d202-e6d8-466b-bbcb-2f0894d00847" />

Asistente personal por voz y texto para Windows, con orquestación por LLM (**NVIDIA NIM**), control nativo del sistema operativo, agentes especializados (código, imágenes, modelado paramétrico 3D, deliberación multi-agente en 3D, análisis forense de archivos, electrónica y geolocalización 3D) y un dashboard web táctico en tiempo real.

> **Documentación técnica de arquitectura:** [`ARQUITECTURA.md`](./ARQUITECTURA.md)  
> **Lista completa de comandos de voz:** [`test/comandos.txt`](./test/comandos.txt)

---

## Qué hace

- **Control de escritorio por voz:** Abre aplicaciones y videojuegos, crea carpetas (detectando rutas reales incluso si Escritorio está redirigido por OneDrive), genera documentos Word y hojas de Excel con contenido estructurado y gestiona ventanas.
- **Zona de Análisis de Archivos y Cuarentena:** Aísla documentos subidos (hasta 25 MB) en cuarentena (`Documentos_REVAN/cuarentena`), ejecuta inspección de cabeceras binarias (*magic bytes*) frente a extensión, detecta macros en Office o scripts embebidos en PDF, escanea con **Microsoft Defender** sin ejecutar el archivo y resume o responde preguntas sobre documentos seguros (`.pdf`, `.docx`, `.txt`, `.md`, `.csv`, `.json`, `.py`) con NVIDIA NIM.
- **El Taller 3D (CAD Paramétrico & Exportación STL):** Mesa holográfica interactiva en 3D donde puedes describir piezas por voz o texto (*"Revan, forja un soporte para celular"*), editar primitivas paramétricas en milímetros (`caja`, `cilindro`, `esfera`, `cono`), guardar diseños en `Documentos_REVAN/taller` y exportar modelos en formato `.STL` listos para impresión 3D.
- **La Sala de Agentes (Mindscape Citadel 3D):** Consejo táctico multi-agente en un escenario 3D interactivo (`Three.js` con shaders Fresnel y post-procesado *Bloom*) donde **REVAN**, **Coder Agent**, **Creative Agent**, **Action Agent**, **Inspector** y **Firewall // SEC** debaten por rondas en vivo vía WebSocket, con enfoque automático de cámara, síntesis de voz opcional y envío directo de resoluciones hacia Coder Agent o El Taller 3D.
- **Correo electrónico:** Lee, resume y redacta correos mediante IMAP/SMTP, exigiendo confirmación explícita antes de realizar cualquier envío.
- **WhatsApp inteligente:** Prepara y envía mensajes (vía Android con ADB/USB o mediante WhatsApp Desktop en PC), siempre con confirmación de dos pasos y sin pulsar *Enter* a ciegas.
- **Coder Agent:** Genera y ejecuta scripts en Python bajo demanda con sandbox y confirmación obligatoria cuando el código toca archivos, red o puertos serie/hardware; también genera sketches de Arduino listos para el IDE.
- **Creative Agent:** Genera ilustraciones e imágenes con IA (NVIDIA NIM, con conmutación automática a Pollinations AI como respaldo gratuito) y sintetiza la proyección holográfica de la *Verdadera Forma* en el Núcleo 3D.
- **World Explorer 3D:** Globo holográfico interactivo (`Globe.gl`) integrado al dashboard; triangula cualquier ciudad, monumento o coordenada cruda (`lat, lng`) vía OpenStreetMap Nominatim, enriquece la vista previa con fotografía y resumen de Wikipedia y genera enlaces directos a Google Maps y Street View 360°.
- **Electrónica:** Detecta placas Arduino/ESP32 conectadas por puerto COM/WMI, lee telemetría serial y envía comandos con confirmación de seguridad.
- **Cámara y visión:** Análisis visual puntual (*"qué ves"*), modo de vigilancia continua con alertas por voz y control gestual de la esfera 3D con la mano.
- **Red y seguridad:** Diagnóstico de IP/latencia, test de velocidad, escaneo de puertos y detección de dispositivos intrusos en la red local.
- **Dashboard web en vivo (`http://127.0.0.1:8000`):** Vista táctica general, esfera 3D reactiva al audio (con modo *Verdadera Forma*), globo World Explorer 3D, mesa de El Taller 3D, Sala de Agentes 3D, Zona de Análisis de Archivos, consolas dedicadas sin voz para Coder/Creative Agent y panel de rendimiento en tiempo real (CPU/RAM, actividad por agente y uso por módulo).
- **Skills (en desarrollo):** Sistema de playbooks en Markdown (`skills/*.md`) diseñados para inyectarse dinámicamente al LLM según el contexto del comando sin inflar el historial. *(Actualmente en fase experimental; se habilitará por completo en próximas versiones).*

## Qué NO hace (todavía)

- **Sin integración con Discord ni redes sociales:** La carpeta `src/Social/` existe únicamente como placeholder.
- **Solo Windows:** Depende de APIs nativas de Windows (`os.startfile`, `cmd /c start`, WMI, Microsoft Defender `MpCmdRun.exe`, manejo de ventanas Win32); no es compatible con Linux ni macOS.
- **Sin suite de tests automatizados:** Las pruebas actuales son manuales desde consola/dashboard.

---

## Estructura del proyecto

```text
Asistente Revan/
├── main.py                      # Orquestador principal (voz, router local, hilos daemon)
├── requeriments.txt             # Dependencias Python (mantener este nombre exacto)
├── ARQUITECTURA.md              # Diagramas y flujo interno del sistema
├── config/                      # [Crear manualmente] Credenciales y ajustes locales
│   ├── credentials.json
│   └── settings.json
├── docker/                      # Docker Compose para levantar PostgreSQL rápidamente
├── skills/                      # Playbooks Markdown para el LLM
├── test/
│   └── comandos.txt             # Hoja de referencia de comandos reconocidos
└── src/
    ├── Archivos/                # Cuarentena, inspección con Defender y análisis de documentos
    ├── Automation/              # Control de apps, navegador, Office, videojuegos
    ├── Camara/                  # Visión IA, vigilancia continua y control gestual de esfera
    ├── Coder_agent/             # Generación y ejecución controlada de código
    ├── Core/                    # NimClient (LLM), Elevenlabs_client (TTS), utilidades
    ├── Creative_agent/          # Generación de imágenes IA y avatar holográfico
    ├── Database/                # PostgreSQL (init, tablas, memoria) + .env [Crear]
    ├── Electronics components/  # Comunicación serial Arduino/ESP32
    ├── Emails/                  # Cliente IMAP/SMTP y redacción asistida
    ├── Gui/styles/              # Hojas de estilo CSS del dashboard HUD
    ├── Interfaces/              # Servidor FastAPI/WebSocket + frontend web/*.html, *.js
    ├── Maps/                    # Servicio cartográfico World Explorer (OSM + Wikipedia)
    ├── Network/                 # Diagnóstico de red, speedtest y escaneo de dispositivos
    ├── Phone/                   # Integración WhatsApp (ADB + Desktop) + .env [Crear]
    ├── Productividad/           # Métricas en vivo de hardware, agentes y módulos
    ├── Sala_agentes/            # Consejo multi-agente 3D y deliberación por rondas
    ├── Security/                # Confirmación 2FA, sandbox, rate limiting y auditoría
    └── Taller_modelos/          # Diseño paramétrico 3D con IA, almacenamiento y exportador STL
```

---

## Requisitos previos

1. **Sistema operativo:** Windows 10 o Windows 11 (con Microsoft Defender activo para el escaneo en cuarentena de la Zona de Archivos).
2. **Python 3.11 o superior** (asegúrate de marcar *"Add Python to PATH"* durante la instalación).
3. **PostgreSQL 14+:** Puedes instalarlo de forma nativa en Windows o levantarlo con el `docker-compose.yml` incluido en `docker/` (ver [`docker/README.md`](./docker/README.md)).
4. **`ffmpeg` instalado a nivel de sistema:** Indispensable para la captura y reconocimiento de canciones. Puedes instalarlo rápidamente desde PowerShell o CMD con:
   ```bash
   winget install Gyan.FFmpeg
   ```
   *(Reinicia la terminal tras instalarlo para que reconozca el comando `ffmpeg` en el `PATH`).*
5. **API Key de NVIDIA NIM:** Necesaria para el razonamiento del LLM, generación de código, imágenes, diseño 3D en El Taller, deliberación en La Sala de Agentes y resumen de documentos (puedes obtenerla en [build.nvidia.com](https://build.nvidia.com)).
6. **Hardware y extras opcionales:**
   - **Micrófono y salida de audio:** Requeridos para interactuar por voz y reproducir las respuestas habladas.
   - **Servidor de clonación de voz local (opcional):** Compatible con la API de OpenAI en `http://127.0.0.1:3900/v1/audio/speech` (ej. OmniVoice Studio). Si no está activo, REVAN conmuta automáticamente a **Microsoft Edge TTS** sin requerir configuración extra.
   - **ADB (`platform-tools`) en el `PATH` (opcional):** Solo si deseas que REVAN lance WhatsApp directamente en tu teléfono Android conectado por USB.

---

## Instalación paso a paso

### 1. Clonar el repositorio e instalar dependencias

```bash
git clone <url-de-tu-repositorio>
cd "Asistente Revan"

python -m venv venv
venv\Scripts\activate

pip install --upgrade pip
pip install -r requeriments.txt
```

> **Nota importante:** El archivo de dependencias se llama `requeriments.txt` en el repositorio. No lo renombres para mantener compatibilidad con los scripts y documentación del proyecto.

### 2. Preparar la base de datos PostgreSQL

Asegúrate de tener el servicio de PostgreSQL encendido antes de iniciar REVAN:

- **Opción A (con Docker):**
  ```bash
  cd docker
  docker-compose up -d
  cd ..
  ```
- **Opción B (PostgreSQL instalado en Windows):** Verifica que el servicio `postgresql-x64-*` esté iniciado en `services.msc` y ten a la mano la contraseña del usuario `postgres`. REVAN creará automáticamente la base de datos `asistente_revan` y sus 4 tablas en el primer arranque.

### 3. Configurar credenciales y variables de entorno

Por seguridad, ningún archivo de claves o contactos se sube al repositorio. Crea la carpeta `config` y los siguientes cuatro archivos antes de arrancar:

```bash
mkdir config
```

#### A. `config/credentials.json`
```json
{
  "NVIDIA_NIM_API_KEY": "nvapi-tu-api-key-principal",
  "NVIDIA_NIM_RESPALDO_KEY": "nvapi-opcional-segunda-key-de-respaldo",
  "EMAIL_USER": "tu-correo@gmail.com",
  "EMAIL_PASSWORD": "tu-contraseña-de-aplicacion-de-16-letras"
}
```
> Si usas Gmail, `EMAIL_PASSWORD` debe ser una **Contraseña de aplicación** generada desde la seguridad de tu cuenta de Google (con verificación en 2 pasos activa), no tu contraseña normal. Si no usarás correo, puedes dejar esos dos campos vacíos (`""`).

#### B. `config/settings.json`
```json
{
  "USER_NAME": "Señor"
}
```
> Define cómo se dirigirá REVAN hacia ti (opcionalmente también admite `MODELO_ARCHIVOS`, `MODELO_TALLER` y `MODELO_SALA` para personalizar el modelo NIM usado en esos módulos). Si omites este archivo, usará `"Señor"` por defecto.

#### C. `src/Database/.env`
```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=tu-password-de-postgres
DB_NAME=asistente_revan
```

#### D. `src/Phone/.env`
Agrega una línea por cada contacto al que quieras enviar mensajes de WhatsApp por voz:
```env
CONTACTO_JUAN=5213312345678
CONTACTO_MAMA=5213387654321
```
> **Formato de contactos:** El nombre después de `CONTACTO_` debe escribirse en **MAYÚSCULAS, sin acentos y con guion bajo (`_`) en lugar de espacios**. El número debe incluir el código de país sin el símbolo `+`.

### 4. Arrancar REVAN

Con el entorno virtual activado (`venv\Scripts\activate`):

```bash
python main.py
```

En el primer arranque, `main.py` inicializará automáticamente la base de datos, levantará el servidor FastAPI en el puerto `8000`, abrirá el dashboard en tu navegador (`http://127.0.0.1:8000`) y activará la escucha continua por micrófono.

---

## Uso

REVAN escucha de forma continua y activa su procesamiento al escuchar la palabra clave **"Revan"** al inicio de la frase (por ejemplo: *"Revan, abre Word"*, *"Revan, forja un soporte para celular"* o *"Revan, ubica Kioto en el globo"*). Una vez que le hablas, mantiene abierto un canal de conversación durante **18 segundos** en el que puedes encadenar órdenes sin repetir su nombre.

Consulta [`test/comandos.txt`](./test/comandos.txt) para ver el catálogo completo de comandos, palabras de confirmación y límites por minuto.

### Vistas del Dashboard Web

| Vista | URL | Descripción |
|---|---|---|
| **Panel General (Vista Táctica)** | `http://127.0.0.1:8000` | Roster de agentes, telemetría WebSocket, barra de comandos, esfera 3D (y *Verdadera Forma*) y acceso a módulos. |
| **La Sala de Agentes (3D)** | `http://127.0.0.1:8000/modulos/sala` | Consejo multi-agente en escena 3D con debate en vivo, voz sintetizada y exportación a Coder/Taller. |
| **El Taller 3D** | `http://127.0.0.1:8000/modulos/taller` | Mesa holográfica 3D para diseñar piezas paramétricas por texto/voz, editar geometrías y exportar a `.STL`. |
| **Zona de Análisis de Archivos** | `http://127.0.0.1:8000/modulos/archivos` | Cuarentena, inspección forense con Windows Defender y análisis inteligente de documentos. |
| **World Explorer 3D** | `http://127.0.0.1:8000/?vista=world` | Globo terráqueo interactivo 3D con buscador global, coordenadas y enlaces a Google Maps. |
| **Ficha Módulo World Explorer** | `http://127.0.0.1:8000/modulos/world` | Documentación interactiva y ejemplos de comandos de geolocalización. |
| **Coder Agent (sin voz)** | `http://127.0.0.1:8000/coder` | Terminal dedicada para generar y probar código en silencio sin salida de voz. |
| **Creative Agent (sin voz)** | `http://127.0.0.1:8000/creative` | Lienzo dedicado para generar imágenes a partir de prompts de texto. |
| **Productividad / Rendimiento** | `http://127.0.0.1:8000/modulos/training` | Gráficas en tiempo real de CPU/RAM, actividad por agente y módulos más usados. |

#### Capturas de la interfaz

**Panel General (Vista Táctica)**
<img width="920" height="880" alt="image" src="https://github.com/user-attachments/assets/205ed79f-9bf1-4023-917d-06b2b8de6e11" />

**Coder Agent (interfaz dedicada)**
<img width="920" height="880" alt="image" src="https://github.com/user-attachments/assets/069878c1-4375-438e-8fe7-a0ce0300a7ff" />

**Creative Agent (interfaz dedicada)**
<img width="920" height="880" alt="image" src="https://github.com/user-attachments/assets/bee2704e-2120-452c-965f-2aba30b6f23b" />

**Rendimiento en vivo**
<img width="920" height="880" alt="image" src="https://github.com/user-attachments/assets/9dcac5ca-a3e0-400c-b023-33ccf98752ec" />

**Módulo de exploración (interfaz dedicada)**
<img width="920" height="880" alt="image" src="https://github.com/user-attachments/assets/55eeb12c-8c04-45d1-9e32-ed84fc6a88a0" />

**Módulo de análisis de archivos (interfaz dedicada)**
<img width="920" height="880" alt="image" src="https://github.com/user-attachments/assets/8e64625d-9e8f-46d5-ad56-f2999febceef" />

**Módulo de creación 3D (interfaz dedicada)**
<img width="920" height="880" alt="image" src="https://github.com/user-attachments/assets/7768ae90-ad9a-4f0c-b93a-9d5d102da5e4" />

**sala de agentes (interfaz dedicada)**
<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/7ae15716-1083-41f9-87cb-d5ed6a978f8e" />


---

## Seguridad

REVAN ejecuta código, manipula archivos y envía comunicaciones reales, por lo que incorpora varias capas de protección:

- **Confirmación de dos pasos (TTL de 45–60s):** Toda acción irreversible (enviar WhatsApp/correo, ejecutar código con acceso a disco/red/hardware o accionar componentes electrónicos por serial) requiere una confirmación explícita corta antes de ejecutarse.
- **Cuarentena e inspección forense de archivos:** Todo archivo analizado se escribe aislado como `.bloqueado` en `Documentos_REVAN/cuarentena`, valida su cabecera binaria (*magic bytes*) frente a su extensión, se escanea con Microsoft Defender (`MpCmdRun.exe`) y nunca se ejecuta.
- **Kill-switch global:** Decir *"Revan, para todo"* o *"alto total"* cancela de inmediato cualquier envío pendiente y detiene la vigilancia de cámara o el control de la esfera.
- **Sandbox y control de origen API:** Lista blanca de comandos permitidos, saneo de rutas dentro del directorio de usuario y verificación de cabecera/origen (`X-Revan`) en los endpoints internos del servidor.
- **Rate limiting por categoría:** Límite de solicitudes por minuto en WhatsApp, correo, código, imágenes, documentos y Sala de Agentes para frenar bucles accidentales.
- **Auditoría real en PostgreSQL:** Cada acción queda registrada en `historial_interacciones` y alimenta directamente las métricas del dashboard.
- **Defensa contra prompt injection:** Tanto el contenido de los correos electrónicos como el texto extraído de documentos analizados se aíslan como dato externo para impedir que ejecuten instrucciones ocultas.

---

## Solución de problemas comunes

- **Error de conexión a PostgreSQL al iniciar:** Verifica que el contenedor Docker o el servicio nativo de PostgreSQL esté corriendo y que los datos en `src/Database/.env` coincidan con tu contraseña.
- **Falla al instalar `PyAudio` en `pip install -r requeriments.txt`:** En Windows, si no tienes compiladores C++ instalados, ejecuta `pip install pipwin && pipwin install pyaudio` o instala el wheel precompilado correspondiente a tu versión de Python.
- **El reconocimiento de canciones no responde:** Comprueba abriendo una terminal nueva y ejecutando `ffmpeg -version` que `ffmpeg` esté correctamente agregado a las variables de entorno del sistema.
- **Puerto `8000` ocupado:** Cierra cualquier instancia previa de `python main.py` desde el Administrador de tareas antes de volver a arrancarlo.

---

## Estado del proyecto

Honestamente, ya es bastante funcional y se utiliza a diario, habiéndose construido de forma iterativa. Cuenta con una capa de seguridad sólida (confirmación en dos pasos, cuarentena con Windows Defender, sandbox, auditoría en base de datos y rate limiting) poco habitual en asistentes personales de escritorio, aunque aún carece de prácticas formales de producción: no tiene tests automatizados, combina `print()` con `logging` y almacena las credenciales en JSON/`.env` en texto plano. Es estable y confiable para uso personal en una máquina local, pero requiere endurecimiento adicional antes de exponerse en red o entornos multiusuario.
