import json
import math
import os
import time

try:
    from openai import OpenAI
except ImportError:
    print("[MemoriaSemantica]: Falta la librería 'openai'. Instálala con: pip install openai")
    raise

from src.Core.Config_loader import cargar_ajustes
from src.Database.conexion import liberar_conexion, obtener_conexion_pool

# Máximo de 512 tokens de contexto (~4 caracteres por token en promedio).
MAX_CARACTERES_EMBEDDING = 1800
COOLDOWN_410_SEGUNDOS = 3600
GUARDAR_SIN_EMBEDDING = False

_cliente_nim = None
_MODELO_EMBEDDING = "nvidia/nv-embedqa-e5-v5"
_EMBEDDINGS_BLOQUEADOS_HASTA = 0.0


def _obtener_ajustes_seguros() -> dict:
    try:
        ajustes = cargar_ajustes()
        return ajustes if isinstance(ajustes, dict) else {}
    except Exception as e:
        print(f"[MemoriaSemantica]: Error al cargar ajustes: {e}")
        return {}


def _obtener_cliente_nim():
    """Inicializa el cliente de NIM de forma perezosa (solo cuando se usa
    por primera vez), reutilizando la misma API key que ya usa NimClient."""
    global _cliente_nim
    if _cliente_nim is not None:
        return _cliente_nim

    ajustes = _obtener_ajustes_seguros()
    api_key = (
        ajustes.get("NVIDIA_NIM_API_KEY")
        or os.getenv("NVIDIA_NIM_API_KEY", "")
    ).strip()
    if not api_key:
        raise ValueError("Falta NVIDIA_NIM_API_KEY para generar embeddings de memoria semántica.")

    _cliente_nim = OpenAI(
        base_url="https://integrate.api.nvidia.com/v1",
        api_key=api_key,
        timeout=6.0,
        max_retries=0,
    )
    return _cliente_nim


def _embeddings_deshabilitados(ajustes: dict) -> bool:
    valor_ajustes = ajustes.get("DISABLE_EMBEDDINGS")
    if isinstance(valor_ajustes, bool):
        return valor_ajustes
    if isinstance(valor_ajustes, str):
        return valor_ajustes.strip().lower() in {"1", "true", "yes", "si", "sí"}

    valor_env = os.getenv("DISABLE_EMBEDDINGS", "").strip().lower()
    return valor_env in {"1", "true", "yes", "si", "sí"}


def _generar_embedding(texto: str, input_type: str = "passage"):
    global _EMBEDDINGS_BLOQUEADOS_HASTA

    texto = (texto or "").strip()
    if not texto:
        return None

    ajustes = _obtener_ajustes_seguros()
    if _embeddings_deshabilitados(ajustes):
        return None

    ahora = time.monotonic()
    if ahora < _EMBEDDINGS_BLOQUEADOS_HASTA:
        return None

    texto = texto[:MAX_CARACTERES_EMBEDDING]
    modelo = (
        ajustes.get("EMBEDDING_MODEL")
        or os.getenv("EMBEDDING_MODEL")
        or _MODELO_EMBEDDING
    ).strip()

    try:
        cliente = _obtener_cliente_nim()
        respuesta = cliente.embeddings.create(
            model=modelo,
            input=texto,
            encoding_format="float",
            extra_body={"input_type": input_type},
        )
        datos = getattr(respuesta, "data", None) or []
        if not datos:
            return None
        return datos[0].embedding
    except Exception as e:
        mensaje = str(e)
        print(f"[MemoriaSemantica]: Error al generar embedding ({modelo}): {e}")
        if "410" in mensaje or "Gone" in mensaje:
            _EMBEDDINGS_BLOQUEADOS_HASTA = time.monotonic() + COOLDOWN_410_SEGUNDOS
        return None


def _normalizar_vector(valor):
    if valor is None:
        return None
    if isinstance(valor, str):
        try:
            valor = json.loads(valor)
        except Exception:
            return None
    if not isinstance(valor, list) or not valor:
        return None
    try:
        return [float(x) for x in valor]
    except (TypeError, ValueError):
        return None


def _similitud_coseno(vec_a: list, vec_b: list) -> float:
    producto_punto = sum(a * b for a, b in zip(vec_a, vec_b))
    norma_a = math.sqrt(sum(a * a for a in vec_a))
    norma_b = math.sqrt(sum(b * b for b in vec_b))
    if norma_a == 0.0 or norma_b == 0.0:
        return 0.0
    return producto_punto / (norma_a * norma_b)


def guardar_intercambio(rol: str, contenido: str) -> bool:
    embedding = _generar_embedding(contenido, input_type="passage")
    if embedding is None and not GUARDAR_SIN_EMBEDDING:
        return False

    conn = obtener_conexion_pool()
    if not conn:
        return False

    embedding_json = json.dumps(embedding) if embedding is not None else None

    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO memoria_semantica (rol, contenido, embedding)
            VALUES (%s, %s, %s::jsonb);
            """,
            (rol, contenido, embedding_json),
        )
        conn.commit()
        cur.close()
        return True
    except Exception as e:
        print(f"[MemoriaSemantica]: Error al guardar intercambio: {e}")
        try:
            conn.rollback()
        except Exception:
            pass
        return False
    finally:
        liberar_conexion(conn)


def buscar_memoria_semantica(consulta: str, top_k: int = 3, similitud_minima: float = 0.40):
    embedding_consulta = _normalizar_vector(_generar_embedding(consulta, input_type="query"))
    if embedding_consulta is None:
        return []

    conn = obtener_conexion_pool()
    if not conn:
        return []

    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT rol, contenido, fecha, embedding FROM memoria_semantica ORDER BY id DESC LIMIT 2000;"
        )
        filas = cur.fetchall()
        cur.close()

        candidatos = []
        for rol, contenido, fecha, embedding_guardado in filas:
            vector_guardado = _normalizar_vector(embedding_guardado)
            if vector_guardado is None or len(vector_guardado) != len(embedding_consulta):
                continue  # Guardado vacío o con otro modelo/dimensión

            similitud = _similitud_coseno(embedding_consulta, vector_guardado)
            if similitud >= similitud_minima:
                candidatos.append(
                    {
                        "rol": rol,
                        "contenido": contenido,
                        "fecha": fecha,
                        "similitud": similitud,
                    }
                )

        candidatos.sort(key=lambda x: x["similitud"], reverse=True)
        return candidatos[:top_k]

    except Exception as e:
        print(f"[MemoriaSemantica]: Error al buscar: {e}")
        return []
    finally:
        liberar_conexion(conn)