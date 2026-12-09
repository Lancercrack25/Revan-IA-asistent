import re
import os
import json
import urllib.parse
import logging
from functools import lru_cache
import requests

logger = logging.getLogger("REVAN.WorldExplorer")

_HEADERS_HTTP = {
    "User-Agent": "REVAN-AI-Assistant/1.0 (WorldExplorerModule; contact@revan.local)",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
}

# Detecta coordenadas decimales como "20.6597, -103.3496", "-33.8688 151.2093" o "48.8584°, 2.2945°"
_REGEX_COORDENADAS = re.compile(
    r"^\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*$"
)

_ALIAS_MI_UBICACION = {
    "mi ubicacion",
    "mi ubicación",
    "donde estoy",
    "dónde estoy",
    "ubicacion actual",
    "ubicación actual",
    "aqui",
    "aquí",
}

_WMO_CODIGOS = {
    0: ("Despejado", "fa-sun"),
    1: ("Mayormente despejado", "fa-cloud-sun"),
    2: ("Parcialmente nublado", "fa-cloud-sun"),
    3: ("Nublado", "fa-cloud"),
    45: ("Niebla", "fa-smog"),
    48: ("Niebla con escarcha", "fa-smog"),
    51: ("Llovizna ligera", "fa-cloud-rain"),
    53: ("Llovizna moderada", "fa-cloud-rain"),
    55: ("Llovizna densa", "fa-cloud-rain"),
    61: ("Lluvia ligera", "fa-cloud-showers-heavy"),
    63: ("Lluvia moderada", "fa-cloud-showers-heavy"),
    65: ("Lluvia fuerte", "fa-cloud-showers-heavy"),
    71: ("Nieve ligera", "fa-snowflake"),
    73: ("Nieve moderada", "fa-snowflake"),
    75: ("Nieve intensa", "fa-snowflake"),
    80: ("Chubascos ligeros", "fa-cloud-sun-rain"),
    81: ("Chubascos moderados", "fa-cloud-sun-rain"),
    82: ("Chubascos violentos", "fa-cloud-showers-heavy"),
    95: ("Tormenta eléctrica", "fa-bolt"),
    96: ("Tormenta con granizo", "fa-bolt"),
    99: ("Tormenta fuerte con granizo", "fa-bolt"),
}


def _clasificar_aqi(us_aqi: int | float | None) -> str:
    if us_aqi is None:
        return "Sin datos"
    if us_aqi <= 50:
        return "Buena"
    if us_aqi <= 100:
        return "Moderada"
    if us_aqi <= 150:
        return "Dañina (sensibles)"
    return "Mala"


@lru_cache(maxsize=1)
def obtener_ubicacion_actual() -> dict:
    """
    Detecta la ubicación real del equipo automáticamente vía IP pública,
    con respaldo opcional en config/settings.json.
    """
    try:
        ruta_settings = os.path.join("config", "settings.json")
        if os.path.exists(ruta_settings):
            with open(ruta_settings, "r", encoding="utf-8") as f:
                cfg = json.load(f)
            if "LAT_BASE" in cfg and "LNG_BASE" in cfg:
                return {
                    "lat": float(cfg["LAT_BASE"]),
                    "lng": float(cfg["LNG_BASE"]),
                    "ciudad": cfg.get("CIUDAD_BASE", "Base Local"),
                    "pais": cfg.get("PAIS_BASE", ""),
                    "fuente": "settings.json",
                }
    except Exception as e:
        logger.debug(f"No se pudo leer ubicación desde settings.json: {e}")

    try:
        resp = requests.get("https://ipwho.is/", headers=_HEADERS_HTTP, timeout=5)
        if resp.status_code == 200:
            data = resp.json()
            if data.get("success") and data.get("latitude") is not None:
                return {
                    "lat": float(data["latitude"]),
                    "lng": float(data["longitude"]),
                    "ciudad": data.get("city") or data.get("region") or "Ubicación Actual",
                    "pais": data.get("country") or "",
                    "fuente": "ipwho.is",
                }
    except Exception as e:
        logger.debug(f"ipwho.is no disponible: {e}")

    try:
        resp = requests.get("http://ip-api.com/json/", headers=_HEADERS_HTTP, timeout=5)
        if resp.status_code == 200:
            data = resp.json()
            if data.get("status") == "success" and data.get("lat") is not None:
                return {
                    "lat": float(data["lat"]),
                    "lng": float(data["lon"]),
                    "ciudad": data.get("city") or data.get("regionName") or "Ubicación Actual",
                    "pais": data.get("country") or "",
                    "fuente": "ip-api",
                }
    except Exception as e:
        logger.debug(f"ip-api no disponible: {e}")

    return {
        "lat": 0.0,
        "lng": 0.0,
        "ciudad": "Origen Global",
        "pais": "",
        "fuente": "fallback",
    }


