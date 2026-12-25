"""Carga las skills (Skills/*.md) y entrega solo las que aplican a cada orden."""
import logging
import re
import unicodedata
from pathlib import Path

logger = logging.getLogger("REVAN.Skills")

# Carpeta 'Skills' en la raíz del proyecto (junto a main.py)
CARPETA_SKILLS = Path(__file__).resolve().parents[2] / "Skills"
MAX_SKILLS = 3  # evita inflar el prompt

_cache = {}  # ruta -> (fecha de modificación, skill)


def _normalizar(texto: str) -> str:
    texto = unicodedata.normalize("NFD", (texto or "").lower())
    return "".join(c for c in texto if unicodedata.category(c) != "Mn")


def _lista(cabecera: str, clave: str) -> list:
    m = re.search(rf"^{clave}\s*:\s*\[(.*?)\]", cabecera, re.M | re.S)
    if not m:
        return []
    return [v.strip().strip("\"'") for v in m.group(1).split(",") if v.strip()]


def _leer_skill(ruta: Path):
    """Devuelve la skill, releyendo el archivo solo si cambió."""
    fecha = ruta.stat().st_mtime
    if ruta in _cache and _cache[ruta][0] == fecha:
        return _cache[ruta][1]

    texto = ruta.read_text(encoding="utf-8-sig").replace("\r\n", "\n")
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", texto, re.S)
    skill = None
    if m:
        cabecera, cuerpo = m.groups()
        skill = {
            "nombre": ruta.stem,
            "palabras": [_normalizar(p) for p in _lista(cabecera, "palabras_clave")],
            "modulos": _lista(cabecera, "modulos") or ["asistente"],
            "cuerpo": cuerpo.strip(),
        }
    else:
        logger.warning(f"Skill sin cabecera válida: {ruta.name}")
    _cache[ruta] = (fecha, skill)
    return skill


def _puntaje(skill: dict, orden: str) -> int:
    puntos = 0
    for palabra in skill["palabras"]:
        if palabra == "*":  # skill que siempre aplica
            puntos += 1
        elif re.search(rf"(?<!\w){re.escape(palabra)}(?:s|es)?(?!\w)", orden):
            puntos += 2
    return puntos


def skills_para(orden: str, modulo: str = "asistente") -> str:
    """Texto con las instrucciones que aplican a la orden, o '' si ninguna."""
    try:
        orden_norm = _normalizar(orden)
        candidatas = []
        for ruta in sorted(CARPETA_SKILLS.glob("*.md")):
            skill = _leer_skill(ruta)
            if skill and modulo in skill["modulos"]:
                puntos = _puntaje(skill, orden_norm)
                if puntos:
                    candidatas.append((puntos, skill))
        candidatas.sort(key=lambda c: c[0], reverse=True)
        elegidas = [s for _, s in candidatas[:MAX_SKILLS]]
        if not elegidas:
            return ""
        logger.info("Skills activas: " + ", ".join(s["nombre"] for s in elegidas))
        return "INSTRUCCIONES PARA ESTA ORDEN:\n\n" + "\n\n".join(s["cuerpo"] for s in elegidas)
    except Exception as e:  # una skill mal escrita nunca debe tumbar a REVAN
        logger.warning(f"No se pudieron cargar las skills: {e}")
        return ""
