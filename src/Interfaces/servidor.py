import os
import sys
import json
import asyncio
import uvicorn
from contextlib import asynccontextmanager
from fastapi import FastAPI, Header, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

conexiones_activas: set[WebSocket] = set()
loop_real_servidor = None
manejador_comando_texto_callback = None
manejador_comando_coder_callback = None
manejador_comando_creative_callback = None

ORIGENES_PERMITIDOS = {
    "http://127.0.0.1:8000",
    "http://localhost:8000",
}


def _resolver_raiz_src() -> str:
    """Devuelve la ruta de src/ tanto en desarrollo como en binario compilado."""
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        ruta_bundle = os.path.join(meipass, "src")
        if os.path.isdir(ruta_bundle):
            return ruta_bundle
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _resolver_carpeta_creatividad() -> str:
    """Obtiene la ruta real de Escritorio/Creatividad_REVAN para servirla de forma estática."""
    try:
        from src.Services.os_service import obtener_ruta_escritorio
        escritorio = obtener_ruta_escritorio()
    except Exception:
        escritorio = os.path.join(os.path.expanduser("~"), "Desktop")
    carpeta = os.path.join(escritorio, "Creatividad_REVAN")
    os.makedirs(carpeta, exist_ok=True)
    return carpeta


@asynccontextmanager
async def lifespan(app_fastapi: FastAPI):
    global loop_real_servidor
    loop_real_servidor = asyncio.get_running_loop()
    print("[Servidor Web]: Event Loop de FastAPI vinculado con éxito.")
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(ORIGENES_PERMITIDOS),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Revan"],
)

# Mapeo Absoluto Adaptado al Árbol de Trabajo Real y Empaquetado
RAIZ_SRC = _resolver_raiz_src()
CARPETA_INTERFACES = os.path.join(RAIZ_SRC, "Interfaces")
CARPETA_WEB = os.path.join(CARPETA_INTERFACES, "web")
CARPETA_STYLES = os.path.join(RAIZ_SRC, "Gui", "styles")
CARPETA_SOUNDS = os.path.join(RAIZ_SRC, "Sounds")
CARPETA_CREATIVIDAD = _resolver_carpeta_creatividad()

if os.path.exists(CARPETA_WEB):
    app.mount("/static", StaticFiles(directory=CARPETA_WEB), name="static")

if os.path.exists(CARPETA_STYLES):
    app.mount("/styles", StaticFiles(directory=CARPETA_STYLES), name="styles")

if os.path.exists(CARPETA_SOUNDS):
    app.mount("/src/Sounds", StaticFiles(directory=CARPETA_SOUNDS), name="sounds")

if os.path.exists(CARPETA_CREATIVIDAD):
    app.mount("/creatividad", StaticFiles(directory=CARPETA_CREATIVIDAD), name="creatividad")


