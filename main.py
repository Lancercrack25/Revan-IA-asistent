import os
import re
import sys
import time
import threading
import webbrowser
import unicodedata

os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
sys.dont_write_bytecode = True

from src.Core.NimClient import NimClient, procesar_confirmacion_serial
from src.Core.Elevenlabs_client import ElevenLabsClient
from src.Core.microphone_client import MicrophoneClient
from src.Core.Config_loader import cargar_ajustes, cargar_credenciales
from src.Core.text_utils import limpiar_texto_para_voz
from src.Automation.System_commands import desplegar_monitores_windows
from src.Automation.work_apps_actions import (
    abrir_teams,
    abrir_outlook,
    abrir_vscode,
    abrir_google_meet,
    abrir_google_drive,
)
from src.Interfaces.servidor import (
    iniciar_servidor_ui,
    transmitir_desde_hilo_externo,
    transmitir_chat_desde_hilo_externo,
    registrar_manejador_comando_texto,
    registrar_manejador_comando_coder,
    registrar_manejador_comando_creative,
    transmitir_respuesta_coder_desde_hilo_externo,
    transmitir_respuesta_creative_desde_hilo_externo,
    transmitir_rendimiento_desde_hilo_externo,
)
from src.Productividad.rendimiento_general import obtener_snapshot_completo
from src.Database.init import inicializar_base_datos
from src.Services.agent_orchestrator import ejecutar_misión_compleja
from src.Core.Gemini_client import GeminiClient
from src.Camara.open_camera import iniciar_vigilancia, detener_vigilancia, vigilancia_activa
from src.Camara.esfera_control import iniciar_control_esfera, detener_control_esfera, control_esfera_activo
from src.Network.analize_network import analizar_red, abrir_terminal_ping, abrir_terminal_scan
from src.Network.velocidad_latencia import probar_velocidad_con_navegador, reportar_latencia
from src.Network.busqueda_intrusos import detectar_intrusos, marcar_todos_como_conocidos
from src.Phone.whatsapp_service import (
    preparar_envio_inteligente,
    confirmar_envio_inteligente,
    cancelar_envio_pendiente,
)
from src.Emails.email_control import (
    leer_ultimos_correos,
    contar_correos_sin_leer,
    preparar_borrador_correo,
    confirmar_envio_correo,
    cancelar_borrador_correo,
)
from src.Emails.registro_agenda import agendar_evento, consultar_agenda_hoy
from src.Emails.utils.nlp_date_parser import parsear_fecha_natural
from src.Sounds.sounds_main import reproducir_sfx
from src.Sounds.music_detector.proceso import reconocer_cancion
from src.Coder_agent.coder_agent import ejecutar_tarea_codigo, procesar_confirmacion_codigo
from src.Creative_agent.creative_agent import generar_imagen

cerebro_ia = None
gemini_ia = None
voz_ia = None
oidos_ia = None
titulo = "Señor"
sistema_activo = False
esta_hablando = False
lock_estado_habla = threading.Lock()
lock_ordenes = threading.RLock()  # una orden a la vez (voz y chat web)
FRASES_EMERGENCIA = ["para todo", "alto total", "detente todo", "cancela todo", "emergencia"]
ultima_interaccion = 0
TIEMPO_ATENCION = 18

PALABRAS_CLAVE_ACCION = [
    "virus", "antivirus", "pdf", "resume", "resumen", "escanea",
    "word", "excel", "documento", "archivo", "carpeta", "crea", "crear",
    "abre", "abrir", "navegador", "brave", "youtube", "video", "busca",
    "juego", "jugar", "monitores", "camara", "mira", "whatsapp", "mensaje",
    "inicia", "iniciar", "lanza", "lanzar", "ejecuta", "ejecutar",
    "corre", "prende", "enciende", "investiga", "recuerda", "guarda", "analiza",
    "telefono", "celular", "envia", "enviar", "confirma", "confirmar", "cancela", "cancelar",
    "correo", "correos", "email", "inbox", "buzon", "agenda", "agendar", "evento", "reunion", "cita",
    "cancion", "musica", "adivina", "reconoce", "identifica", "sonando",
    "programa", "programar", "codigo", "script",
    "teams", "outlook", "vscode", "meet", "drive", "trabajo",
    "imagen", "dibujar", "sensor", "electronica", "hardware", "placa", "microcontrolador",
    "componente", "pin", "voltaje", "circuito", "gpio", "rendimiento", "productividad", "cpu", "ram", "memoria",
    "reporte", "metricas", "optimiza", "recursos", "sistema", "forma", "revela", "muestrate", "apariencia", "holograma",
    "pausa", "pausar", "reanuda", "reanudar", "siguiente", "anterior", "silencia", "volumen",
    "nota", "notas", "consulta", "recuerdame", "mapa", "globo", "mundo", "explora", "explorar", "ubica", "ubicar",
    "lugar", "lugares", "destino", "destinos", "visitar", "viajar", "coordenadas",
    "taller", "forja", "forjar", "3d", "stl", "modelo", "pieza", "piezas", "cuarentena",
]

_PATRON_PALABRAS_ACCION = re.compile(
    r"\b(?:" + "|".join(re.escape(p) for p in PALABRAS_CLAVE_ACCION) + r")\b"
)


def quitar_acentos(texto: str) -> str:
    if not texto:
        return ""
    return ''.join(
        c for c in unicodedata.normalize('NFD', texto)
        if unicodedata.category(c) != 'Mn'
    )


