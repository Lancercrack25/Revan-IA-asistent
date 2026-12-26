import re
import time
from src.Services.os_service import obtener_ruta_escritorio
import os
import sys
import ctypes
import webbrowser
import subprocess
import urllib.parse

from src.Security.sanitizador import sanitizar_o_rechazar, EntradaNoSeguraError

sys.dont_write_bytecode = True


def desplegar_monitores_windows() -> bool:
    """Despliega la configuración de monitores nativos en Windows."""
    try:
        subprocess.Popen(["displayswitch.exe", "/extend"], shell=False)
        print("[SystemCommands]: Monitores de Windows configurados correctamente.")
        return True
    except Exception as e:
        print(f"[SystemCommands]: Error al desplegar monitores: {e}")
        return False


def buscar_en_navegador_sistema(consulta: str) -> str:
    """Abre el navegador predeterminado y busca en Google."""
    if not consulta:
        return "No se especificó ninguna consulta."
    try:
        query = urllib.parse.quote(consulta.strip())
        webbrowser.open(f"https://www.google.com/search?q={query}")
        return f"Buscando '{consulta}' en el navegador."
    except Exception as e:
        return f"Error abriendo navegador: {e}"


def reproducir_video_brave(busqueda: str) -> str:
    """Abre YouTube con la búsqueda solicitada."""
    if not busqueda:
        return "No se especificó búsqueda de video."
    try:
        query = urllib.parse.quote(busqueda.strip())
        webbrowser.open(f"https://www.youtube.com/results?search_query={query}")
        return f"Buscando video '{busqueda}' en YouTube."
    except Exception as e:
        return f"Error al abrir YouTube: {e}"


def controlar_multimedia(accion: str) -> str:
    """
    Controla la reproducción multimedia global en Windows (pausar, reanudar,
    siguiente, anterior, silenciar, subir/bajar volumen) mediante teclas
    virtuales de hardware (VK_MEDIA_*) para funcionar aunque YouTube o Spotify
    estén en segundo plano.
    """
    accion_norm = (accion or "").lower().strip()

    # Códigos virtuales nativos de Windows (user32.keybd_event)
    vk_map = {
        "pausar": 0xB3,          # VK_MEDIA_PLAY_PAUSE
        "pausa": 0xB3,
        "reanudar": 0xB3,
        "play": 0xB3,
        "reproducir": 0xB3,
        "detener": 0xB2,         # VK_MEDIA_STOP
        "siguiente": 0xB0,       # VK_MEDIA_NEXT_TRACK
        "adelantar": 0xB0,
        "anterior": 0xB1,        # VK_MEDIA_PREV_TRACK
        "atras": 0xB1,
        "silenciar": 0xAD,       # VK_VOLUME_MUTE
        "mutear": 0xAD,
        "subir_volumen": 0xAF,   # VK_VOLUME_UP
        "bajar_volumen": 0xAE,   # VK_VOLUME_DOWN
    }

    vk_code = vk_map.get(accion_norm)
    if not vk_code:
        return (
            f"Acción multimedia '{accion}' no reconocida, Señor. "
            f"Opciones válidas: pausar, reanudar, siguiente, anterior, silenciar, subir_volumen, bajar_volumen."
        )

    try:
        repeticiones = 5 if accion_norm in ("subir_volumen", "bajar_volumen") else 1
        KEYEVENTF_EXTENDEDKEY = 0x0001
        KEYEVENTF_KEYUP = 0x0002

        for _ in range(repeticiones):
            ctypes.windll.user32.keybd_event(vk_code, 0, KEYEVENTF_EXTENDEDKEY, 0)
            ctypes.windll.user32.keybd_event(vk_code, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0)

        return f"Control multimedia ejecutado: {accion_norm}, Señor."
    except Exception as e:
        return f"Error al ejecutar control multimedia '{accion_norm}': {e}"

