import time
from src.Productividad.rendimiento_hardware import obtener_rendimiento_hardware
from src.Productividad.rendimiento_agentes import obtener_rendimiento_agentes
from src.Productividad.rendimiento_modulos import obtener_rendimiento_modulos

def obtener_snapshot_completo() -> dict:
    return {
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "hardware": obtener_rendimiento_hardware(),
        "agentes": obtener_rendimiento_agentes(),
        "modulos": obtener_rendimiento_modulos(),
    }