# --- FUNCIÓN AUXILIAR PARA SERVIR HTMLs ---
def servir_html_modulo(nombre_archivo: str):
    """Carga y retorna un archivo HTML existente en la carpeta web."""
    ruta_archivo = os.path.join(CARPETA_WEB, nombre_archivo)
    if os.path.exists(ruta_archivo):
        with open(ruta_archivo, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    return HTMLResponse(
        content=f"<h1>Error: {nombre_archivo} no encontrado en src/Interfaces/web</h1>",
        status_code=404,
    )


# --- EL TALLER: /modulos/taller y /api/taller ---
try:
    from src.Taller_modelos.rutas import router as router_taller
except ImportError:
    from src.Taller_modelos import router as router_taller

app.include_router(router_taller)


class SolicitudDestinoMundo(BaseModel):
    lugar: str
    pais_o_zona: str = ""
    motivo: str = ""


# --- RUTAS PRINCIPALES DE NAVEGACIÓN ---
@app.get("/")
async def obtener_dashboard():
    return servir_html_modulo("dashboard.html")


@app.get("/esfera")
async def obtener_index():
    return servir_html_modulo("index.html")


@app.get("/coder")
async def obtener_coder():
    return servir_html_modulo("coder_interface.html")


@app.get("/creative")
async def obtener_creative():
    return servir_html_modulo("creative_interface.html")


@app.get("/coder_interface.html")
async def obtener_coder_interface():
    return servir_html_modulo("coder_interface.html")


@app.get("/creative_interface.html")
async def obtener_creative_interface():
    return servir_html_modulo("creative_interface.html")


# --- RUTAS DE INFORMACIÓN DE MÓDULOS ---
@app.get("/modulos/archivos")
async def info_archivos():
    return servir_html_modulo("info_archivos.html")


@app.post("/api/archivos")
async def analizar_archivo_api(
    request: Request,
    nombre: str = Query(..., min_length=1, max_length=255),
    pregunta: str = Query("", max_length=500),
    x_revan: str | None = Header(default=None),
):
    if x_revan != "1":
        raise HTTPException(status_code=403, detail="Cabecera de seguridad inválida.")

    try:
        from src.Archivos.ingesta import MAX_BYTES, ingresar
    except ImportError as e:
        raise HTTPException(
            status_code=501,
            detail=f"Módulo de ingesta de archivos no disponible: {e}",
        )

    datos = await request.body()
    if not datos:
        raise HTTPException(status_code=400, detail="El archivo está vacío.")
    if len(datos) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="El archivo supera el límite de 25 MB.")

    respuesta = await run_in_threadpool(
        ingresar,
        datos=datos,
        nombre=nombre,
        pregunta=pregunta,
    )
    return {"ok": True, "respuesta": respuesta}


@app.get("/modulos/camera")
async def info_camera():
    return servir_html_modulo("info_camara.html")


@app.get("/modulos/databases")
async def info_databases():
    return servir_html_modulo("info_databases.html")


@app.get("/modulos/mails")
async def info_mails():
    return servir_html_modulo("info_mails.html")


@app.get("/modulos/network")
async def info_network():
    return servir_html_modulo("info_network.html")


@app.get("/modulos/phone")
async def info_phone():
    return servir_html_modulo("info_phone.html")


@app.get("/modulos/sounds")
async def info_sounds():
    return servir_html_modulo("info_sounds.html")


@app.get("/modulos/training")
async def info_training():
    return servir_html_modulo("info_training.html")


@app.get("/modulos/automation")
async def info_automation():
    return servir_html_modulo("info_automation.html")


@app.get("/modulos/security")
async def info_security():
    return servir_html_modulo("info_security.html")


@app.get("/modulos/social")
async def info_social():
    return servir_html_modulo("info_social.html")


@app.get("/modulos/inspector")
async def info_inspector():
    return servir_html_modulo("info_inspector.html")


@app.get("/modulos/electronics")
async def info_electronics():
    return servir_html_modulo("info_electronics.html")


@app.get("/modulos/world")
async def info_world():
    return servir_html_modulo("info_world.html")


@app.post("/api/world-explorer/buscar")
async def api_buscar_destino_mundo(body: SolicitudDestinoMundo):
    from src.Maps.explorer_service import buscar_y_preparar_destino
    resultado = await run_in_threadpool(
        buscar_y_preparar_destino,
        lugar=body.lugar,
        motivo=body.motivo,
        pais_o_zona=body.pais_o_zona,
    )
    if resultado.get("ok"):
        transmitir_destino_mundo_desde_hilo_externo(resultado["payload"])
    return resultado

class SolicitudSalaConsejo(BaseModel):
    tema: str
    participantes: list[str] | None = None
    rondas: int = 2


@app.get("/modulos/sala")
async def info_sala():
    return servir_html_modulo("info_sala.html")


@app.get("/api/sala/agentes")
async def api_listar_agentes_sala(x_revan: str | None = Header(default=None)):
    if x_revan != "1":
        raise HTTPException(status_code=403, detail="Cabecera de seguridad inválida.")
    from src.Sala_agentes.consejo import AGENTES
    return {"agentes": list(AGENTES.values())}


