from src.Phone.Android.whats import preparar_envio_android, confirmar_envio_android
from src.Phone.Android.contacts import cargar_contactos_env
from src.Phone.PC.whats_pc import preparar_envio_pc, ejecutar_abrir_whatsapp
from src.Security.confirmation import GestorConfirmacion

_gestor_whatsapp = GestorConfirmacion(ttl_segundos=60)

def _ejecutar_envio(datos_preparacion: dict) -> str:
    if datos_preparacion.get("canal") == "android":
        return confirmar_envio_android(datos_preparacion)

    url_app = datos_preparacion.get("url_app", "")
    if not url_app:
        return "No se encontró una URL válida para abrir WhatsApp en PC, Señor."

    try:
        ejecutar_abrir_whatsapp(url_app)
        return (
            f"Señor, he desplegado WhatsApp PC con el chat de *{datos_preparacion['contacto_nombre']}* "
            f"y el borrador listo. Por seguridad, haga clic en Enviar."
        )
    except Exception as e:
        return f"No pude abrir WhatsApp en PC, Señor: {e}"

def preparar_envio_inteligente(destinatario: str, mensaje: str) -> str:
    contactos_env = cargar_contactos_env()
    # 1. Intentar canal Android (ADB) con libreta compartida de .env
    datos_preparacion = preparar_envio_android(
        destinatario,
        mensaje,
        lista_contactos=contactos_env or None,
    )
    # 2. Fallback a PC si no hay ADB disponible o falló la preparación en Android
    if not datos_preparacion.get("exito"):
        datos_preparacion = preparar_envio_pc(destinatario, mensaje)

    if not datos_preparacion.get("exito"):
        return datos_preparacion.get("error", "No se pudo preparar el mensaje, Señor.")

    descripcion = f"enviar por WhatsApp a {datos_preparacion['contacto_nombre']}: \"{mensaje}\""
    return _gestor_whatsapp.solicitar(
        descripcion,
        callback_confirmar=lambda: _ejecutar_envio(datos_preparacion),
        callback_cancelar=lambda: "Acción cancelada, Señor. El borrador ha sido descartado.",
    )

def confirmar_envio_inteligente() -> str:
    """Ejecuta la acción de confirmación si hay algo pendiente y dentro del TTL."""
    return _gestor_whatsapp.confirmar_manual()

def cancelar_envio_pendiente() -> str:
    return _gestor_whatsapp.cancelar_manual()

def procesar_confirmacion(orden: str) -> str:
    """Mantiene compatibilidad cuando el usuario responde por texto completo (ej. 'si, hazlo')."""
    return _gestor_whatsapp.procesar_respuesta(orden)