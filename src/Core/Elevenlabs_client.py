import os
import re
import asyncio
import threading
import pygame

try:
    import edge_tts
    HAS_EDGE_TTS = True
except ImportError:
    HAS_EDGE_TTS = False

try:
    import pyttsx3
    HAS_PYTTSX3 = True
except ImportError:
    HAS_PYTTSX3 = False


class ElevenLabsClient:
    def __init__(self):
        self.voz_principal = "es-MX-JorgeNeural"
        self._lock_voz = threading.Lock()

        if not pygame.mixer.get_init():
            pygame.mixer.init()

    def _limpiar_texto_para_tts(self, texto: str) -> str:
        if not texto:
            return ""
        return re.sub(r'\s+', ' ', texto).strip()

    async def _generar_audio_edge(self, texto: str, ruta_salida: str):
        comunicador = edge_tts.Communicate(texto, self.voz_principal)
        await comunicador.save(ruta_salida)

    def _hablar_edge_tts(self, texto_limpio: str, avisar_reproduciendo=None) -> bool:
        if not HAS_EDGE_TTS:
            return False

        output_filename = "output_voz.mp3"
        try:
            try:
                loop = asyncio.get_running_loop()
            except RuntimeError:
                loop = None

            if loop and loop.is_running():
                future = asyncio.run_coroutine_threadsafe(
                    self._generar_audio_edge(texto_limpio, output_filename), loop
                )
                future.result(timeout=8)
            else:
                asyncio.run(self._generar_audio_edge(texto_limpio, output_filename))

            if avisar_reproduciendo:
                avisar_reproduciendo()

            pygame.mixer.music.load(output_filename)
            pygame.mixer.music.play()
            while pygame.mixer.music.get_busy():
                pygame.time.Clock().tick(10)
            pygame.mixer.music.unload()

            if os.path.exists(output_filename):
                os.remove(output_filename)
            return True

        except Exception as e:
            print(f"[Voz]: Falló edge-tts ({e}), cambiando a voz local de Windows...")
            if os.path.exists(output_filename):
                try:
                    os.remove(output_filename)
                except Exception:
                    pass
            return False

    def _hablar_offline(self, texto_limpio: str, avisar_reproduciendo=None):
        if not HAS_PYTTSX3:
            print("[Voz Error]: No hay motores de voz disponibles (instala edge-tts o pyttsx3).")
            return
        try:
            engine = pyttsx3.init()
            engine.setProperty("rate", 175)
            if avisar_reproduciendo:
                avisar_reproduciendo()
            engine.say(texto_limpio)
            engine.runAndWait()
            engine.stop()
        except Exception as e:
            print(f"[Voz Error]: Falló la voz local de Windows: {e}")

    def hablar(self, text: str, voice: str = None, avisar_reproduciendo=None):
        texto_limpio = self._limpiar_texto_para_tts(text)
        if not texto_limpio:
            return

        with self._lock_voz:
            exito = self._hablar_edge_tts(texto_limpio, avisar_reproduciendo=avisar_reproduciendo)
            if not exito:
                self._hablar_offline(texto_limpio, avisar_reproduciendo=avisar_reproduciendo)

    def precalentar_en_hilo(self):
        # Mantenido por compatibilidad con main.py / servidor.py
        pass


client_voz = ElevenLabsClient()


def hablar_en_hilo_seguro(texto: str):
    threading.Thread(
        target=client_voz.hablar,
        args=(texto,),
        daemon=True
    ).start()