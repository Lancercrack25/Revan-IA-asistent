import os
import json
import math
try:
    from openai import OpenAI
except ImportError:
    print("[MemoriaSemantica]: Falta la librería 'openai'. Instálala con: pip install openai")
    raise
from src.Database.conexion import obtener_conexion_pool, liberar_conexion
from src.Core.Config_loader import cargar_ajustes

# máximo de 512 tokens de contexto (~4 caracteres por token en promedio),
MAX_CARACTERES_EMBEDDING = 1800

_cliente_nim = None
_MODELO_EMBEDDING = "nvidia/nemotron-3-embed-1b"

def _obtener_cliente_nim():
    """Inicializa el cliente de NIM de forma perezosa (solo cuando se usa
    por primera vez), reutilizando la misma API key que ya usa NimClient."""
    global _cliente_nim
    if _cliente_nim is not None:
        return _cliente_nim

    ajustes = cargar_ajustes() or {}
    api_key = ajustes.get("NVIDIA_NIM_API_KEY", os.getenv("NVIDIA_NIM_API_KEY", ""))
    if not api_key:
        raise ValueError("Falta NVIDIA_NIM_API_KEY para generar embeddings de memoria semántica.")

    _cliente_nim = OpenAI(base_url="https://integrate.api.nvidia.com/v1", api_key=api_key, timeout=6.0, max_retries=0)
    return _cliente_nim

def _generar_embedding(texto: str, input_type: str = "passage"):
    texto = (texto or "").strip()
    if not texto:
        return None

    texto = texto[:MAX_CARACTERES_EMBEDDING]
    try:
        cliente = _obtener_cliente_nim()
        respuesta = cliente.embeddings.create(
            model=(cargar_ajustes() or {}).get("EMBEDDING_MODEL", _MODELO_EMBEDDING),
            input=texto,
            encoding_format="float",
            extra_body={"input_type": input_type},
        )
        return respuesta.data[0].embedding
    except Exception as e:
        print(f"[MemoriaSemantica]: Error al generar embedding: {e}")
        return None

def _similitud_coseno(vec_a: list, vec_b: list) -> float:
    producto_punto = sum(a * b for a, b in zip(vec_a, vec_b))
    norma_a = math.sqrt(sum(a * a for a in vec_a))
    norma_b = math.sqrt(sum(b * b for b in vec_b))
    if norma_a == 0 or norma_b == 0:
        return 0.0
    return producto_punto / (norma_a * norma_b)


def guardar_intercambio(rol: str, contenido: str) -> bool:
    embedding = _generar_embedding(contenido, input_type="passage")
    if embedding is None:
        return False

    conn = obtener_conexion_pool()
    if not conn:
        return False

    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO memoria_semantica (rol, contenido, embedding)
            VALUES (%s, %s, %s::jsonb);
            """,
            (rol, contenido, json.dumps(embedding)),
        )
        conn.commit()
        cur.close()
        return True
    except Exception as e:
        print(f"[MemoriaSemantica]: Error al guardar intercambio: {e}")
        conn.rollback()
        return False
    finally:
        liberar_conexion(conn)

def buscar_memoria_semantica(consulta: str, top_k: int = 3, similitud_minima: float = 0.40):
    embedding_consulta = _generar_embedding(consulta, input_type="query")
    if embedding_consulta is None:
        return []

    conn = obtener_conexion_pool()
    if not conn:
        return []

    try:
        cur = conn.cursor()
        cur.execute("SELECT rol, contenido, fecha, embedding FROM memoria_semantica ORDER BY id DESC LIMIT 2000;")
        filas = cur.fetchall()
        cur.close()

        candidatos = []
        for rol, contenido, fecha, embedding_guardado in filas:
            # psycopg2 ya devuelve JSONB como lista/dict de Python directamente
            if len(embedding_guardado) != len(embedding_consulta):
                continue  # guardado con otro modelo
            similitud = _similitud_coseno(embedding_consulta, embedding_guardado)
            if similitud >= similitud_minima:
                candidatos.append({
                    "rol": rol,
                    "contenido": contenido,
                    "fecha": fecha,
                    "similitud": similitud,
                })

        candidatos.sort(key=lambda x: x["similitud"], reverse=True)
        return candidatos[:top_k]

    except Exception as e:
        print(f"[MemoriaSemantica]: Error al buscar: {e}")
        return []
    finally:
        liberar_conexion(conn)