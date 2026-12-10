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


def _buscar_mpcmdrun() -> str | None:
    rutas = [
        r"C:\Program Files\Windows Defender\MpCmdRun.exe",
        r"C:\ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe",
    ]
    for patron in rutas:
        coincidencias = sorted(glob.glob(patron), reverse=True)
        for candidato in coincidencias:
            if os.path.isfile(candidato):
                return candidato
    return None


def _escanear_defender(ruta: str) -> tuple[str, bool]:
    exe = _buscar_mpcmdrun()
    if not exe:
        return "no verificado", False
    try:
        res = subprocess.run(
            [exe, "-Scan", "-ScanType", "3", "-File", os.path.abspath(ruta), "-DisableRemediation"],
            capture_output=True,
            text=True,
            timeout=25,
        )
        if res.returncode == 0:
            return "limpio", False
        if res.returncode == 2:
            return "infectado", True
        return "no verificado", False
    except Exception:
        return "no verificado", False


def revisar(ruta: str, nombre: str) -> dict:
    info = detectar(ruta, nombre)
    avisos = _sospechas(ruta, nombre, info)
    estado_defender, infectado = _escanear_defender(ruta)

    seguro = (not avisos) and (not infectado)
    detalle_heuristica = "; ".join(avisos) if avisos else "sin anomalías estructurales"
    reporte = (
        f"Tipo: {info['tipo']} ({info['ext'] or 'sin ext'}) | "
        f"Estructura: {detalle_heuristica} | "
        f"Defender: {estado_defender}."
    )
    return {"seguro": seguro, "reporte": reporte, "info": info}