import re
import os
import time
import json
import base64
from pathlib import Path
import requests
from openai import OpenAI, RateLimitError, APIStatusError

from src.Security.rate_limiter import permitir_accion
from src.Security.auditoria import registrar_evento, NIVEL_INFO, NIVEL_ADVERTENCIA

_LLAVES_PERMITIDAS = {"CREATIVE_API_KEY", "NVIDIA_NIM_API_KEY", "NVIDIA_API_KEY"}
_MODELO_POR_DEFECTO = "meta/llama-3.3-70b-instruct"

TIMEOUT_CHAT_CREATIVO = float(os.getenv("CREATIVE_CHAT_TIMEOUT", "14.0"))
TIMEOUT_IMAGEN_NVIDIA = float(os.getenv("CREATIVE_IMG_TIMEOUT", "12.0"))
TIMEOUT_IMAGEN_FALLBACK = float(os.getenv("CREATIVE_FALLBACK_TIMEOUT", "30.0"))

# Si NVIDIA falla al crear una imagen, se usa el respaldo durante 10 minutos
_nvidia_imagen_fallo = 0.0


def _leer_config_creativa() -> dict:
    """Lee únicamente las credenciales y modelo necesarios desde 'config/*.json' sin contaminar os.environ."""
    base_dir = Path(__file__).resolve().parent.parent.parent
    carpeta_config = base_dir / "config"
    config = {}

    if carpeta_config.exists() and carpeta_config.is_dir():
        for archivo in carpeta_config.glob("*.json"):
            try:
                with open(archivo, "r", encoding="utf-8") as f:
                    datos = json.load(f)
                    if isinstance(datos, dict):
                        for clave, valor in datos.items():
                            if isinstance(valor, str) and valor.strip():
                                if clave in _LLAVES_PERMITIDAS or clave in {"CREATIVE_MODEL", "LLM_MODEL"}:
                                    config[clave] = valor.strip()
            except Exception:
                pass
    return config


def _obtener_api_key(api_key: str = None) -> str:
    cfg = _leer_config_creativa()
    return (
        api_key
        or os.getenv("CREATIVE_API_KEY")
        or cfg.get("CREATIVE_API_KEY")
        or os.getenv("NVIDIA_NIM_API_KEY")
        or cfg.get("NVIDIA_NIM_API_KEY")
        or os.getenv("NVIDIA_API_KEY")
        or cfg.get("NVIDIA_API_KEY")
        or ""
    ).strip()


def _obtener_modelo(modelo_param: str = None) -> str:
    if modelo_param:
        return modelo_param
    cfg = _leer_config_creativa()
    return cfg.get("CREATIVE_MODEL") or cfg.get("LLM_MODEL") or _MODELO_POR_DEFECTO


_SYSTEM_PROMPT_CREATIVE = (
    "Eres el módulo creativo de REVAN. Genera ideas, historias, conceptos "
    "o textos creativos según la solicitud del usuario. Sé original, conciso y "
    "ve directo al grano sin introducciones innecesarias ni rellenos. "
    "No menciones la ruta de la carpeta ni la ubicación del archivo, solo entrega el contenido generado."
)


def generar_contenido_creativo(descripcion_tarea: str, api_key: str = None,
                               modelo: str = None) -> str:
    """Genera texto creativo consumiendo el mínimo de tokens."""
    api_key = _obtener_api_key(api_key)
    if not api_key:
        raise ValueError("Falta la API key de NVIDIA NIM en la configuración.")

    modelo_final = _obtener_modelo(modelo)
    client = OpenAI(
        base_url="https://integrate.api.nvidia.com/v1",
        api_key=api_key,
        timeout=TIMEOUT_CHAT_CREATIVO,
        max_retries=1,
    )

    respuesta = client.chat.completions.create(
        model=modelo_final,
        messages=[
            {"role": "system", "content": _SYSTEM_PROMPT_CREATIVE},
            {"role": "user", "content": descripcion_tarea},
        ],
        temperature=0.7,
        max_tokens=1500,
    )

    return (respuesta.choices[0].message.content or "").strip()


def _generar_imagen_nvidia(prompt_imagen: str, api_key: str) -> str:
    """Intenta generar la imagen utilizando el endpoint de NVIDIA NIM (SD3)."""
    url = "https://ai.api.nvidia.com/v1/genai/stabilityai/stable-diffusion-3-medium"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Accept": "application/json",
        "Content-Type": "application/json",
    }

    payload = {
        "prompt": prompt_imagen,
        "mode": "text-to-image",
        "aspect_ratio": "1:1",
        "model": "sd3",
        "output_format": "jpeg",
    }

    response = requests.post(url, headers=headers, json=payload, timeout=TIMEOUT_IMAGEN_NVIDIA)

    if response.status_code == 200:
        datos = response.json()
        image_b64 = datos.get("image") or (
            datos.get("artifacts", [{}])[0].get("base64") if datos.get("artifacts") else None
        )
        if image_b64:
            return image_b64

    raise Exception(f"HTTP {response.status_code}: {response.text[:200]}")


