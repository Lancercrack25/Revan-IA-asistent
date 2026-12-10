import os
import ctypes
import asyncio
import urllib.parse
import webbrowser
import numpy as np
import soundcard as sc
import sounddevice as sd
from scipy.io.wavfile import write
from shazamio import Shazam

TEMP_WAV = os.path.join(os.path.dirname(__file__), "temp_escucha.wav")

def capturar_audio_sistema(segundos: int = 8) -> str:
    """
    1. Graba lo que suena en la PC (loopback del altavoz predeterminado).
    2. Si no hay sonido o falla, usa el micrófono.
    """
    print(f"[Music Detector]: Iniciando escucha ({segundos}s)...")
    if os.name == "nt":
        ctypes.windll.ole32.CoInitialize(None)  # necesario si se llama desde otro hilo

    samplerate = 44100
    grabacion = None
    try:
        altavoz = sc.default_speaker()
        loopback = sc.get_microphone(id=str(altavoz.name), include_loopback=True)
        with loopback.recorder(samplerate=samplerate) as grabador:
            datos = grabador.record(numframes=segundos * samplerate)
        if np.abs(datos).max() > 0.01:
            grabacion = (np.clip(datos, -1, 1) * 32767).astype(np.int16)
            print(f"[Music Detector]: Capturado audio interno de '{altavoz.name}'.")
        else:
            print("[Music Detector]: El audio interno está en silencio. Probando micrófono...")
    except Exception as e:
        print(f"[Music Detector Warning]: Loopback no disponible ({e}). Probando micrófono...")

    if grabacion is None:
        grabacion = sd.rec(segundos * samplerate, samplerate=samplerate, channels=1, dtype="int16")
        sd.wait()
        print("[Music Detector]: Capturado con el micrófono.")

    write(TEMP_WAV, samplerate, grabacion)
    return TEMP_WAV

async def _reconocer_async(ruta_wav: str):
    shazam = Shazam()
    return await shazam.recognize(ruta_wav)

def identificar_y_abrir_cancion() -> str:
    try:
        archivo = capturar_audio_sistema(segundos=8)

        # Manejo asíncrono para Shazamio
        try:
            res = asyncio.run(_reconocer_async(archivo))
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            res = loop.run_until_complete(_reconocer_async(archivo))

        # Limpieza del archivo temporal
        if os.path.exists(archivo):
            try:
                os.remove(archivo)
            except Exception:
                pass

        track = res.get("track", {})
        if not track:
            return "No logré identificar la canción, Señor. Asegúrese de que el sonido sea claro."

        titulo = track.get("title", "Desconocida")
        artista = track.get("subtitle", "Artista Desconocido")
        query = urllib.parse.quote_plus(f"{titulo} {artista}")
        webbrowser.open(f"https://www.youtube.com/results?search_query={query}")

        return f"La canción es '{titulo}' de {artista}. Abrí la búsqueda en YouTube para usted, Señor."

    except Exception as e:
        print(f"[Music Detector Exception]: {e}")
        return f"Hubo una interrupción al intentar procesar el reconocedor de música: {e}"


if __name__ == "__main__":
    print("RESULTADO:", identificar_y_abrir_cancion().replace("\n", " "), flush=True)