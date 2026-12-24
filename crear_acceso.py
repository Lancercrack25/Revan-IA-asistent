import os
import subprocess
import sys


def obtener_escritorio() -> str:
    try:
        import winreg
        clave = winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders",
        )
        ruta, _ = winreg.QueryValueEx(clave, "Desktop")
        winreg.CloseKey(clave)
        ruta_expandida = os.path.expandvars(ruta)
        if os.path.isdir(ruta_expandida):
            return ruta_expandida
    except Exception:
        pass

    for candidato in (
        os.path.join(os.path.expanduser("~"), "Desktop"),
        os.path.join(os.path.expanduser("~"), "OneDrive", "Desktop"),
        os.path.join(os.path.expanduser("~"), "OneDrive", "Escritorio"),
    ):
        if os.path.isdir(candidato):
            return candidato
    return os.path.expanduser("~")


def vbs_esc(texto: str) -> str:
    return texto.replace('"', '""')


def crear_lnk(ruta_lnk: str, target: str, args: str, workdir: str, icono: str):
    lineas = [
        'Set oWS = WScript.CreateObject("WScript.Shell")',
        f'Set oLink = oWS.CreateShortcut("{vbs_esc(ruta_lnk)}")',
        f'oLink.TargetPath = "{vbs_esc(target)}"',
        f'oLink.Arguments = "{vbs_esc(args)}"',
        f'oLink.WorkingDirectory = "{vbs_esc(workdir)}"',
    ]
    if os.path.exists(icono):
        lineas.append(f'oLink.IconLocation = "{vbs_esc(icono)},0"')
    lineas.append('oLink.Description = "Iniciar REVAN - Asistente de Escritorio con IA"')
    lineas.append("oLink.Save")

    vbs_temp = os.path.join(workdir, "_crear_lnk_temp.vbs")
    try:
        with open(vbs_temp, "w", encoding="cp1252", errors="replace") as f:
            f.write("\r\n".join(lineas) + "\r\n")
        subprocess.run(["cscript", "//nologo", vbs_temp], check=True)
    finally:
        if os.path.exists(vbs_temp):
            os.remove(vbs_temp)


def main():
    raiz = os.path.dirname(os.path.abspath(__file__))
    launcher = os.path.join(raiz, "launcher.py")
    if not os.path.exists(launcher):
        raise FileNotFoundError(f"No se encontró launcher.py en: {raiz}")

    python_bin = os.path.join(raiz, "venv", "Scripts", "pythonw.exe")
    if not os.path.exists(python_bin):
        python_bin = os.path.join(raiz, "venv", "Scripts", "python.exe")
    if not os.path.exists(python_bin):
        python_bin = sys.executable

    icono = os.path.join(raiz, "assets", "revan.ico")
    if not os.path.exists(icono):
        print("[Aviso] Falta assets/revan.ico. Ejecuta primero: python convertir_icono.py")

    argumentos = f'"{launcher}"'
    escritorio = obtener_escritorio()
    lnk_escritorio = os.path.join(escritorio, "REVAN AI.lnk")
    crear_lnk(lnk_escritorio, python_bin, argumentos, raiz, icono)
    print(f"[OK] Acceso directo creado en Escritorio: {lnk_escritorio}")

    menu_inicio = os.path.join(
        os.path.expanduser("~"),
        "AppData",
        "Roaming",
        "Microsoft",
        "Windows",
        "Start Menu",
        "Programs",
    )
    if os.path.isdir(menu_inicio):
        lnk_inicio = os.path.join(menu_inicio, "REVAN AI.lnk")
        crear_lnk(lnk_inicio, python_bin, argumentos, raiz, icono)
        print(f"[OK] Acceso directo creado en Menú Inicio: {lnk_inicio}")


if __name__ == "__main__":
    main()