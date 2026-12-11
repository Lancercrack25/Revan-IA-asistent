"""Guardar y abrir diseños en Documentos_REVAN/taller."""
import json
import os
import re

from .modelo import normalizar

CARPETA = os.path.join(os.path.expanduser("~"), "Documentos_REVAN", "taller")


def _ruta(nombre: str) -> str:
    limpio = re.sub(r"[^\w\- ]", "_", nombre).strip()[:60] or "diseno"
    return os.path.join(CARPETA, limpio + ".json")


def guardar(diseno: dict) -> str:
    os.makedirs(CARPETA, exist_ok=True)
    ruta = _ruta(diseno["nombre"])
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(diseno, f, ensure_ascii=False, indent=2)
    return os.path.splitext(os.path.basename(ruta))[0]


def listar() -> list:
    if not os.path.isdir(CARPETA):
        return []
    return sorted(n[:-5] for n in os.listdir(CARPETA) if n.endswith(".json"))


def abrir(nombre: str) -> dict:
    with open(_ruta(nombre), encoding="utf-8") as f:
        return normalizar(json.load(f))