@lru_cache(maxsize=64)
def _obtener_info_wikipedia(titulo_busqueda: str) -> dict:
    """Obtiene foto en alta calidad y resumen enciclopédico desde Wikipedia REST API."""
    if not titulo_busqueda or titulo_busqueda.startswith(("Coordenadas ", "Punto Oceánico")):
        return {"imagen_url": "", "resumen": ""}

    for idioma in ("es", "en"):
        try:
            slug = urllib.parse.quote(titulo_busqueda.strip().replace(" ", "_"))
            url = f"https://{idioma}.wikipedia.org/api/rest_v1/page/summary/{slug}"
            resp = requests.get(url, headers=_HEADERS_HTTP, timeout=6)
            if resp.status_code == 200:
                data = resp.json()
                imagen = (
                    (data.get("originalimage") or {}).get("source")
                    or (data.get("thumbnail") or {}).get("source")
                    or ""
                )
                extracto = (data.get("extract") or "").strip()
                if imagen or extracto:
                    return {
                        "imagen_url": imagen,
                        "resumen": extracto[:320] + ("..." if len(extracto) > 320 else ""),
                    }
        except Exception as e:
            logger.debug(f"Wikipedia ({idioma}) sin resultado para '{titulo_busqueda}': {e}")
    return {"imagen_url": "", "resumen": ""}


@lru_cache(maxsize=64)
def _geocodificar_nominatim(consulta: str) -> dict | None:
    """Convierte el nombre de cualquier lugar o ciudad del mundo en coordenadas GPS reales."""
    try:
        params = {
            "q": consulta,
            "format": "json",
            "limit": 1,
            "addressdetails": 1,
        }
        resp = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params=params,
            headers=_HEADERS_HTTP,
            timeout=8,
        )
        if resp.status_code == 200:
            resultados = resp.json()
            if resultados:
                item = resultados[0]
                address = item.get("address") or {}
                pais = address.get("country", "")
                nombre_corto = (
                    item.get("name")
                    or address.get("city")
                    or address.get("town")
                    or address.get("village")
                    or consulta
                )
                return {
                    "lugar": item.get("display_name", consulta),
                    "nombre_corto": nombre_corto,
                    "pais": pais,
                    "lat": float(item["lat"]),
                    "lng": float(item["lon"]),
                }
    except Exception as e:
        logger.warning(f"Error consultando Nominatim (/search) para '{consulta}': {e}")
    return None


@lru_cache(maxsize=64)
def _geocodificar_inverso_nominatim(lat: float, lng: float) -> dict:
    """Resuelve cualquier par (lat, lng) del planeta, incluso en zonas remotas u océanos."""
    nombre_corto = f"Coordenadas {lat:.4f}°, {lng:.4f}°"
    direccion_completa = nombre_corto
    pais = "Coordenadas Globales"
    clave_wiki = ""

    try:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={
                "lat": lat,
                "lon": lng,
                "format": "jsonv2",
                "addressdetails": 1,
            },
            headers=_HEADERS_HTTP,
            timeout=8,
        )
        if resp.status_code == 200:
            data = resp.json()
            if not data.get("error"):
                address = data.get("address") or {}
                clave_wiki = (
                    address.get("city")
                    or address.get("town")
                    or address.get("village")
                    or address.get("municipality")
                    or address.get("state")
                    or data.get("name")
                    or ""
                )
                direccion_completa = data.get("display_name") or direccion_completa
                partes = [p.strip() for p in direccion_completa.split(",") if p.strip()]
                if partes:
                    nombre_corto = partes[0]
                pais = address.get("country") or pais
            else:
                nombre_corto = f"Punto Oceánico ({lat:.4f}°, {lng:.4f}°)"
                direccion_completa = f"Latitud {lat:.4f}°, Longitud {lng:.4f}° — Aguas Internacionales"
                pais = "Océano / Zona Remota"
    except Exception as e:
        logger.warning(f"Error consultando Nominatim (/reverse) para ({lat}, {lng}): {e}")

    return {
        "lugar": direccion_completa,
        "nombre_corto": nombre_corto,
        "clave_wiki": clave_wiki or nombre_corto,
        "pais": pais,
        "lat": lat,
        "lng": lng,
    }