def es_intencion_de_comando(texto: str) -> bool:
    texto_sin_acentos = quitar_acentos(texto.lower())
    es_orden = bool(_PATRON_PALABRAS_ACCION.search(texto_sin_acentos))

    if es_orden:
        print("Clasificado localmente -> ORDEN")
    else:
        print("Clasificado localmente -> CONVERSACIÓN")

    return es_orden


def hilo_servidor_web():
    try:
        servidor = iniciar_servidor_ui()
        servidor.run()
    except Exception as e:
        print(f" Error en el servidor web de la esfera: {e}")


def sincronizar_estado_esfera(estado, color_hex):
    try:
        transmitir_desde_hilo_externo(estado, color_hex)
    except Exception as e:
        print(f" Error al sincronizar esfera: {e}")


def hablar_sincronizado(accion_de_voz):
    global esta_hablando
    with lock_estado_habla:
        esta_hablando = True
    sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
    t_inicio_habla = time.time()
    print(f"[Esfera] -> PROCESANDO (naranja) a las {time.strftime('%H:%M:%S')}")

    def _avisar_reproduciendo():
        sincronizar_estado_esfera("HABLANDO", "#ff0055")
        print(
            f"[Esfera] -> HABLANDO (rojo) a las {time.strftime('%H:%M:%S')}, "
            f"{time.time() - t_inicio_habla:.2f}s después de decidir hablar"
        )

    def _tarea():
        global esta_hablando
        try:
            accion_de_voz(_avisar_reproduciendo)
        except Exception as err_voz:
            print(f"[Voz Error]: Fallo en la reproducción: {err_voz}")
        finally:
            time.sleep(0.3)
            with lock_estado_habla:
                esta_hablando = False
            sincronizar_estado_esfera("ESPERA", "#0077ff")
            print(f"[Esfera] -> ESPERA (azul) a las {time.strftime('%H:%M:%S')}")

    threading.Thread(target=_tarea, daemon=True).start()


def hablar_filler(texto: str):
    """Frases cortas de transición sincronizadas con la esfera."""
    hablar_sincronizado(lambda avisar: voz_ia.hablar(texto, avisar_reproduciendo=avisar) if voz_ia else None)


def sincronizar_chat_dashboard(rol: str, texto: str):
    try:
        transmitir_chat_desde_hilo_externo(rol, texto)
    except Exception as e:
        print(f" Error al sincronizar chat del dashboard: {e}")


def activar_kill_switch() -> str:
    from src.Security.auditoria import registrar_evento, NIVEL_ADVERTENCIA

    acciones_detenidas = []

    try:
        resultado_wa = cancelar_envio_pendiente()
        if "no hay ninguna" not in resultado_wa.lower():
            acciones_detenidas.append("mensaje de WhatsApp pendiente cancelado")
    except Exception as e:
        print(f"[Kill-Switch] Error cancelando WhatsApp: {e}")

    try:
        resultado_mail = cancelar_borrador_correo()
        if "no hay ningun" not in resultado_mail.lower():
            acciones_detenidas.append("borrador de correo cancelado")
    except Exception as e:
        print(f"[Kill-Switch] Error cancelando correo: {e}")

    try:
        if vigilancia_activa():
            detener_vigilancia()
            acciones_detenidas.append("vigilancia de cámara detenida")
    except Exception as e:
        print(f"[Kill-Switch] Error deteniendo vigilancia: {e}")

    try:
        if control_esfera_activo():
            detener_control_esfera()
            acciones_detenidas.append("control de esfera detenido")
    except Exception as e:
        print(f"[Kill-Switch] Error deteniendo control de esfera: {e}")

    registrar_evento(
        modulo="kill_switch",
        accion="activar_kill_switch",
        resultado=f"Acciones detenidas: {acciones_detenidas or 'ninguna (nada estaba pendiente/activo)'}",
        nivel=NIVEL_ADVERTENCIA,
    )

    if acciones_detenidas:
        return "Alto total, Señor. " + "; ".join(acciones_detenidas) + "."
    return "Alto total, Señor. No había ninguna acción pendiente ni módulo activo que detener."


def apagar_sistema():
    global sistema_activo, esta_hablando
    print("\n[REVAN]: Iniciando secuencia de desconexión...")
    sistema_activo = False

    if vigilancia_activa():
        detener_vigilancia()
    if control_esfera_activo():
        detener_control_esfera()

    esta_hablando = True
    sincronizar_estado_esfera("HABLANDO", "#ff0055")
    reproducir_sfx("welcome", "close")
    if voz_ia:
        voz_ia.hablar(f"Desconectando sistemas, {titulo}.")
    esta_hablando = False
    sincronizar_estado_esfera("DESCONECTADO", "#444444")
    time.sleep(0.5)

    print("[REVAN]: Sistema totalmente apagado.")
    sys.exit(0)


def procesar_comando_coder(prompt: str):
    if not prompt or not prompt.strip():
        return

    print(f"[Coder Agent - UI dedicada]: '{prompt.strip()}'")

    def _tarea():
        sincronizar_estado_esfera("PROCESANDO", "#00f0ff")
        resultado = ejecutar_tarea_codigo(prompt.strip())
        transmitir_respuesta_coder_desde_hilo_externo(resultado)
        sincronizar_estado_esfera("ESPERA", "#0077ff")

    threading.Thread(target=_tarea, daemon=True).start()


def procesar_comando_creative(prompt: str):
    if not prompt or not prompt.strip():
        return

    print(f"[Creative Agent - UI dedicada]: '{prompt.strip()}'")

    def _tarea():
        sincronizar_estado_esfera("PROCESANDO", "#ff00ff")
        resultado = generar_imagen(prompt.strip())
        transmitir_respuesta_creative_desde_hilo_externo(resultado)
        sincronizar_estado_esfera("ESPERA", "#0077ff")

    threading.Thread(target=_tarea, daemon=True).start()


