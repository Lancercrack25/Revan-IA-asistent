import os
import re
import subprocess
import unicodedata
import urllib.parse
from dotenv import load_dotenv
from src.Phone.Android.contacts import buscar_contacto

_CARPETA_PHONE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(dotenv_path=os.path.join(_CARPETA_PHONE, '.env'))


def _quitar_acentos(texto: str) -> str:
    if not texto:
        return ""
    return ''.join(
        c for c in unicodedata.normalize('NFD', texto)
        if unicodedata.category(c) != 'Mn'
    )


def _buscar_contacto_en_env(nombre: str) -> str:
    """Resuelve contactos guardados en src/Phone/.env (CONTACTO_NOMBRE=numero)."""
    if not nombre:
        return ""
    nombre_limpio = _quitar_acentos(nombre).upper().strip().replace(" ", "_")
    numero_raw = os.getenv(f"CONTACTO_{nombre_limpio}", "")
    return re.sub(r'\D', '', str(numero_raw))


def _ejecutar_adb(*args) -> tuple[bool, str]:
    """Ejecuta comandos ADB pasando argumentos separados y verificando errores."""
    try:
        cmd = ["adb"] + list(args)
        resultado = subprocess.run(cmd, capture_output=True, text=True, timeout=8)
        salida = (resultado.stdout or "").strip()
        error = (resultado.stderr or "").strip()

        if resultado.returncode != 0 or "Error:" in salida or "Error:" in error:
            return False, (error or salida or f"Código de salida ADB {resultado.returncode}")
        return True, salida
    except FileNotFoundError:
        return False, "ADB no está instalado o no se encuentra en el PATH."
    except Exception as e:
        return False, f"Error ADB: {e}"


def preparar_envio_android(destinatario: str, mensaje: str, lista_contactos: dict = None) -> dict:
    """Valida la presencia del contacto en Android (o .env) y prepara el paquete URI."""
    if not destinatario or not mensaje:
        return {"exito": False, "error": "Destinatario o mensaje vacíos."}

    ok_dev, dispositivos = _ejecutar_adb("devices")
    if not ok_dev:
        return {"exito": False, "error": dispositivos}

    lineas_dispositivo = [
        linea for linea in dispositivos.splitlines()
        if linea.strip() and not linea.startswith("List of devices")
        and linea.split()[-1] == "device"
    ]
    if not lineas_dispositivo:
        return {"exito": False, "error": "Dispositivo Android no detectado por ADB."}

    telefono = destinatario
    nombre_contacto = destinatario

    if lista_contactos:
        coincidencias = buscar_contacto(destinatario, lista_contactos)
        if not coincidencias:
            numero_env = _buscar_contacto_en_env(destinatario)
            if numero_env:
                telefono = numero_env
            else:
                return {"exito": False, "error": f"No se encontró a '{destinatario}' en sus contactos ni en .env."}
        elif len(coincidencias) > 1:
            nombres = ", ".join([c[0] for c in coincidencias])
            return {"exito": False, "error": f"Existe ambigüedad con: {nombres}. Especifique mejor."}
        else:
            nombre_contacto, datos = coincidencias[0]
            telefono = datos.get("telefono", destinatario)
    elif not any(c.isdigit() for c in destinatario):
        numero_env = _buscar_contacto_en_env(destinatario)
        if numero_env:
            telefono = numero_env
        else:
            return {
                "exito": False,
                "error": f"No encontré a '{destinatario}' en .env y no hay lista de contactos de Android cargada."
            }

    telefono_clean = ''.join(filter(str.isdigit, str(telefono)))
    if not telefono_clean:
        return {"exito": False, "error": f"Número telefónico inválido para '{destinatario}'."}

    mensaje_encoded = urllib.parse.quote(mensaje)
    uri = f"https://api.whatsapp.com/send?phone={telefono_clean}&text={mensaje_encoded}"

    return {
        "exito": True,
        "canal": "android",
        "contacto_nombre": nombre_contacto,
        "telefono": telefono_clean,
        "mensaje": mensaje,
        "uri": uri
    }

def confirmar_envio_android(datos: dict) -> str:
    """Abre el intent del mensaje en el teléfono pasando argumentos separados y validando la respuesta."""
    uri = datos.get("uri")
    if not uri:
        return "No hay una URI válida para abrir WhatsApp en el teléfono, Señor."

    ok, salida = _ejecutar_adb(
        "shell", "am", "start",
        "-a", "android.intent.action.VIEW",
        "-d", uri
    )
    if not ok:
        return f"No se pudo abrir la conversación en el teléfono, Señor ({salida})."

    return (
        f"Señor, el chat de *{datos['contacto_nombre']}* se ha abierto en su teléfono "
        f"con el borrador listo. Por seguridad, presione el botón Enviar en pantalla."
    )