@app.post("/api/sala/deliberar")
async def api_deliberar_sala(
    body: SolicitudSalaConsejo,
    x_revan: str | None = Header(default=None),
):
    if x_revan != "1":
        raise HTTPException(status_code=403, detail="Cabecera de seguridad inválida.")

    from starlette.concurrency import run_in_threadpool
    from src.Sala_agentes.consejo import deliberar_consejo

    try:
        return await run_in_threadpool(
            deliberar_consejo,
            body.tema,
            body.participantes,
            body.rondas,
            transmitir_evento_sala_desde_hilo_externo,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        print(f"[Sala Agentes]: {e}")
        raise HTTPException(status_code=502, detail="No se pudo completar la sesión del Consejo.")


# --- REGISTRO DE MANEJADORES ---
def registrar_manejador_comando_texto(callback):
    """Permite a main.py registrar la función que procesará los textos enviados desde el chat del Dashboard."""
    global manejador_comando_texto_callback
    manejador_comando_texto_callback = callback


def registrar_manejador_comando_coder(callback):
    """Registra la función que procesa comandos escritos en la terminal de la página dedicada del Coder Agent (/coder)."""
    global manejador_comando_coder_callback
    manejador_comando_coder_callback = callback


def registrar_manejador_comando_creative(callback):
    """Registra la función que procesa prompts escritos en la página dedicada del Creative Agent (/creative)."""
    global manejador_comando_creative_callback
    manejador_comando_creative_callback = callback


# --- WEBSOCKET UNIFICADO ---
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    global loop_real_servidor

    # Validación estricta de Origin antes de aceptar la conexión (mitiga CSWSH)
    origin = websocket.headers.get("origin")
    if origin not in ORIGENES_PERMITIDOS:
        print(f"[WebSocket Seguridad]: Conexión rechazada desde origen no autorizado: '{origin}'")
        await websocket.close(code=1008)
        return

    if loop_real_servidor is None:
        try:
            loop_real_servidor = asyncio.get_running_loop()
        except RuntimeError:
            pass

    await websocket.accept()
    conexiones_activas.add(websocket)
    print("[WebSocket]: Cliente (Dashboard/Esfera/Coder/Creative/Productividad) conectado al canal de control.")

    try:
        while True:
            data_raw = await websocket.receive_text()
            try:
                data = json.loads(data_raw)
                tipo_mensaje = data.get("type")

                # Comando de texto enviado desde el chat general del Dashboard
                if tipo_mensaje in ["text_command", "comando_texto"]:
                    prompt = data.get("content") or data.get("texto")
                    print(f"[WebSocket Text]: Orden recibida desde UI -> '{prompt}'")

                    if manejador_comando_texto_callback and prompt:
                        if asyncio.iscoroutinefunction(manejador_comando_texto_callback):
                            asyncio.create_task(manejador_comando_texto_callback(prompt))
                        else:
                            manejador_comando_texto_callback(prompt)

                elif tipo_mensaje == "coder_command":
                    prompt = data.get("content")
                    print(f"[WebSocket Coder]: Orden recibida desde UI dedicada -> '{prompt}'")

                    if manejador_comando_coder_callback and prompt:
                        if asyncio.iscoroutinefunction(manejador_comando_coder_callback):
                            asyncio.create_task(manejador_comando_coder_callback(prompt))
                        else:
                            manejador_comando_coder_callback(prompt)

                elif tipo_mensaje == "creative_command":
                    prompt = data.get("content")
                    print(f"[WebSocket Creative]: Orden recibida desde UI dedicada -> '{prompt}'")

                    if manejador_comando_creative_callback and prompt:
                        if asyncio.iscoroutinefunction(manejador_comando_creative_callback):
                            asyncio.create_task(manejador_comando_creative_callback(prompt))
                        else:
                            manejador_comando_creative_callback(prompt)

            except json.JSONDecodeError:
                pass
            except Exception as e:
                print(f"[WebSocket]: Error procesando el mensaje: {e}")

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[WebSocket]: Conexión cerrada por error: {e}")
    finally:
        conexiones_activas.discard(websocket)
        print("[WebSocket]: Cliente desconectado.")


async def cambiar_estado_esfera(estado: str, color_hex: str):
    if not conexiones_activas:
        return
    paquete = json.dumps({"tipo": "estado", "estado": estado, "color": color_hex})
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)