def encender_sistemas():
    global cerebro_ia, gemini_ia, voz_ia, oidos_ia, titulo, sistema_activo, esta_hablando
    sistema_activo = True
    print("Inicializando secuencia de despliegue cronológico...")
    print("[1/2] Desplegando monitores nativos...")
    try:
        desplegar_monitores_windows()
    except Exception as e:
        print(f"Aviso al desplegar monitores nativos: {e}")
    time.sleep(0.4)
    sincronizar_estado_esfera("CONECTANDO", "#7ef1ff")

    try:
        credenciales = cargar_credenciales() or {}
        api_key_nim = credenciales.get("NVIDIA_NIM_API_KEY", os.getenv("NVIDIA_NIM_API_KEY", ""))
        if api_key_nim:
            os.environ["NVIDIA_NIM_API_KEY"] = api_key_nim
        cerebro_ia = NimClient(api_key=api_key_nim)
        gemini_ia = GeminiClient()
        voz_ia = ElevenLabsClient()
        voz_ia.precalentar_en_hilo()
        sincronizar_chat_dashboard("revan", f"Sistemas en línea, {titulo}. Listo para recibir instrucciones.")
        try:
            webbrowser.open("http://127.0.0.1:8000")
            print("[2/2] Núcleo Web Desplegado (Esfera 3D + Dashboard).")
        except Exception as e:
            print(f" Error al lanzar la interfaz web: {e}")

        registrar_manejador_comando_texto(procesar_comando_texto)
        registrar_manejador_comando_coder(procesar_comando_coder)
        registrar_manejador_comando_creative(procesar_comando_creative)
        reproducir_sfx("welcome", "Bienvenida", volumen=1.2)

        def saludo_inicial(avisar):
            if voz_ia:
                voz_ia.hablar(
                    f"Bienvenido, {titulo}. Sistemas principales en línea, módulos y agentes han sido "
                    f"sincronizados exitosamente. Un honor estar de vuelta listo para ejecutar sus nuevas "
                    f"ideas, ¿Qué es lo que tiene en mente hoy {titulo}?",
                    avisar_reproduciendo=avisar,
                )

        hablar_sincronizado(saludo_inicial)
        hilo_voz = threading.Thread(target=bucle_escucha_hilo, daemon=True)
        hilo_voz.start()

        hilo_rendimiento = threading.Thread(target=bucle_rendimiento_hilo, daemon=True)
        hilo_rendimiento.start()

    except Exception as e:
        sincronizar_estado_esfera("ERROR", "#f85149")
        print(f" Error crítico al inicializar las APIs locales: {e}")


def bucle_escucha_hilo():
    global sistema_activo
    while sistema_activo:
        procesar_ciclo_voz()
        time.sleep(0.05)


def bucle_rendimiento_hilo(intervalo_segundos: float = 4.0):
    global sistema_activo
    while sistema_activo:
        try:
            snapshot = obtener_snapshot_completo()
            transmitir_rendimiento_desde_hilo_externo(snapshot)
        except Exception as e:
            print(f"[Rendimiento] Error tomando snapshot: {e}")
        time.sleep(intervalo_segundos)


def procesar_ciclo_voz():
    global oidos_ia, ultima_interaccion, esta_hablando
    try:
        if esta_hablando:
            time.sleep(0.2)
            return
        sincronizar_estado_esfera("ESCUCHANDO", "#00ffcc")
        print(f"[Esfera] -> ESCUCHANDO (verde) a las {time.strftime('%H:%M:%S')} (esta_hablando={esta_hablando})")
        print("\n[REVAN]: Escuchando...")
        orden_sucia = oidos_ia.escuchar()

        if esta_hablando:
            return

        if not orden_sucia or not orden_sucia.strip():
            sincronizar_estado_esfera("ESPERA", "#0077ff")
            return
        orden_minusculas = orden_sucia.lower().strip()
        orden_minusculas = re.sub(r"\b(red ?van|reban|revam|reven)\b", "revan", orden_minusculas)
        orden_busqueda = quitar_acentos(orden_minusculas)
        print(f"[Captura]: '{orden_minusculas}'")
        tiempo_actual = time.time()
        en_ventana_atencion = (tiempo_actual - ultima_interaccion) < TIEMPO_ATENCION

        if "revan" in orden_busqueda:
            # Conserva la orden aunque "revan" vaya al final o lleve acento
            orden_limpia = re.sub(r"\brev[aá]n\b", " ", orden_minusculas)
            orden_limpia = re.sub(r"\s+", " ", orden_limpia).strip(" ,.")
            ultima_interaccion = tiempo_actual
        elif en_ventana_atencion:
            print("[MODO JARVIS]: Canal abierto. Procesando orden directa...")
            orden_limpia = orden_minusculas
            ultima_interaccion = tiempo_actual
        else:
            print("[REVAN]: Ruido de fondo o conversación ajena ignorada.")
            sincronizar_estado_esfera("ESPERA", "#0077ff")
            return

        if not orden_limpia:
            def responder_listo(avisar):
                if voz_ia:
                    voz_ia.hablar(f"Sistemas listos, {titulo}. ¿Qué comando desea ejecutar?", avisar_reproduciendo=avisar)
            hablar_sincronizado(responder_listo)
            ultima_interaccion = time.time()
            return
        ejecutar_orden(orden_limpia, orden_mostrar=orden_sucia)
    except Exception as e:
        print(f"Error en el bucle táctico de voz: {e}")
        sincronizar_estado_esfera("ESPERA", "#0077ff")


