import ctypes
import os
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from PIL import Image

try:
    import pystray
    from pystray import MenuItem as item
    HAS_SYSTRAY = True
except ImportError:
    HAS_SYSTRAY = False

RAIZ = os.path.dirname(os.path.abspath(__file__))
LOG_DIR = os.path.join(RAIZ, "logs")
LOG_FILE = os.path.join(LOG_DIR, "revan_launcher.log")
PORT = 8000

# Cambia a True si prefieres ver la consola negra de main.py al abrir el ícono
MOSTRAR_CONSOLA = False
# Déjalo en False si main.py ya abre http://127.0.0.1:8000 por su cuenta
ABRIR_NAVEGADOR_DESDE_LAUNCHER = False

CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0
PROCESO_REVAN = None
ARCHIVO_LOG = None
APAGANDO = False


def mostrar_aviso(titulo: str, mensaje: str, es_error: bool = False):
    if os.name == "nt":
        flag = 0x10 if es_error else 0x30
        ctypes.windll.user32.MessageBoxW(0, mensaje, titulo, flag)
    else:
        print(f"[{titulo}] {mensaje}")


def puerto_en_uso(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) == 0


def archivos_faltantes() -> list[str]:
    requeridos = [
        os.path.join("config", "credentials.json"),
        os.path.join("src", "Database", ".env"),
    ]
    return [r for r in requeridos if not os.path.exists(os.path.join(RAIZ, r))]


def iniciar_revan():
    global PROCESO_REVAN, ARCHIVO_LOG

    if puerto_en_uso(PORT):
        webbrowser.open(f"http://127.0.0.1:{PORT}")
        return

    faltan = archivos_faltantes()
    if faltan:
        lista = "\n".join(f"- {f}" for f in faltan)
        mostrar_aviso(
            "REVAN - Falta configuración",
            f"Faltan archivos de configuración:\n{lista}\n\n"
            "Créalos antes de iniciar REVAN desde el Escritorio.",
            es_error=True,
        )
        os._exit(1)

    python_bin = os.path.join(RAIZ, "venv", "Scripts", "python.exe")
    if not os.path.exists(python_bin):
        python_bin = sys.executable

    env = os.environ.copy()
    env["PYTHONUNBUFFERED"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"

    kwargs = {"cwd": RAIZ, "env": env}
    if not MOSTRAR_CONSOLA:
        os.makedirs(LOG_DIR, exist_ok=True)
        ARCHIVO_LOG = open(LOG_FILE, "a", encoding="utf-8", errors="replace")
        ARCHIVO_LOG.write(f"\n=== Inicio REVAN ({time.strftime('%Y-%m-%d %H:%M:%S')}) ===\n")
        ARCHIVO_LOG.flush()
        kwargs["stdout"] = ARCHIVO_LOG
        kwargs["stderr"] = subprocess.STDOUT
        kwargs["creationflags"] = CREATE_NO_WINDOW

    inicio = time.time()
    PROCESO_REVAN = subprocess.Popen([python_bin, "main.py"], **kwargs)

    if ABRIR_NAVEGADOR_DESDE_LAUNCHER:
        for _ in range(40):
            if PROCESO_REVAN.poll() is not None:
                break
            if puerto_en_uso(PORT):
                time.sleep(0.5)
                webbrowser.open(f"http://127.0.0.1:{PORT}")
                break
            time.sleep(0.5)

    codigo = PROCESO_REVAN.wait()
    if not APAGANDO and (codigo != 0 or (time.time() - inicio) < 5):
        mostrar_aviso(
            "REVAN se detuvo inesperadamente",
            f"main.py terminó (código {codigo}).\n"
            f"Revisa el registro en:\n{LOG_FILE}\n\n"
            "Comprueba que PostgreSQL esté encendido y ffmpeg esté en el PATH.",
            es_error=True,
        )


def detener_revan(icon=None, menu_item=None):
    global APAGANDO, ARCHIVO_LOG
    APAGANDO = True
    if PROCESO_REVAN and PROCESO_REVAN.poll() is None:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/PID", str(PROCESO_REVAN.pid), "/T", "/F"],
                creationflags=CREATE_NO_WINDOW,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            PROCESO_REVAN.terminate()
    if ARCHIVO_LOG:
        try:
            ARCHIVO_LOG.close()
        except Exception:
            pass
    if icon:
        icon.stop()
    os._exit(0)


def abrir_dashboard(icon=None, menu_item=None):
    webbrowser.open(f"http://127.0.0.1:{PORT}")


def abrir_sala(icon=None, menu_item=None):
    webbrowser.open(f"http://127.0.0.1:{PORT}/modulos/sala")


def abrir_taller(icon=None, menu_item=None):
    webbrowser.open(f"http://127.0.0.1:{PORT}/modulos/taller")


def abrir_logs(icon=None, menu_item=None):
    os.makedirs(LOG_DIR, exist_ok=True)
    if not os.path.exists(LOG_FILE):
        with open(LOG_FILE, "w", encoding="utf-8") as f:
            f.write("")
    os.startfile(LOG_FILE)


def montar_systray():
    rutas_icono = [
        os.path.join(RAIZ, "assets", "revan.ico"),
        os.path.join(RAIZ, "assets", "revan.png"),
    ]
    image = None
    for ruta in rutas_icono:
        if os.path.exists(ruta):
            try:
                image = Image.open(ruta).convert("RGBA")
                break
            except Exception:
                pass
    if image is None:
        image = Image.new("RGBA", (64, 64), (0, 240, 255, 255))

    menu = (
        item("Abrir Dashboard", abrir_dashboard, default=True),
        item("La Sala de Agentes 3D", abrir_sala),
        item("El Taller 3D", abrir_taller),
        item("Ver registro (log)", abrir_logs),
        pystray.Menu.SEPARATOR,
        item("Detener y Salir", detener_revan),
    )
    tray = pystray.Icon("REVAN AI", image, "REVAN - Asistente IA", menu)
    tray.run()


if __name__ == "__main__":
    hilo = threading.Thread(target=iniciar_revan, daemon=True)
    hilo.start()

    if HAS_SYSTRAY:
        montar_systray()
    else:
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            detener_revan()