@lru_cache(maxsize=32)
def _obtener_clima_y_zona(lat_grid: float, lng_grid: float) -> dict:
    """Consulta clima actual, pronóstico a 3 días, elevación y calidad del aire vía Open-Meteo."""
    resultado = {
        "disponible": False,
        "temperatura": None,
        "sensacion": None,
        "humedad": None,
        "viento_kmh": None,
        "condicion": "Sin telemetría",
        "icono": "fa-satellite",
        "es_dia": True,
        "elevacion_m": None,
        "zona_horaria": "UTC",
        "hora_local": "--:--",
        "amanecer": "--:--",
        "atardecer": "--:--",
        "aqi": None,
        "aqi_estado": "Sin datos",
        "uv_index": None,
        "pronostico": [],
    }

    try:
        resp = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat_grid,
                "longitude": lng_grid,
                "current": "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m",
                "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max",
                "timezone": "auto",
                "forecast_days": 3,
            },
            timeout=6,
        )
        if resp.status_code == 200:
            data = resp.json()
            cur = data.get("current") or {}
            daily = data.get("daily") or {}
            code = int(cur.get("weather_code", -1))
            condicion, icono = _WMO_CODIGOS.get(code, ("Variable", "fa-cloud"))

            hora_iso = cur.get("time", "")
            hora_local = hora_iso.split("T")[1] if "T" in hora_iso else "--:--"

            amanecer_lista = daily.get("sunrise") or []
            atardecer_lista = daily.get("sunset") or []
            uv_lista = daily.get("uv_index_max") or []

            pronostico = []
            fechas = daily.get("time") or []
            maxs = daily.get("temperature_2m_max") or []
            mins = daily.get("temperature_2m_min") or []
            probs = daily.get("precipitation_probability_max") or []
            codes_d = daily.get("weather_code") or []

            for i in range(min(3, len(fechas))):
                _, ic_d = _WMO_CODIGOS.get(int(codes_d[i]), ("Variable", "fa-cloud"))
                pronostico.append({
                    "fecha": fechas[i][5:],
                    "max": round(maxs[i]),
                    "min": round(mins[i]),
                    "lluvia_prob": probs[i] if i < len(probs) else 0,
                    "icono": ic_d,
                })

            resultado.update({
                "disponible": True,
                "temperatura": cur.get("temperature_2m"),
                "sensacion": cur.get("apparent_temperature"),
                "humedad": cur.get("relative_humidity_2m"),
                "viento_kmh": cur.get("wind_speed_10m"),
                "condicion": condicion,
                "icono": icono,
                "es_dia": bool(cur.get("is_day", 1)),
                "elevacion_m": data.get("elevation"),
                "zona_horaria": data.get("timezone_abbreviation") or data.get("timezone") or "UTC",
                "hora_local": hora_local,
                "amanecer": amanecer_lista[0].split("T")[1] if amanecer_lista and "T" in amanecer_lista[0] else "--:--",
                "atardecer": atardecer_lista[0].split("T")[1] if atardecer_lista and "T" in atardecer_lista[0] else "--:--",
                "uv_index": uv_lista[0] if uv_lista else None,
                "pronostico": pronostico,
            })
    except Exception as e:
        logger.warning(f"Open-Meteo forecast sin respuesta para ({lat_grid}, {lng_grid}): {e}")

    try:
        resp_aq = requests.get(
            "https://air-quality-api.open-meteo.com/v1/air-quality",
            params={
                "latitude": lat_grid,
                "longitude": lng_grid,
                "current": "us_aqi,uv_index",
            },
            timeout=5,
        )
        if resp_aq.status_code == 200:
            cur_aq = resp_aq.json().get("current") or {}
            aqi_val = cur_aq.get("us_aqi")
            resultado["aqi"] = aqi_val
            resultado["aqi_estado"] = _clasificar_aqi(aqi_val)
            if cur_aq.get("uv_index") is not None:
                resultado["uv_index"] = cur_aq.get("uv_index")
    except Exception:
        pass

    return resultado