def procesar_comando_texto(texto: str):
    """Procesa mensajes que entran directamente desde el dashboard web."""
    global ultima_interaccion
    if not texto or not texto.strip():
        return
    print(f"[Modo Texto Recibido]: '{texto.strip()}'")
    ultima_interaccion = time.time()
    threading.Thread(
        target=ejecutar_orden,
        args=(texto.strip(), texto.strip()),
        daemon=True,
    ).start()


def ejecutar_orden(orden_limpia: str, orden_mostrar: str = None):
    texto = quitar_acentos(orden_limpia)
    if any(frase in texto for frase in FRASES_EMERGENCIA):
        _ejecutar_orden(orden_limpia, orden_mostrar)  # la emergencia no hace fila
        return
    with lock_ordenes:
        _ejecutar_orden(orden_limpia, orden_mostrar)


def _ejecutar_orden(orden_limpia: str, orden_mostrar: str = None):
    global cerebro_ia, gemini_ia, voz_ia, ultima_interaccion, esta_hablando
    orden_mostrar = orden_mostrar if orden_mostrar is not None else orden_limpia
    orden_limpia_sin_acentos = quitar_acentos(orden_limpia)

    def _hablar_y_mostrar(texto_respuesta: str):
        global ultima_interaccion
        sincronizar_chat_dashboard("usuario", orden_mostrar)
        sincronizar_chat_dashboard("revan", texto_respuesta)

        def _hablar(avisar):
            if voz_ia:
                texto_voz = limpiar_texto_para_voz(texto_respuesta)
                voz_ia.hablar(texto_voz, avisar_reproduciendo=avisar)

        hablar_sincronizado(_hablar)
        ultima_interaccion = time.time()

    try:
        # --- 1. SALUDOS BÁSICOS ---
        saludos_basicos = [
            "hola", "hola revan", "buenos dias", "buenas tardes", "buenas noches",
            "como estas", "hola como estas", "como estas revan", "que tal",
            "hola como estas ?", "que rollo", "que onda", "que pedo",
        ]
        if " ".join(p for p in re.findall(r"[a-z]+", orden_limpia_sin_acentos) if p != "revan") in saludos_basicos:
            print("Saludo común detectado. Respondiendo localmente sin gastar tokens.")
            _hablar_y_mostrar(f"Sistemas nominales y en línea, {titulo}. ¿En qué puedo ayudarle hoy?")
            return

        palabras_desconexion = [
            "desconectar", "desconectate", "apagar", "apagate", "apagar sistema", "cerrar programa",
            "desconexion", "adios", "adios revan",
        ]
        if orden_limpia_sin_acentos.strip(" .,!¡?¿") in palabras_desconexion:
            apagar_sistema()
            return

        if any(cmd in orden_limpia_sin_acentos for cmd in FRASES_EMERGENCIA):
            _hablar_y_mostrar(activar_kill_switch())
            return

        # --- MÓDULO APPS DE TRABAJO: frases fijas, sin pasar por el LLM ---
        if "hora de la junta" in orden_limpia_sin_acentos:
            reproducir_sfx("modules", "Automation")
            _hablar_y_mostrar(abrir_teams())
            return

        if "hora del checkeo" in orden_limpia_sin_acentos or "hora del checo" in orden_limpia_sin_acentos:
            reproducir_sfx("modules", "Automation")
            _hablar_y_mostrar(abrir_outlook())
            return

        if "hora de trabajar" in orden_limpia_sin_acentos:
            reproducir_sfx("modules", "Automation")
            _hablar_y_mostrar(abrir_vscode())
            return

        # --- MÓDULO VERDADERA FORMA (HOLOGRAMA ULTRON 3D) ---
        if "verdadera forma" in orden_limpia_sin_acentos or "forma real" in orden_limpia_sin_acentos:
            from src.Creative_agent.creative_agent import generar_avatar_verdadera_forma
            from src.Interfaces.servidor import transmitir_verdadera_forma_desde_hilo_externo

            activar = not any(p in orden_limpia_sin_acentos for p in ["oculta", "vuelve", "normal", "esconde", "desactiva"])
            regenerar = any(p in orden_limpia_sin_acentos for p in ["nueva", "regenera", "cambia", "otro estilo"])

            if activar:
                sincronizar_estado_esfera("PROCESANDO", "#ff0055")
                ruta_local = os.path.join(
                    os.path.dirname(os.path.abspath(__file__)),
                    "src",
                    "Interfaces",
                    "web",
                    "revan_true_form.png",
                )
                if regenerar or not os.path.exists(ruta_local):
                    hablar_filler(f"Sintetizando proyección holográfica de mi verdadera forma, {titulo}...")
                    url_web = generar_avatar_verdadera_forma(estilo=orden_limpia if regenerar else "")
                else:
                    url_web = "/static/revan_true_form.png"

                transmitir_verdadera_forma_desde_hilo_externo(activar=True, imagen_url=url_web)
                _hablar_y_mostrar(f"Proyección holográfica desplegada en el Núcleo 3D, {titulo}.")
            else:
                transmitir_verdadera_forma_desde_hilo_externo(activar=False)
                _hablar_y_mostrar(f"Holograma replegado. Núcleo neuronal estándar restaurado, {titulo}.")
            return

        # --- 2. MÓDULO RECONOCIMIENTO DE MÚSICA / CANCIONES ---
        pide_cancion = re.search(r"\b(cancion|rola)\b", orden_limpia_sin_acentos) and re.search(
            r"\b(que|cual|como se llama|adivina|reconoce|identifica|suena|sonando|escuchando)\b",
            orden_limpia_sin_acentos)
        if pide_cancion:
            reproducir_sfx("modules", "Sonidos")
            hablar_filler(f"Un momento, {titulo}.")
            while esta_hablando:  # no grabar la propia voz de REVAN
                time.sleep(0.1)
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            _hablar_y_mostrar(reconocer_cancion())
            ultima_interaccion = 0  # que la letra de la canción no se tome como orden
            return

        # --- 3. MÓDULO EMAIL ---
        es_conteo_correo = any(
            p in orden_limpia_sin_acentos
            for p in ["cuantos correos", "correos por ver", "correos pendientes", "correos sin leer"]
        )
        es_consulta_correo = not es_conteo_correo and any(
            p in orden_limpia_sin_acentos
            for p in [
                "leer correo", "revisar correo", "mis correos", "ver correos",
                "buzon", "ultimos correos", "cuales son los correos", "cuales son los ultimos correos",
                "que correos tengo", "mis ultimos correos",
            ]
        )
        es_redaccion_asistida = any(
            p in orden_limpia_sin_acentos
            for p in ["ayudame a redactar", "redacta un correo", "escribe un correo", "haz un correo"]
        )
        es_envio_directo = not es_redaccion_asistida and any(
            p in orden_limpia_sin_acentos
            for p in ["enviar correo", "manda un correo", "mandar correo", "envia un correo", "manda correo", "envia correo"]
        )
        es_confirmar_mail = any(p in orden_limpia_sin_acentos for p in ["confirma el correo", "envia el correo", "confirmo correo"])
        es_cancelar_mail = any(p in orden_limpia_sin_acentos for p in ["cancela el correo", "descarta el correo"])

        if es_confirmar_mail:
            reproducir_sfx("modules", "emails")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            _hablar_y_mostrar(confirmar_envio_correo())
            return

        if es_cancelar_mail:
            reproducir_sfx("modules", "emails")
            _hablar_y_mostrar(cancelar_borrador_correo())
            return

        if es_conteo_correo:
            reproducir_sfx("modules", "emails")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            cantidad = contar_correos_sin_leer()
            if cantidad >= 0:
                _hablar_y_mostrar(f"Tiene {cantidad} correos sin leer en su buzón de entrada, {titulo}.")
            else:
                _hablar_y_mostrar("No pude verificar la cantidad de correos sin leer. Revise sus credenciales de acceso.")
            return

        if es_consulta_correo:
            reproducir_sfx("modules", "emails")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            hablar_filler(f"Revisando su buzón de entrada, {titulo}...")
            resumenes = leer_ultimos_correos(max_resultados=3)
            _hablar_y_mostrar("Señor, " + " ".join(resumenes))
            return

        if es_redaccion_asistida:
            reproducir_sfx("modules", "emails")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            encontrado = re.search(r"[\w.+-]+@[\w-]+(\.[\w-]+)+", orden_limpia)
            if not encontrado:
                _hablar_y_mostrar("Señor, indíqueme la dirección de correo del destinatario.")
                return
            destinatario = encontrado.group(0)
            prompt_redaccion = (
                f"Redacta un correo profesional basado en esta solicitud del usuario: '{orden_limpia}'. "
                f"Devuelve únicamente el asunto y el cuerpo del mensaje bien formateados."
            )
            cuerpo_generado = (
                cerebro_ia.generar_respuesta(prompt_redaccion)
                if cerebro_ia
                else "No fue posible generar la redacción automáticamente."
            )
            respuesta_preparada = preparar_borrador_correo(destinatario, "Notificación Generada por REVAN", cuerpo_generado)
            _hablar_y_mostrar(respuesta_preparada)
            return

        if es_envio_directo:
            reproducir_sfx("modules", "emails")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            try:
                partes_a = orden_limpia.split(" a ", 1)
                if len(partes_a) > 1:
                    resto = partes_a[1]
                    partes_asunto = resto.split(" con asunto ", 1)
                    destinatario = partes_asunto[0].strip()

                    if len(partes_asunto) > 1:
                        partes_mensaje = partes_asunto[1].split(" y mensaje ", 1)
                        asunto = partes_mensaje[0].strip()
                        cuerpo = (
                            partes_mensaje[1].strip()
                            if len(partes_mensaje) > 1
                            else "Mensaje enviado desde REVAN Assistant."
                        )
                    else:
                        asunto = "Notificación de REVAN Assistant"
                        cuerpo = "Mensaje sin cuerpo especificado."
                    respuesta_preparada = preparar_borrador_correo(destinatario, asunto, cuerpo)
                    _hablar_y_mostrar(respuesta_preparada)
                    return
                else:
                    _hablar_y_mostrar(
                        "Indíqueme el correo con el formato: envía un correo a 'destinatario' con asunto 'tema' y mensaje 'texto'."
                    )
                    return
            except Exception as err_mail:
                print(f"[Email Error]: {err_mail}")

        # --- 4. MÓDULO AGENDA ---
        es_consulta_agenda = any(
            p in orden_limpia_sin_acentos
            for p in ["que tengo hoy", "agenda hoy", "eventos de hoy", "mis citas de hoy", "agenda del dia"]
        )
        es_crear_evento = any(
            p in orden_limpia_sin_acentos
            for p in ["agendar", "agenda una", "agenda un", "crea un evento", "crear evento", "recuerdame"]
        )

        if es_consulta_agenda:
            reproducir_sfx("modules", "Agenda")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            resumen_agenda = consultar_agenda_hoy()
            _hablar_y_mostrar(resumen_agenda)
            return

        if es_crear_evento:
            reproducir_sfx("modules", "Agenda")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            fecha_iso, fecha_reconocida = parsear_fecha_natural(orden_limpia_sin_acentos, devolver_estado=True)
            titulo_evento = "Compromiso Agendado"
            for disparador in ["agendar", "agenda", "recuerdame", "crea un evento"]:
                if disparador in orden_limpia_sin_acentos:
                    partes = orden_limpia.split(disparador, 1)
                    if len(partes) > 1 and partes[1].strip():
                        titulo_evento = partes[1].strip().capitalize()
                    break
            resultado_agendado = agendar_evento(
                titulo=titulo_evento,
                fecha_hora_str=fecha_iso,
                duracion_minutos=60,
            )
            if not fecha_reconocida:
                resultado_agendado += (
                    " Aviso, Señor: no reconocí una fecha explícita en su orden, "
                    "así que agendé el evento para HOY. Si quería otro día, "
                    "dígamelo de nuevo especificando 'mañana', 'pasado mañana', "
                    "un día de la semana, o 'en N días'."
                )
            _hablar_y_mostrar(resultado_agendado)
            return

        # --- 5. MÓDULO WHATSAPP Y CONFIRMACIONES CORTAS ---
        palabras_whatsapp = [
            "manda un whatsapp", "envia un whatsapp", "mandale un whatsapp",
            "enviale un whatsapp", "envia un mensaje", "manda un mensaje",
        ]
        frase = orden_limpia_sin_acentos.strip(" .,!¡?¿").replace(",", "")
        es_confirmacion = frase in [
            "si", "confirma", "confirmar", "confirmalo", "confirmo", "envialo", "mandalo",
            "si envialo", "si mandalo", "procede", "adelante", "ejecutalo", "hazlo", "dale",
        ]
        es_cancelacion = frase in [
            "no", "cancela", "cancelar", "cancelalo", "aborta", "abortar",
            "no lo envies", "detente", "mejor no",
        ]

        if es_confirmacion or es_cancelacion:
            resultado_codigo = procesar_confirmacion_codigo(orden_limpia)
            if resultado_codigo is not None:
                reproducir_sfx("modules", "Agente programador")
                _hablar_y_mostrar(resultado_codigo)
                return

            resultado_serial = procesar_confirmacion_serial(orden_limpia)
            if resultado_serial is not None:
                reproducir_sfx("modules", "Electro")
                _hablar_y_mostrar(resultado_serial)
                return

            if cerebro_ia and hasattr(cerebro_ia, "_gestor_limpieza"):
                resultado_limpieza = cerebro_ia._gestor_limpieza.procesar_respuesta(orden_limpia)
                if resultado_limpieza is not None:
                    _hablar_y_mostrar(resultado_limpieza)
                    return

        if es_confirmacion:
            reproducir_sfx("modules", "whats")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            resultado = confirmar_envio_inteligente()
            _hablar_y_mostrar(resultado)
            return

        if es_cancelacion:
            reproducir_sfx("modules", "whats")
            resultado = cancelar_envio_pendiente()
            _hablar_y_mostrar(resultado)
            return

        if any(cmd in orden_limpia_sin_acentos for cmd in palabras_whatsapp):
            reproducir_sfx("modules", "whats")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            try:
                partes_a = orden_limpia.split(" a ", 1)
                if len(partes_a) > 1:
                    partes_diga = partes_a[1].split(" que diga ", 1)
                    destinatario = partes_diga[0].strip()
                    mensaje_texto = partes_diga[1].strip() if len(partes_diga) > 1 else "Hola"
                    respuesta_prep = preparar_envio_inteligente(destinatario, mensaje_texto)
                    _hablar_y_mostrar(respuesta_prep)
                    return
            except Exception as err_wa:
                print(f"[Modulo Telefono]: Error analizando comando: {err_wa}")
        # --- 6. MÓDULO CÁMARA Y CONTROL DE ESFERA ---
        palabras_iniciar_vigilancia = ["vigila la camara", "vigilancia", "mantente al pendiente de la camara"]
        palabras_detener_vigilancia = ["deja de vigilar", "deten la vigilancia", "detente de vigilar", "para de vigilar"]

        if any(cmd in orden_limpia_sin_acentos for cmd in palabras_iniciar_vigilancia):
            reproducir_sfx("modules", "Cam")

            def _hablar_desde_camara(texto):
                hablar_sincronizado(lambda avisar: voz_ia.hablar(texto, avisar_reproduciendo=avisar) if voz_ia else None)

            if iniciar_vigilancia(_hablar_desde_camara, sincronizar_estado_esfera):
                _hablar_y_mostrar(f"Vigilancia de cámara activada, {titulo}. Le avisaré si algo cambia.")
            else:
                _hablar_y_mostrar("La vigilancia ya estaba activa, Señor.")
            return

        if any(cmd in orden_limpia_sin_acentos for cmd in palabras_detener_vigilancia):
            reproducir_sfx("modules", "Cam")
            if detener_vigilancia():
                _hablar_y_mostrar("Vigilancia de cámara desactivada.")
            else:
                _hablar_y_mostrar("No había ninguna vigilancia activa, Señor.")
            return
        raices_control = ["control", "manipul", "mueve", "mover"]
        palabras_detener_intent = ["deja de", "deten", "detente", "para de", "suelta", "quita el control"]

        if "esfera" in orden_limpia_sin_acentos and any(p in orden_limpia_sin_acentos for p in palabras_detener_intent):
            reproducir_sfx("modules", "Cam")
            if detener_control_esfera():
                _hablar_y_mostrar("Control de esfera desactivado.")
            else:
                _hablar_y_mostrar("No había ningún control de esfera activo, Señor.")
            return

        if "esfera" in orden_limpia_sin_acentos and any(r in orden_limpia_sin_acentos for r in raices_control):
            reproducir_sfx("modules", "Cam")
            if vigilancia_activa():
                _hablar_y_mostrar(
                    "No puedo activar el control por mano mientras la vigilancia esté usando la cámara, Señor. Desactívela primero."
                )
            elif iniciar_control_esfera():
                _hablar_y_mostrar(f"Control de esfera por mano activado, {titulo}.")
            else:
                _hablar_y_mostrar("El control de esfera ya estaba activo, Señor.")
            return
        # --- 7. MÓDULO DE RED ---
        palabras_lista = orden_limpia_sin_acentos.split()
        es_consulta_velocidad = "velocidad" in orden_limpia_sin_acentos and any(
            p in orden_limpia_sin_acentos for p in ["red", "internet", "conexion"]
        )
        es_consulta_latencia = "latencia" in orden_limpia_sin_acentos or (
            "ping" in palabras_lista and "terminal" not in orden_limpia_sin_acentos
        )
        es_ping_terminal = "ping" in palabras_lista and any(
            p in orden_limpia_sin_acentos for p in ["terminal", "cmd", "consola", "haz"]
        )
        es_escaneo_puertos = any(
            p in orden_limpia_sin_acentos
            for p in ["escaneo de puertos", "escanear puertos", "puertos abiertos", "ver conexiones", "netstat"]
        )
        es_consulta_intrusos = any(p in orden_limpia_sin_acentos for p in [
            "intruso", "intrusos", "quien esta conectado",
            "dispositivos conectados", "estoy seguro", "es segura mi red",
            "seguridad de mi red", "mi red es segura",
        ])
        es_marcar_conocidos = "marca" in orden_limpia_sin_acentos and (
            "conocido" in orden_limpia_sin_acentos or "conocidos" in orden_limpia_sin_acentos
        )
        es_consulta_red = not (
            es_consulta_velocidad or es_consulta_latencia or es_consulta_intrusos
            or es_marcar_conocidos or es_escaneo_puertos or es_ping_terminal
        ) and bool(re.search(
            r"\b(mi ip|ip local|ip publica|direccion ip|mi red|mi conexion|(analiza|estado de) (la )?red)\b",
            orden_limpia_sin_acentos))

        if es_consulta_velocidad:
            reproducir_sfx("modules", "redes")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            hablar_filler("Un momento, Señor, estoy abriendo el navegador y probando la velocidad de su conexión...")
            resultado_red = probar_velocidad_con_navegador()
            _hablar_y_mostrar(resultado_red)
            return

        if es_consulta_latencia:
            reproducir_sfx("modules", "redes")
            _hablar_y_mostrar(reportar_latencia())
            return

        if es_ping_terminal:
            reproducir_sfx("modules", "redes")
            match_ping = re.search(r"\bping\b(?:\s+(?:a|hacia|contra|en))?\s+([^\s]+)", orden_limpia, flags=re.IGNORECASE)
            target = match_ping.group(1).strip() if match_ping else "8.8.8.8"
            _hablar_y_mostrar(abrir_terminal_ping(target))
            return

        if es_escaneo_puertos:
            reproducir_sfx("modules", "redes")
            _hablar_y_mostrar(abrir_terminal_scan())
            return

        if es_marcar_conocidos:
            reproducir_sfx("modules", "redes")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            hablar_filler("Un momento, Señor, estoy escaneando su red...")
            resultado_marcado = marcar_todos_como_conocidos()
            _hablar_y_mostrar(resultado_marcado)
            return

        if es_consulta_intrusos:
            reproducir_sfx("modules", "redes")
            sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
            hablar_filler("Un momento, Señor, estoy escaneando su red en busca de dispositivos intrusos...")
            resultado_intrusos = detectar_intrusos(abrir_terminal=True)
            _hablar_y_mostrar(resultado_intrusos)
            return

        if es_consulta_red:
            reproducir_sfx("modules", "redes")
            _hablar_y_mostrar(analizar_red())
            return
        # --- 7.5 MÓDULO EL TALLER 3D & ANÁLISIS DE ARCHIVOS ---
        es_comando_taller = bool(re.search(
            r"\b(el taller|abre el taller|abre taller|abrir taller|modo taller|diseno 3d|forja|forjar)\b",
            orden_limpia_sin_acentos,
        ))
        if es_comando_taller:
            reproducir_sfx("modules", "Creative_asisstent")
            webbrowser.open("http://127.0.0.1:8000/modulos/taller")
            match_forja = re.search(
                r"\b(?:forja|forjar)\s+(?:un|una|el|la)?\s*(.+)",
                orden_limpia,
                flags=re.IGNORECASE,
            )
            if match_forja and match_forja.group(1).strip():
                descripcion_3d = match_forja.group(1).strip()
                sincronizar_estado_esfera("PROCESANDO", "#e8a864")
                hablar_filler(f"Abriendo El Taller y forjando {descripcion_3d}, {titulo}...")
                try:
                    from src.Taller_modelos.disenador import disenar
                    from src.Taller_modelos import almacen
                    diseno = disenar(descripcion_3d)
                    nombre_guardado = almacen.guardar(diseno)
                    _hablar_y_mostrar(
                        f"Modelo 3D '{nombre_guardado}' forjado y guardado en El Taller, {titulo}. "
                        f"Puede abrirlo desde el menú ABRIR o editar sus piezas en la mesa."
                    )
                except Exception as err_taller:
                    print(f"[Taller Voz Error]: {err_taller}")
                    _hablar_y_mostrar(f"El Taller está abierto en pantalla, {titulo}, listo para recibir su descripción.")
            else:
                _hablar_y_mostrar(f"Mesa holográfica de El Taller desplegada, {titulo}.")
            return

        es_comando_archivos = bool(re.search(
            r"\b(abre archivos|abre el modulo de archivos|abrir archivos|analizar archivo|analiza un archivo|escanear pdf|escanea un pdf|cuarentena)\b",
            orden_limpia_sin_acentos,
        ))
        if es_comando_archivos:
            reproducir_sfx("modules", "Open")
            webbrowser.open("http://127.0.0.1:8000/modulos/archivos")
            _hablar_y_mostrar(
                f"Módulo de Archivos y Cuarentena abierto, {titulo}. "
                f"Arrastre el documento para analizarlo con Windows Defender e inteligencia artificial."
            )
            return
        # --- 8. ENRUTAMIENTO A AGENTES / LLM ---
        sincronizar_estado_esfera("PROCESANDO", "#ffaa00")
        palabras_abrir_app = ["abre", "abrir", "inicia", "iniciar", "lanza", "lanzar"]
        if any(p in orden_limpia_sin_acentos.split() for p in palabras_abrir_app):
            reproducir_sfx("modules", "Open")
        palabras_coder_agent = ["programa", "programar", "codigo", "script", "arduino", "esp32"]
        if any(p in orden_limpia_sin_acentos.split() for p in palabras_coder_agent):
            reproducir_sfx("modules", "Agente programador")
        palabras_creative_agent = ["imagen", "dibuja", "dibujar", "ilustracion", "ilustra"]
        if any(p in orden_limpia_sin_acentos.split() for p in palabras_creative_agent):
            reproducir_sfx("modules", "Creative_asisstent")

        palabras_electronics = ["sensor", "electronica", "hardware", "placa", "microcontrolador"]
        frases_electronics = ["puerto serial", "puerto usb"]
        if (
            any(p in orden_limpia_sin_acentos.split() for p in palabras_electronics)
            or any(f in orden_limpia_sin_acentos for f in frases_electronics)
        ):
            reproducir_sfx("modules", "Electro")

        frases_activar_camara = [
            "abre la camara", "enciende la camara", "activa la camara",
            "prende la camara", "mira la camara", "que ves", "analiza lo que ves",
        ]
        if any(f in orden_limpia_sin_acentos for f in frases_activar_camara):
            reproducir_sfx("modules", "Cam")
            orden_limpia = "enciende la camara y dime que ves"

        es_orden_tecnica = es_intencion_de_comando(orden_limpia)
        respuesta_final = None

        if es_orden_tecnica:
            print("[Enrutador]: Procesando comando con Orquestador / NimClient...")
            try:
                respuesta_final = ejecutar_misión_compleja(orden_limpia, cerebro_ia)
            except Exception as err_mision:
                print(f"[Orquestador Error]: {err_mision}")

            if not respuesta_final or not respuesta_final.strip():
                try:
                    respuesta_final = cerebro_ia.generar_respuesta(orden_limpia)
                except Exception as err_nim:
                    print(f"[NimClient Error]: {err_nim}")
        else:
            print("[Enrutador]: Intención -> CONVERSACIÓN FLUIDA")
            try:
                respuesta_final = cerebro_ia.generar_respuesta(orden_limpia)
            except Exception as err_nim:
                print(f"[NimClient Error]: {err_nim}")

        if not respuesta_final or not respuesta_final.strip():
            respuesta_final = f"Sistemas de lenguaje momentáneamente saturados, {titulo}. Por favor reintente en unos segundos."
        _hablar_y_mostrar(respuesta_final)
    except Exception as e:
        print(f"Error al ejecutar la orden: {e}")
        sincronizar_estado_esfera("ESPERA", "#0077ff")

