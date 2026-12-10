"""VIRUS: revisiones propias + Microsoft Defender. Nunca ejecuta el archivo."""
import glob
import os
import subprocess
import zipfile
from .deteccion_archivos import EJECUTABLES, detectar

def _sospechas(ruta: str, nombre: str, info: dict) -> list:
    avisos = []
    if info["ext"] in EJECUTABLES or info["tipo"] == "ejecutable de Windows":
        avisos.append("es un programa o script ejecutable")
    if info["no_coincide"]:
        avisos.append("el contenido no coincide con la extensión")
    partes = nombre.lower().split(".")
    if len(partes) > 2 and "." + partes[-1] in EJECUTABLES:
        avisos.append("tiene doble extensión (truco común)")
    if info["tipo"] == "pdf":
        with open(ruta, "rb") as f:
            datos = f.read()
        marcas = [m for m in (b"/JavaScript", b"/Launch", b"/EmbeddedFile") if m in datos]
        if marcas:
            avisos.append("PDF con contenido activo: " + ", ".join(m.decode()[1:] for m in marcas))
    if info["tipo"] == "zip/office":
        try:
            with zipfile.ZipFile(ruta) as z:
                dentro = [n.lower() for n in z.namelist()]
            if any(n.endswith("vbaproject.bin") for n in dentro):
                avisos.append("contiene macros")
            if any(os.path.splitext(n)[1] in EJECUTABLES for n in dentro):
                avisos.append("trae ejecutables comprimidos")
        except zipfile.BadZipFile:
            avisos.append("archivo comprimido dañado")
    return avisos