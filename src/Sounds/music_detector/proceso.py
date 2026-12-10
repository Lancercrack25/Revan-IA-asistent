"""Reconocer canciones en un proceso aparte: si el audio falla, REVAN no se cierra."""
import os
import subprocess
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))


def reconocer_cancion() -> str:
    try:
        p = subprocess.run(
            [sys.executable, "-m", "src.Sounds.music_detector.detector"],
            cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace",
            timeout=60, env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )
    except subprocess.TimeoutExpired:
        return "Señor, el reconocimiento tardó demasiado."
    print(p.stdout, p.stderr[-2000:])  # el detalle queda en la terminal
    for linea in p.stdout.splitlines():
        if linea.startswith("RESULTADO:"):
            return linea.removeprefix("RESULTADO:").strip()
    return f"Señor, el módulo de audio falló (código {p.returncode}). Revise la terminal."