def _resolver_ruta_destino_segura(nombre_archivo: str, carpeta_destino: str, extension: str):
    """
    Lógica compartida por los generadores de Word/Excel: sanea el nombre
    de archivo, resuelve la carpeta destino, y RECHAZA cualquier ruta
    absoluta fuera del directorio del usuario.
    """
    from src.Security.sanitizador import es_ruta_segura
    from src.Services.os_service import obtener_ruta_escritorio, normalizar_si_apunta_a_escritorio

    nombre_archivo = "".join(c for c in nombre_archivo if c not in '<>:"/\\|?*').strip() or "Documento"
    if not nombre_archivo.endswith(extension):
        nombre_archivo += extension

    if carpeta_destino and os.path.isabs(carpeta_destino):
        if not es_ruta_segura(carpeta_destino):
            return None, (
                f"Señor, no voy a crear nada en '{carpeta_destino}' porque está fuera de su "
                f"carpeta de usuario. Dígame que lo cree en Escritorio, Documentos, o "
                f"déjeme usar la ubicación por defecto."
            )
        ruta_dir = normalizar_si_apunta_a_escritorio(carpeta_destino)
    elif carpeta_destino:
        ruta_dir = os.path.join(obtener_ruta_escritorio(), carpeta_destino)
    else:
        ruta_dir = obtener_ruta_escritorio()

    # Bloquea rutas como "..\\..\\algo" que se salen de la carpeta del usuario
    real = os.path.realpath(ruta_dir)
    escritorio = os.path.realpath(obtener_ruta_escritorio())
    dentro_de_escritorio = os.path.normcase(real).startswith(os.path.normcase(escritorio + os.sep)) or real == escritorio
    if not (dentro_de_escritorio or es_ruta_segura(real)):
        return None, "Señor, esa carpeta está fuera de su carpeta de usuario."

    os.makedirs(ruta_dir, exist_ok=True)
    return os.path.join(ruta_dir, nombre_archivo), None

def crear_y_abrir_documento_word(nombre_archivo: str, contenido: str, carpeta_destino: str = None) -> str:
    """
    Crea un archivo .docx REAL con contenido ya redactado y lo abre en Microsoft Word.
    """
    try:
        ruta_completa, error = _resolver_ruta_destino_segura(nombre_archivo, carpeta_destino, ".docx")
        if error:
            return error

        try:
            import docx
            doc = docx.Document()

            for linea in (contenido or "").split("\n"):
                linea_limpia = linea.rstrip()
                if not linea_limpia.strip():
                    continue
                if linea_limpia.startswith("## "):
                    doc.add_heading(linea_limpia[3:].strip(), level=2)
                elif linea_limpia.startswith("# "):
                    doc.add_heading(linea_limpia[2:].strip(), level=1)
                elif linea_limpia.startswith("- "):
                    doc.add_paragraph(linea_limpia[2:].strip(), style="List Bullet")
                else:
                    doc.add_paragraph(linea_limpia.strip())

            doc.save(ruta_completa)
        except ImportError:
            ruta_completa = ruta_completa.replace(".docx", ".txt")
            with open(ruta_completa, "w", encoding="utf-8") as f:
                f.write(contenido or "")

        os.startfile(ruta_completa)
        return f"Documento '{os.path.basename(ruta_completa)}' creado y abierto en pantalla, Señor."

    except Exception as e:
        return f"Error al crear el documento: {e}"

