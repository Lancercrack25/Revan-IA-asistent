"""Convierte una frase en piezas. El modelo no escribe código, solo medidas."""
import json
import re

from .modelo import MAX_PIEZAS, normalizar
from .proveedor import preguntar

SISTEMA = f"""Eres el diseñador del Taller de REVAN. Responde SOLO con JSON:
{{"nombre": "...", "piezas": [{{"nombre": "...", "tipo": "caja|cilindro|esfera|cono",
"medidas": [x, y, z], "posicion": [x, y, z], "rotacion": [x, y, z], "color": "#00f0ff"}}]}}
Milímetros; Y es hacia arriba, el suelo está en y=0 y la posición es el centro de la pieza.
En cilindro, esfera y cono, x es el diámetro e y la altura. Rotación en grados.
Las piezas deben tocarse. No puedes hacer agujeros. Máximo {MAX_PIEZAS} piezas.
Si recibes un diseño actual, modifícalo y devuélvelo completo."""


def disenar(orden: str, actual: dict | None = None) -> dict:
    pedido = orden[:1000]
    if actual:
        pedido += "\n\nDiseño actual:\n" + json.dumps(actual, ensure_ascii=False)[:8000]
    encontrado = re.search(r"\{.*\}", preguntar(SISTEMA, pedido), re.S)
    if not encontrado:
        raise ValueError("el modelo no devolvió un diseño")
    return normalizar(json.loads(encontrado.group(0)))
