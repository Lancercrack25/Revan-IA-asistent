import urllib.parse
import logging
import requests

logger = logging.getLogger("REVAN.WorldExplorer")

_HEADERS_HTTP = {
    "User-Agent": "REVAN-AI-Assistant/1.0 (WorldExplorerModule; contact@revan.local)",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
}

# Respaldo rápido por si Nominatim tarda o no hay conexión momentánea
_DESTINOS_RESPALDO = {
    "kioto": {
        "lugar": "Kioto, Japón",
        "pais": "Japón",
        "lat": 35.0116,
        "lng": 135.7681,
        "resumen": "Antigua capital imperial de Japón, célebre por sus templos budistas, jardines zen y santuarios sintoístas.",
        "imagen_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Kiyomizu-dera_in_Kyoto-r.jpg/800px-Kiyomizu-dera_in_Kyoto-r.jpg",
    },
    "guadalajara": {
        "lugar": "Guadalajara, Jalisco, México",
        "pais": "México",
        "lat": 20.6597,
        "lng": -103.3496,
        "resumen": "Capital de Jalisco, centro tecnológico y cultural de México, cuna del mariachi y el tequila.",
        "imagen_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Catedral_de_Guadalajara_2018.jpg/800px-Catedral_de_Guadalajara_2018.jpg",
    },
    "reikiavik": {
        "lugar": "Reikiavik, Islandia",
        "pais": "Islandia",
        "lat": 64.1466,
        "lng": -21.9426,
        "resumen": "Capital más septentrional del mundo, puerta de entrada a auroras boreales, géiseres y campos geotérmicos.",
        "imagen_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5d/Reykjavik_view_from_Hallgrimskirkja.jpg/800px-Reykjavik_view_from_Hallgrimskirkja.jpg",
    },
}


def _obtener_info_wikipedia(titulo_busqueda: str) -> dict:
    """Obtiene foto en alta calidad y resumen enciclopédico desde Wikipedia REST API."""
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
    """Convierte el nombre de un lugar o ciudad en coordenadas GPS reales."""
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
        logger.warning(f"Error consultando Nominatim para '{consulta}': {e}")
    return None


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
    Resuelve coordenadas, fotografía, resumen y enlaces de Google Maps
    para proyectar un destino en el Globo 3D del Dashboard.
    """
    if not lugar or not lugar.strip():
        return {"ok": False, "error": "Indique el nombre de un lugar, ciudad o monumento, Señor."}

    consulta = f"{lugar.strip()}, {pais_o_zona.strip()}" if pais_o_zona and pais_o_zona.strip() else lugar.strip()
    clave_normalizada = lugar.strip().lower()

    geo = _geocodificar_nominatim(consulta)
    if not geo and clave_normalizada in _DESTINOS_RESPALDO:
        respaldo = _DESTINOS_RESPALDO[clave_normalizada]
        geo = {
            "lugar": respaldo["lugar"],
            "nombre_corto": lugar.strip().title(),
            "pais": respaldo["pais"],
            "lat": respaldo["lat"],
            "lng": respaldo["lng"],
        }

    if not geo:
        return {
            "ok": False,
            "error": f"No logré triangular las coordenadas de '{consulta}', Señor. Intente especificar el país.",
        }

    wiki = _obtener_info_wikipedia(geo["nombre_corto"])
    if not wiki["imagen_url"] and clave_normalizada in _DESTINOS_RESPALDO:
        wiki["imagen_url"] = _DESTINOS_RESPALDO[clave_normalizada]["imagen_url"]
    if not wiki["resumen"] and clave_normalizada in _DESTINOS_RESPALDO:
        wiki["resumen"] = _DESTINOS_RESPALDO[clave_normalizada]["resumen"]

    urls = construir_urls_google_maps(geo["lat"], geo["lng"], geo["nombre_corto"])

    payload = {
        "lugar": geo["nombre_corto"],
        "direccion_completa": geo["lugar"],
        "pais": geo["pais"],
        "lat": geo["lat"],
        "lng": geo["lng"],
        "motivo": motivo.strip() or wiki["resumen"] or f"Coordenadas trianguladas para {geo['nombre_corto']}.",
        "resumen": wiki["resumen"],
        "imagen_url": wiki["imagen_url"],
        **urls,
    }

    return {"ok": True, "payload": payload}