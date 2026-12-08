import os
import re
import unicodedata
from dotenv import dotenv_values
_CARPETA_PHONE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def _normalizar(texto: str) -> str:
    """Elimina acentos, diacríticos y convierte a minúsculas para comparaciones limpias."""
    if not texto:
        return ""
    texto = texto.lower().strip()
    return ''.join(
        c for c in unicodedata.normalize('NFD', texto)
        if unicodedata.category(c) != 'Mn'
    )

def cargar_contactos_env() -> dict:
    """
    Lee los contactos guardados en src/Phone/.env (ej. CONTACTO_JUAN_PEREZ=+5213312345678)
    y los devuelve en el mismo formato dict esperado por buscar_contacto().
    """
    ruta_env = os.path.join(_CARPETA_PHONE, ".env")
    contactos = {}
    if not os.path.exists(ruta_env):
        return contactos

    valores = dotenv_values(ruta_env)
    for clave, valor in valores.items():
        if clave.startswith("CONTACTO_") and valor:
            nombre_legible = clave.replace("CONTACTO_", "", 1).replace("_", " ").title()
            telefono_limpio = re.sub(r'\D', '', str(valor))
            if telefono_limpio:
                contactos[nombre_legible] = {"telefono": telefono_limpio}
    return contactos

def buscar_contacto(nombre_buscado: str, lista_contactos: dict = None) -> list:
    """Busca contactos ignorando tildes, mayúsculas y diacríticos."""
    busqueda_clean = _normalizar(nombre_buscado)
    if not busqueda_clean:
        return []

    if lista_contactos is None:
        lista_contactos = cargar_contactos_env()

    coincidencias = []
    for nombre_real, datos in lista_contactos.items():
        nombre_clean = _normalizar(nombre_real)
        if busqueda_clean in nombre_clean:
            coincidencias.append((nombre_real, datos))

    return coincidencias