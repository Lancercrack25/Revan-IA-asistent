# Este archivo se encarga de establecer y verificar la conexión con el teléfono vía ADB
import subprocess
import shutil


def adb_disponible() -> bool:
    """Verifica que el comando 'adb' esté instalado y en el PATH del sistema."""
    return shutil.which("adb") is not None


def ejecutar_adb(*args, timeout: int = 10) -> tuple[bool, str]:
    """
    Ejecuta un comando adb pasando argumentos separados y devuelve (exito: bool, salida: str).
    """
    if not adb_disponible():
        return False, "ADB no está instalado o no está en el PATH del sistema."
    try:
        resultado = subprocess.run(
            ["adb"] + list(args),
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        salida = (resultado.stdout or "").strip()
        error = (resultado.stderr or "").strip()

        if resultado.returncode != 0 or "Error:" in salida or "Error:" in error:
            return False, error or salida or f"Código de salida ADB {resultado.returncode}"
        return True, salida
    except subprocess.TimeoutExpired:
        return False, "El comando adb tardó demasiado en responder."
    except Exception as e:
        return False, str(e)


def dispositivo_conectado() -> bool:
    """Verifica que haya al menos un dispositivo Android conectado y autorizado."""
    exito, salida = ejecutar_adb("devices")
    if not exito:
        return False

    lineas = salida.splitlines()[1:]
    for linea in lineas:
        if linea.strip().endswith("device"):
            return True
    return False


def estado_conexion() -> str:
    """Devuelve un diagnóstico en texto del estado de la conexión ADB."""
    if not adb_disponible():
        return (
            "No tengo ADB instalado, Señor. Necesita instalar Android "
            "Platform Tools y agregarlo al PATH del sistema."
        )

    exito, salida = ejecutar_adb("devices")
    if not exito:
        return f"No pude comunicarme con ADB, Señor. Detalle: {salida}"

    lineas = [l.strip() for l in salida.splitlines()[1:] if l.strip()]

    if not lineas:
        return (
            "No detecto ningún teléfono conectado, Señor. Verifique el cable "
            "USB y que la depuración esté activada."
        )

    for linea in lineas:
        if linea.endswith("unauthorized"):
            return (
                "Su teléfono está conectado pero aún no está autorizado, Señor. "
                "Revise la pantalla del celular y acepte la solicitud de depuración USB."
            )
        if linea.endswith("offline"):
            return "Su teléfono aparece como desconectado, Señor. Intente reconectar el cable USB."
        if linea.endswith("device"):
            return "Teléfono conectado y listo, Señor."

    return "Estado de conexión del teléfono fallida, Señor."

if __name__ == "__main__":
    print(estado_conexion())