async def actualizar_manipulacion_esfera(rot_x: float, rot_y: float, escala: float):
    if not conexiones_activas:
        return
    paquete = json.dumps({"tipo": "manipulacion", "rotX": rot_x, "rotY": rot_y, "escala": escala})
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)


async def actualizar_chat_dashboard(rol: str, texto: str):
    """Envía mensajes del historial de conversación al Dashboard web."""
    if not conexiones_activas:
        return
    paquete = json.dumps({"tipo": "chat", "rol": rol, "texto": texto})
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)


async def enviar_respuesta_coder(texto: str):
    """Envía el resultado del Coder Agent de vuelta a la terminal de /coder."""
    if not conexiones_activas:
        return
    paquete = json.dumps({"tipo": "coder_response", "texto": texto})
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)


async def enviar_respuesta_creative(texto: str):
    """Envía el resultado del Creative Agent de vuelta al canvas de /creative."""
    if not conexiones_activas:
        return
    paquete = json.dumps({"tipo": "creative_response", "texto": texto})
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)


async def actualizar_rendimiento(datos: dict):
    """Envía el snapshot de rendimiento (hardware/agentes/módulos) al dashboard."""
    if not conexiones_activas:
        return
    paquete = json.dumps({"tipo": "rendimiento_update", "datos": datos})
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)


async def mostrar_destino_mundo(datos: dict):
    """Envía las coordenadas y vista previa del módulo World Explorer al dashboard."""
    if not conexiones_activas:
        return
    paquete = json.dumps({"tipo": "world_explorer_preview", "destino": datos, **datos})
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)


async def cambiar_verdadera_forma_esfera(activar: bool, imagen_url: str = "/static/revan_true_form.png"):
    if not conexiones_activas:
        return
    paquete = json.dumps({
        "tipo": "revelar_forma" if activar else "ocultar_forma",
        "imagen_url": imagen_url,
    })
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)


def transmitir_desde_hilo_externo(estado: str, color_hex: str):
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(cambiar_estado_esfera(estado, color_hex), loop_real_servidor)


def transmitir_manipulacion_desde_hilo_externo(rot_x: float, rot_y: float, escala: float = 1.0):
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(actualizar_manipulacion_esfera(rot_x, rot_y, escala), loop_real_servidor)


def transmitir_chat_desde_hilo_externo(rol: str, texto: str):
    """Puente multihilo para enviar respuestas de los agentes hacia la interfaz web."""
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(actualizar_chat_dashboard(rol, texto), loop_real_servidor)


def transmitir_respuesta_coder_desde_hilo_externo(texto: str):
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(enviar_respuesta_coder(texto), loop_real_servidor)


def transmitir_respuesta_creative_desde_hilo_externo(texto: str):
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(enviar_respuesta_creative(texto), loop_real_servidor)


def transmitir_rendimiento_desde_hilo_externo(datos: dict):
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(actualizar_rendimiento(datos), loop_real_servidor)


def transmitir_destino_mundo_desde_hilo_externo(datos: dict):
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(mostrar_destino_mundo(datos), loop_real_servidor)

async def emitir_evento_sala(evento: dict):
    if not conexiones_activas:
        return
    paquete = json.dumps(evento)
    for ws in list(conexiones_activas):
        try:
            await ws.send_text(paquete)
        except Exception:
            conexiones_activas.discard(ws)

def transmitir_evento_sala_desde_hilo_externo(evento: dict):
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(emitir_evento_sala(evento), loop_real_servidor)

def transmitir_verdadera_forma_desde_hilo_externo(activar: bool = True, imagen_url: str = "/static/revan_true_form.png"):
    global loop_real_servidor
    if loop_real_servidor and loop_real_servidor.is_running():
        asyncio.run_coroutine_threadsafe(cambiar_verdadera_forma_esfera(activar, imagen_url), loop_real_servidor)


def iniciar_servidor_ui():
    config = uvicorn.Config(app=app, host="127.0.0.1", port=8000, log_level="warning")
    return uvicorn.Server(config)