def _generar_imagen_fallback(prompt_imagen: str) -> bytes:
    """Motor de respaldo cuando la API de NVIDIA no tiene activa la función."""
    prompt_encoded = requests.utils.quote(prompt_imagen)
    url_fallback = (
        f"https://image.pollinations.ai/prompt/{prompt_encoded}"
        f"?width=1024&height=1024&nologo=true&seed={int(time.time())}"
    )

    resp = requests.get(url_fallback, timeout=TIMEOUT_IMAGEN_FALLBACK)
    if resp.status_code == 200 and len(resp.content) > 1000:
        return resp.content
    raise Exception(f"Fallback HTTP {resp.status_code}")


def generar_imagen(prompt_imagen: str, api_key: str = None) -> str:
    if not permitir_accion("creative_agent"):
        return "Señor, alcancé el límite de generación creativa en el último minuto."

    api_key = _obtener_api_key(api_key)

    prompt_limpio = re.sub(
        r"^(revan\s+)?(crea|genera|dibuja)\s+(una\s+imagen\s+(de|sobre)|un\s+dibujo\s+(de|sobre)|imagen\s+(de|sobre))\s*",
        "",
        prompt_imagen,
        flags=re.IGNORECASE,
    ).strip()
    if not prompt_limpio:
        prompt_limpio = prompt_imagen

    contenido_bytes = None
    metodo_usado = ""
    error_nvidia = ""

    # Intento 1: NVIDIA NIM (se omite si falló hace poco)
    global _nvidia_imagen_fallo
    if api_key and time.time() - _nvidia_imagen_fallo > 600:
        try:
            image_b64 = _generar_imagen_nvidia(prompt_limpio, api_key)
            decoded = base64.b64decode(image_b64)
            if len(decoded) > 500:
                contenido_bytes = decoded
                metodo_usado = "NVIDIA NIM (Stable Diffusion 3)"
            else:
                error_nvidia = "Respuesta base64 vacía o corrupta"
        except Exception as e:
            error_nvidia = str(e)
            _nvidia_imagen_fallo = time.time()
            registrar_evento(
                modulo="creative_agent",
                accion="generar_imagen_nvidia_failed",
                resultado=f"Fallo NVIDIA API ({e}). Usando motor de respaldo...",
                nivel=NIVEL_ADVERTENCIA,
            )

    # Intento 2: Fallback
    if not contenido_bytes:
        try:
            contenido_bytes = _generar_imagen_fallback(prompt_limpio)
            metodo_usado = "Engine Respaldo (Pollinations AI)"
        except Exception as e:
            registrar_evento(
                modulo="creative_agent",
                accion="generar_imagen_fallback_failed",
                resultado=f"Error en fallback: {e}",
                nivel=NIVEL_ADVERTENCIA,
            )
            detalle_nim = f" (NIM: {error_nvidia})" if error_nvidia else ""
            return f"Señor, no fue posible sintetizar la imagen en este momento: {e}{detalle_nim}"

    # Guardar en disco
    try:
        ruta_guardado = guardar_bytes_imagen(contenido_bytes, prompt_limpio)
        nombre_archivo = os.path.basename(ruta_guardado)
        registrar_evento(
            modulo="creative_agent",
            accion="generar_imagen",
            resultado=f"Imagen generada con {metodo_usado} para '{prompt_limpio[:40]}'",
            nivel=NIVEL_INFO,
        )
        return (
            f"Señor, la imagen de '{prompt_limpio}' fue sintetizada con éxito [{metodo_usado}] "
            f"y guardada en su escritorio dentro de Creatividad_REVAN ({nombre_archivo}).\n"
            f"Vista previa: /creatividad/{nombre_archivo}"
        )
    except Exception as e:
        registrar_evento(
            modulo="creative_agent",
            accion="guardar_imagen_failed",
            resultado=f"Error al guardar imagen: {e}",
            nivel=NIVEL_ADVERTENCIA,
        )
        return f"La imagen se generó pero hubo un error al guardar en disco: {e}"