def crear_y_abrir_hoja_excel(nombre_archivo: str, titulo: str, datos_csv: str,
                              carpeta_destino: str = None) -> str:
    try:
        import csv
        import io

        filas_parseadas = list(csv.reader(io.StringIO(datos_csv or "")))
        if not filas_parseadas:
            return "Señor, no recibí datos utilizables para construir la hoja de cálculo."

        encabezados = filas_parseadas[0]
        filas = filas_parseadas[1:]

        ruta_completa, error = _resolver_ruta_destino_segura(nombre_archivo, carpeta_destino, ".xlsx")
        if error:
            return error

        try:
            import openpyxl
            from openpyxl.styles import Font, PatternFill, Alignment
            from openpyxl.utils import get_column_letter

            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = "Datos"

            fila_actual = 1
            if titulo:
                ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max(1, len(encabezados)))
                celda_titulo = ws.cell(row=1, column=1, value=titulo)
                celda_titulo.font = Font(bold=True, size=14)
                celda_titulo.alignment = Alignment(horizontal="center")
                fila_actual = 3

            for col_idx, encabezado in enumerate(encabezados, start=1):
                celda = ws.cell(row=fila_actual, column=col_idx, value=encabezado)
                celda.font = Font(bold=True, color="FFFFFF")
                celda.fill = PatternFill(start_color="2F5496", end_color="2F5496", fill_type="solid")
                celda.alignment = Alignment(horizontal="center")

            for offset_fila, fila_datos in enumerate(filas, start=1):
                for col_idx, valor in enumerate(fila_datos, start=1):
                    ws.cell(row=fila_actual + offset_fila, column=col_idx, value=valor)

            for col_idx, encabezado in enumerate(encabezados, start=1):
                letra_col = get_column_letter(col_idx)
                largo_max = len(str(encabezado))
                for fila_datos in filas:
                    if col_idx <= len(fila_datos):
                        largo_max = max(largo_max, len(str(fila_datos[col_idx - 1])))
                ws.column_dimensions[letra_col].width = min(largo_max + 4, 40)

            wb.save(ruta_completa)
        except ImportError:
            ruta_completa = ruta_completa.replace(".xlsx", ".csv")
            with open(ruta_completa, "w", encoding="utf-8", newline="") as f:
                writer = csv.writer(f)
                writer.writerow(encabezados)
                writer.writerows(filas)

        os.startfile(ruta_completa)
        return f"Hoja de cálculo '{os.path.basename(ruta_completa)}' creada y abierta en pantalla, Señor."

    except Exception as e:
        return f"Error al crear la hoja de cálculo: {e}"

_INDICE_APPS = {"fecha": 0.0, "accesos": []}


