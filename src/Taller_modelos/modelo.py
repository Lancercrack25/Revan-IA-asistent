"""Qué es una pieza válida. Todo diseño (del modelo o del navegador) pasa por aquí."""
import re

TIPOS = {"caja", "cilindro", "esfera", "cono"}
MAX_PIEZAS = 40


def _tres(valor, minimo, maximo, defecto) -> list:
    try:
        lista = [max(minimo, min(float(v), maximo)) for v in valor][:3]
    except (TypeError, ValueError):
        lista = []
    return lista if len(lista) == 3 else [defecto] * 3


def normalizar(datos: dict) -> dict:
    piezas = []
    for p in (datos.get("piezas") or [])[:MAX_PIEZAS]:
        if not isinstance(p, dict) or p.get("tipo") not in TIPOS:
            continue
        color = str(p.get("color", ""))
        piezas.append({
            "nombre": str(p.get("nombre", p["tipo"]))[:60],
            "tipo": p["tipo"],
            "medidas": _tres(p.get("medidas"), 0.5, 1000, 10),
            "posicion": _tres(p.get("posicion"), -1000, 1000, 0),
            "rotacion": _tres(p.get("rotacion"), -360, 360, 0),
            "color": color if re.fullmatch(r"#[0-9a-fA-F]{6}", color) else "#00f0ff",
        })
    if not piezas:
        raise ValueError("el diseño no tiene piezas válidas")
    return {"nombre": str(datos.get("nombre", "Diseño"))[:80], "piezas": piezas}