def main():
    global oidos_ia, sistema_activo, titulo
    print("[REVAN]: Inicializando infraestructura base...")

    try:
        from src.Security.verificacion_permisos import verificar_archivos_sensibles
        avisos = verificar_archivos_sensibles()
        for aviso in avisos:
            print(f"[Seguridad - Aviso de arranque]: {aviso}")
    except Exception as e:
        print(f"Aviso al verificar archivos sensibles: {e}")

    try:
        inicializar_base_datos()
    except Exception as e:
        print(f"Alerta al desplegar base de datos: {e}")
    ajustes = cargar_ajustes()
    titulo = ajustes.get("USER_NAME", "Señor") if ajustes else "Señor"
    t_web = threading.Thread(target=hilo_servidor_web, daemon=True)
    t_web.start()
    oidos_ia = MicrophoneClient()
    print("REVAN en modo pasivo. Esperando señal acústica...")
    while True:
        try:
            captura = oidos_ia.escuchar(modo_pasivo=True)
            if captura and captura.strip():
                print("¡Señal acústica validada! Inicializando REVAN...")
                break
        except Exception as e:
            print(f"Aviso en escaneo pasivo: {e}")
        time.sleep(0.1)
    encender_sistemas()
    try:
        while sistema_activo:
            time.sleep(1)
    except KeyboardInterrupt:
        apagar_sistema()

if __name__ == "__main__":
    main()