def _indice_accesos() -> list:
    """Lista (nombre, ruta) de accesos directos. Se guarda 5 minutos en memoria."""
    if _INDICE_APPS["accesos"] and time.time() - _INDICE_APPS["fecha"] < 300:
        return _INDICE_APPS["accesos"]

    accesos = []
    # El menú Inicio se recorre completo (es pequeño)
    for raiz in (os.path.expandvars(r"%AppData%\Microsoft\Windows\Start Menu\Programs"),
                 r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs"):
        for carpeta, _, archivos in os.walk(raiz):
            accesos += [(a, os.path.join(carpeta, a)) for a in archivos]

    # Del Escritorio solo el primer nivel y 'Juegos': recorrerlo entero es muy lento
    escritorio = obtener_ruta_escritorio()
    for carpeta in (escritorio, os.path.join(escritorio, "Juegos")):
        if os.path.isdir(carpeta):
            accesos += [(a, os.path.join(carpeta, a)) for a in os.listdir(carpeta)]

    limpios = []
    for archivo, ruta in accesos:
        nombre, ext = os.path.splitext(archivo.lower())
        if ext in (".lnk", ".exe", ".url") and "uninstall" not in nombre and "desinstalar" not in nombre:
            limpios.append((nombre, ruta))
    _INDICE_APPS.update(fecha=time.time(), accesos=limpios)
    return limpios


def buscar_acceso(nombre_app: str):
    """Ruta del acceso directo que mejor coincide con el nombre, o None."""
    buscado = nombre_app.lower().strip()
    if len(buscado) < 3:
        return None
    candidatos = [(n, r) for n, r in _indice_accesos()
                  if re.search(rf"(?<!\w){re.escape(buscado)}(?!\w)", n)]
    # El nombre más corto suele ser el programa principal
    return min(candidatos, key=lambda c: len(c[0]))[1] if candidatos else None


def lanzar_aplicacion_usuario(nombre_app: str) -> str:
    """Lanza aplicaciones populares, accesos directos o ejecutables de Windows."""
    if isinstance(nombre_app, dict):
        nombre = str(nombre_app.get("nombre", nombre_app.get("app", nombre_app.get("aplicacion", ""))))
    else:
        nombre = str(nombre_app)

    nombre_clean = nombre.lower().strip()
    if not nombre_clean:
        return "Señor, no se especificó el nombre de ninguna aplicación."
    try:
        nombre = sanitizar_o_rechazar(nombre, contexto="nombre de aplicación")
    except EntradaNoSeguraError as err_sanit:
        return f"Señor, no puedo procesar ese nombre de aplicación: {err_sanit}"

    try:
        if any(k in nombre_clean for k in ["calc", "calculadora"]):
            subprocess.Popen(["calc.exe"], shell=False)
            return "Calculadora abierta, Señor."

        elif any(k in nombre_clean for k in ["bloc", "notepad", "notas"]):
            subprocess.Popen(["notepad.exe"], shell=False)
            return "Bloc de notas abierto, Señor."

        elif any(k in nombre_clean for k in ["brave", "chrome", "navegador", "internet"]):
            webbrowser.open("https://www.google.com")
            return "Navegador abierto, Señor."

        elif "discord" in nombre_clean:
            discord_exe = os.path.expandvars(r"%LocalAppData%\Discord\Update.exe")
            subprocess.Popen([discord_exe, "--processStart", "Discord.exe"], shell=False)
            return "Desplegando Discord, Señor."

        elif "whatsapp" in nombre_clean:
            os.startfile("whatsapp:")
            return "Desplegando WhatsApp, Señor."

        elif "steam" in nombre_clean:
            os.startfile("steam:")
            return "Iniciando Steam, Señor."

        elif "xbox" in nombre_clean:
            os.startfile("xbox:")
            return "Iniciando xbox, Señor."

        ruta = buscar_acceso(nombre_clean)
        if ruta:
            os.startfile(ruta)
            return f"Ejecutando {nombre} desde su sistema, Señor."
        # Nunca se ejecuta el texto recibido tal cual: podría ser una ruta o una URL
        return f"No se encontró la aplicación {nombre} en el equipo, Señor."

    except Exception as e:
        return f"Error al lanzar la aplicación {nombre}: {e}"

def lanzar_videojuego(nombre_juego: str) -> str:
    try:
        nombre_juego = sanitizar_o_rechazar(nombre_juego, contexto="nombre de videojuego")
    except EntradaNoSeguraError as err_sanit:
        return f"Señor, no puedo procesar ese nombre de juego: {err_sanit}"

    nombre = nombre_juego.lower().strip()

    if "minecraft" in nombre:
        try:
            os.startfile("minecraft:")
            return "Iniciando Minecraft, Señor."
        except Exception:
            pass
    # Solo accesos directos reales: primero el menú Inicio y el Escritorio
    return lanzar_aplicacion_usuario(nombre_juego)

def ejecutar_aplicacion_office(app: str) -> str:
    """Abre aplicaciones de la suite Microsoft Office."""
    try:
        app = sanitizar_o_rechazar(app, contexto="nombre de aplicación de Office")
    except EntradaNoSeguraError as err_sanit:
        return f"Señor, no puedo procesar esa entrada: {err_sanit}"

    nombre = app.lower().strip()
    try:
        if "word" in nombre:
            subprocess.Popen(["winword.exe"], shell=False)
            return "Microsoft Word iniciado."
        elif "excel" in nombre:
            subprocess.Popen(["excel.exe"], shell=False)
            return "Microsoft Excel iniciado."
        elif "powerpoint" in nombre or "ppt" in nombre:
            subprocess.Popen(["powerpnt.exe"], shell=False)
            return "Microsoft PowerPoint iniciado."
        else:
            return f"No se encontró la aplicación de Office '{app}', Señor."
    except Exception as e:
        return f"Error al abrir la aplicación de Office '{app}': {e}"

__all__ = [
    "buscar_en_navegador_sistema",
    "reproducir_video_brave",
    "controlar_multimedia",
    "lanzar_aplicacion_usuario",
    "lanzar_videojuego",
    "desplegar_monitores_windows",
    "ejecutar_aplicacion_office",
    "crear_y_abrir_documento_word",
    "crear_y_abrir_hoja_excel",
]