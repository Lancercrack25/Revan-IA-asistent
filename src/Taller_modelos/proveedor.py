"""Conexión con el modelo. Para cambiar de proveedor solo se toca este archivo."""
import os

from openai import OpenAI

from src.Core.Config_loader import cargar_ajustes, cargar_credenciales


def preguntar(sistema: str, pedido: str) -> str:
    claves = cargar_credenciales() or {}
    ajustes = cargar_ajustes() or {}
    clave = claves.get("GEMINI_API_KEY") or claves.get("NVIDIA_NIM_API_KEY") or os.getenv("NVIDIA_NIM_API_KEY")
    cliente = OpenAI(base_url="https://integrate.api.nvidia.com/v1", api_key=clave, timeout=60, max_retries=1)
    r = cliente.chat.completions.create(
        model=ajustes.get("MODELO_TALLER", "meta/llama-3.3-70b-instruct"),
        messages=[{"role": "system", "content": sistema}, {"role": "user", "content": pedido}],
        temperature=0.3,
        max_tokens=3000,
    )
    return r.choices[0].message.content or ""
