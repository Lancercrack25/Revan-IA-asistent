"""DETECCIÓN: qué es el archivo en realidad (no solo lo que dice su extensión)."""
import os

TEXTO = {".txt", ".md", ".csv", ".json", ".py"}
LEGIBLES = TEXTO | {".pdf", ".docx"}
EJECUTABLES = {".exe", ".dll", ".scr", ".com", ".msi", ".bat", ".cmd", ".ps1", ".vbs", ".js", ".jar", ".lnk", ".hta"}


def detectar(ruta: str, nombre: str) -> dict:
    ext = os.path.splitext(nombre)[1].lower()
    with open(ruta, "rb") as f:
        cabecera = f.read(8)
    if cabecera.startswith(b"MZ"):
        tipo = "ejecutable de Windows"
    elif cabecera.startswith(b"%PDF"):
        tipo = "pdf"
    elif cabecera.startswith(b"PK"):
        tipo = "zip/office"
    else:
        tipo = "otro"
    esperado = {".pdf": "pdf", ".docx": "zip/office", ".exe": "ejecutable de Windows"}.get(ext)
    return {"ext": ext, "tipo": tipo, "legible": ext in LEGIBLES,
            "no_coincide": bool(esperado and tipo != esperado)}