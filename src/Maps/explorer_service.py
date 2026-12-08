import re
import urllib.parse
import logging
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
    Resuelve coordenadas (ya sea por nombre de lugar o coordenadas crudas lat/lng),
    fotografía, resumen y enlaces de Google Maps para proyectar en el Globo 3D.
    """
    if not lugar or not lugar.strip():
        return {"ok": False, "error": "Indique el nombre de un lugar o unas coordenadas, Señor."}

    texto = lugar.strip()
    match_coords = _REGEX_COORDENADAS.match(texto)

    if match_coords:
        lat = float(match_coords.group(1))
        lng = float(match_coords.group(2))
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
            return {
                "ok": False,
                "error": "Coordenadas fuera de rango terrestre (latitud -90 a 90, longitud -180 a 180), Señor.",
            }
        geo = _geocodificar_inverso_nominatim(lat, lng)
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
        **urls,
    }

    return {"ok": True, "payload": payload}