import time
from typing import Callable, Optional
from src.Security.auditoria import registrar_evento, NIVEL_INFO, NIVEL_ADVERTENCIA

FRASES_CONFIRMAR = {
    "confirma", "confirmar", "confirmalo", "confírmalo", "procede", "adelante",
    "si", "sí", "si porfavor", "sí por favor", "ejecuta", "ejecutalo",
    "hazlo", "dale",
}
FRASES_CANCELAR = {
    "cancela", "cancelar", "cancelalo", "cancélalo", "no", "no gracias",
    "abortar", "abortalo", "detente", "mejor no",
}

_MAX_PALABRAS_RESPUESTA_CORTA = 4


class GestorConfirmacion:
    # Compartidos por todos los gestores: solo existe UNA acción pendiente a la vez
    _activo = None
    solicitudes = 0

    def __init__(self, ttl_segundos: int = 60):
        self.ttl_segundos = ttl_segundos
        self._pendiente: Optional[dict] = None

    def solicitar(
        self,
        descripcion: str,
        callback_confirmar: Callable[[], str],
        callback_cancelar: Optional[Callable[[], str]] = None,
    ) -> str:
        """
        Registra una acción pendiente y devuelve el texto que REVAN debe
        decir para pedir la confirmación. 'callback_confirmar' solo se
        ejecuta si el usuario confirma dentro del TTL.
        """
        anterior = GestorConfirmacion._activo
        if anterior is not None and anterior is not self:
            anterior._pendiente = None  # un "sí" nunca confirma algo antiguo
        GestorConfirmacion._activo = self
        GestorConfirmacion.solicitudes += 1

        self._pendiente = {
            "descripcion": descripcion,
            "confirmar": callback_confirmar,
            "cancelar": callback_cancelar,
            "timestamp": time.time(),
        }
        registrar_evento(
            modulo="confirmacion",
            accion="solicitar",
            resultado=f"Acción pendiente registrada: {descripcion}",
            nivel=NIVEL_INFO,
        )
        return (
            f"Señor, esto es lo que voy a hacer:\n» {descripcion}\n\n"
            f"¿Confirmo? Responda 'confirma' o 'cancela'."
        )

    def hay_pendiente(self) -> bool:
        if self._pendiente is None:
            return False
        if (time.time() - self._pendiente["timestamp"]) > self.ttl_segundos:
            registrar_evento(
                modulo="confirmacion",
                accion="expirar",
                resultado=f"Acción pendiente expiró sin confirmación: {self._pendiente['descripcion']}",
                nivel=NIVEL_ADVERTENCIA,
            )
            self._pendiente = None
            return False
        return True

    def descripcion_pendiente(self) -> Optional[str]:
        return self._pendiente["descripcion"] if self.hay_pendiente() else None

    def procesar_respuesta(self, texto_respuesta: str) -> Optional[str]:
        if not self.hay_pendiente():
            return None
        respuesta = (texto_respuesta or "").lower().strip().rstrip(".!¡¿?")

        if len(respuesta.split()) > _MAX_PALABRAS_RESPUESTA_CORTA:
            return None

        if respuesta in FRASES_CONFIRMAR:
            accion = self._pendiente
            self._pendiente = None
            registrar_evento(
                modulo="confirmacion",
                accion="confirmar",
                resultado=f"Usuario confirmó: {accion['descripcion']}",
                nivel=NIVEL_INFO,
            )
            return accion["confirmar"]()

        if respuesta in FRASES_CANCELAR:
            accion = self._pendiente
            self._pendiente = None
            registrar_evento(
                modulo="confirmacion",
                accion="cancelar",
                resultado=f"Usuario canceló: {accion['descripcion']}",
                nivel=NIVEL_INFO,
            )
            if accion["cancelar"]:
                return accion["cancelar"]()
            return "Acción cancelada, Señor."

        return None

    def cancelar_manual(self) -> str:
        if not self.hay_pendiente():
            return "No hay ninguna acción pendiente que cancelar, Señor."
        accion = self._pendiente
        self._pendiente = None
        registrar_evento(
            modulo="confirmacion",
            accion="cancelar_manual",
            resultado=f"Usuario canceló: {accion['descripcion']}",
            nivel=NIVEL_INFO,
        )
        if accion["cancelar"]:
            return accion["cancelar"]()
        return "Acción cancelada, Señor."

    def confirmar_manual(self) -> str:
        if not self.hay_pendiente():
            return "No hay ninguna acción pendiente por confirmar, Señor."
        accion = self._pendiente
        self._pendiente = None
        registrar_evento(
            modulo="confirmacion",
            accion="confirmar_manual",
            resultado=f"Usuario confirmó: {accion['descripcion']}",
            nivel=NIVEL_INFO,
        )
        return accion["confirmar"]()