def _slug_desde_tarea(descripcion_tarea: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", descripcion_tarea.strip().lower())
    return slug.strip("_")[:40] or "creacion"


def guardar_texto_generado(contenido: str, descripcion_tarea: str) -> str:
    from src.Services.os_service import obtener_ruta_escritorio

    carpeta_destino = os.path.join(obtener_ruta_escritorio(), "Creatividad_REVAN")
    os.makedirs(carpeta_destino, exist_ok=True)

    nombre_archivo = f"{_slug_desde_tarea(descripcion_tarea)}_{time.strftime('%Y%m%d_%H%M%S')}.txt"
    ruta_completa = os.path.join(carpeta_destino, nombre_archivo)

    with open(ruta_completa, "w", encoding="utf-8") as f:
        f.write(contenido)

    return ruta_completa


def guardar_bytes_imagen(contenido_bytes: bytes, prompt_imagen: str) -> str:
    """Guarda directamente los bytes de la imagen en el Escritorio."""
    from src.Services.os_service import obtener_ruta_escritorio

    if not contenido_bytes or len(contenido_bytes) < 100:
        raise ValueError("Bytes de imagen inválidos o vacíos.")

    carpeta_destino = os.path.join(obtener_ruta_escritorio(), "Creatividad_REVAN")
    os.makedirs(carpeta_destino, exist_ok=True)

    # Detección simple de firma JPEG vs PNG para evitar extensión engañosa
    ext = ".jpg" if contenido_bytes[:2] == b"\xff\xd8" else ".png"
    nombre_archivo = f"img_{_slug_desde_tarea(prompt_imagen)}_{time.strftime('%Y%m%d_%H%M%S')}{ext}"
    ruta_completa = os.path.join(carpeta_destino, nombre_archivo)

    with open(ruta_completa, "wb") as f:
        f.write(contenido_bytes)

    return ruta_completa


def ejecutar_tarea_creativa(descripcion_tarea: str, api_key: str = None) -> str:
    """Punto de entrada principal para tareas creativas de texto."""
    if not permitir_accion("creative_agent"):
        return "Señor, alcancé el límite de generación creativa en el último minuto."

    try:
        contenido = generar_contenido_creativo(descripcion_tarea, api_key=api_key)
    except RateLimitError:
        return "Señor, alcancé el límite de solicitudes por minuto de NVIDIA NIM."
    except APIStatusError as e:
        return f"NVIDIA NIM devolvió un error, Señor (código {e.status_code}): {e}"
    except Exception as e:
        return f"No pude procesar la tarea creativa, Señor: {e}"

    if not contenido:
        return "El modelo no devolvió ningún contenido, Señor."

    try:
        guardar_texto_generado(contenido, descripcion_tarea)
    except Exception:
        pass
    return contenido


def generar_avatar_verdadera_forma(estilo: str = "", api_key: str = None) -> str:
    """Genera el holograma de la verdadera forma de REVAN estilo Ultron Prime en /static."""
    api_key = _obtener_api_key(api_key)
    detalle_extra = f", {estilo}" if estilo else ""
    prompt_avatar = (
        "Intricate robotic villain head and upper chest bust, Ultron Prime mechanical face design, "
        "sharp angular titanium skull plates, glowing menacing narrow crimson-cyan slit eyes, "
        "articulated mechanical open jaw with glowing inner energy vents and complex metallic pistons, "
        "segmented neck cables and armored shoulders, holographic wireframe blueprint projection, "
        "isolated on pure solid pitch black background #000000, symmetrical front facing portrait, "
        "medium shot showing full head and shoulders, cinematic Marvel sci-fi concept art, ultra detailed 8k"
        + detalle_extra
    )

    contenido_bytes = None
    if api_key:
        try:
            image_b64 = _generar_imagen_nvidia(prompt_avatar, api_key)
            decoded = base64.b64decode(image_b64)
            if len(decoded) > 500:
                contenido_bytes = decoded
        except Exception as e:
            registrar_evento(
                modulo="creative_agent",
                accion="avatar_nvidia_failed",
                resultado=f"Fallo NVIDIA avatar ({e}). Usando fallback...",
                nivel=NIVEL_ADVERTENCIA,
            )

    if not contenido_bytes:
        try:
            contenido_bytes = _generar_imagen_fallback(prompt_avatar)
        except Exception as e:
            registrar_evento(
                modulo="creative_agent",
                accion="avatar_fallback_failed",
                resultado=f"Fallo fallback avatar ({e}).",
                nivel=NIVEL_ADVERTENCIA,
            )
            raise

    base_dir = Path(__file__).resolve().parent.parent.parent
    carpeta_web = base_dir / "src" / "Interfaces" / "web"
    carpeta_web.mkdir(parents=True, exist_ok=True)
    ruta_avatar = carpeta_web / "revan_true_form.png"

    with open(ruta_avatar, "wb") as f:
        f.write(contenido_bytes)

    return f"/static/revan_true_form.png?v={int(time.time())}"