def construir_urls_google_maps(lat: float, lng: float, nombre_lugar: str) -> dict:
    """Genera enlaces directos a Google Maps y Street View."""
    query_encoded = urllib.parse.quote(f"{nombre_lugar} @{lat},{lng}")
    return {
        "google_maps_url": f"https://www.google.com/maps/search/?api=1&query={lat},{lng}",
        "google_maps_busqueda_url": f"https://www.google.com/maps/search/?api=1&query={query_encoded}",
        "street_view_url": f"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint={lat},{lng}",
    }


def buscar_y_preparar_destino(lugar: str, motivo: str = "", pais_o_zona: str = "") -> dict:
    """
    Resuelve coordenadas (nombre de lugar, coordenadas crudas lat/lng o 'mi ubicación'),
    fotografía, resumen, telemetría climática (Open-Meteo), ubicación de origen real
    y enlaces de Google Maps para proyectar en el Globo 3D.
    """
    if not lugar or not lugar.strip():
        return {"ok": False, "error": "Indique el nombre de un lugar o unas coordenadas, Señor."}

    texto = lugar.strip()
    origen = obtener_ubicacion_actual()

    if texto.lower() in _ALIAS_MI_UBICACION:
        if origen["fuente"] == "fallback":
            return {
                "ok": False,
                "error": "No logré detectar su ubicación actual sin conexión externa, Señor.",
            }
        geo = _geocodificar_inverso_nominatim(round(origen["lat"], 4), round(origen["lng"], 4))
        termino_wiki = origen["ciudad"] or geo["clave_wiki"]
    else:
        match_coords = _REGEX_COORDENADAS.match(texto)
        if match_coords:
            lat = float(match_coords.group(1))
            lng = float(match_coords.group(2))
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
                return {
                    "ok": False,
                    "error": "Coordenadas fuera de rango terrestre (latitud -90 a 90, longitud -180 a 180), Señor.",
                }
            geo = _geocodificar_inverso_nominatim(round(lat, 4), round(lng, 4))
            geo["lat"] = lat
            geo["lng"] = lng
            termino_wiki = geo["clave_wiki"]
        else:
            consulta = f"{texto}, {pais_o_zona.strip()}" if pais_o_zona and pais_o_zona.strip() else texto
            geo = _geocodificar_nominatim(consulta)
            if not geo:
                return {
                    "ok": False,
                    "error": f"No logré triangular las coordenadas de '{consulta}', Señor. Intente especificar el país.",
                }
            termino_wiki = geo["nombre_corto"]

    wiki = _obtener_info_wikipedia(termino_wiki)
    clima_zona = _obtener_clima_y_zona(round(geo["lat"], 2), round(geo["lng"], 2))
    urls = construir_urls_google_maps(geo["lat"], geo["lng"], geo["nombre_corto"])

    payload = {
        "lugar": geo["nombre_corto"],
        "direccion_completa": geo["lugar"],
        "pais": geo["pais"],
        "lat": geo["lat"],
        "lng": geo["lng"],
        "motivo": motivo.strip() or wiki["resumen"] or geo["lugar"],
        "resumen": wiki["resumen"] or geo["lugar"],
        "imagen_url": wiki["imagen_url"],
        "clima_zona": clima_zona,
        "origen": origen,
        **urls,
    }

    return {"ok": True, "payload": payload}