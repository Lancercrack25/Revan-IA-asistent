import os
from collections import deque
from PIL import Image

RAIZ = os.path.dirname(os.path.abspath(__file__))
RUTA_ORIGEN = os.path.join(RAIZ, "assets", "revan.webp")
RUTA_SALIDA = os.path.join(RAIZ, "assets", "revan.ico")


def quitar_fondo_blanco(img: Image.Image, umbral: int = 238) -> Image.Image:
    """Elimina solo el fondo blanco conectado a los bordes exteriores."""
    img = img.convert("RGBA")
    px = img.load()
    w, h = img.size
    visitados = set()
    cola = deque()

    for x in range(w):
        cola.append((x, 0))
        cola.append((x, h - 1))
    for y in range(h):
        cola.append((0, y))
        cola.append((w - 1, y))

    while cola:
        x, y = cola.popleft()
        if (x, y) in visitados or not (0 <= x < w and 0 <= y < h):
            continue
        visitados.add((x, y))
        r, g, b, a = px[x, y]
        if a < 10 or (r >= umbral and g >= umbral and b >= umbral):
            px[x, y] = (r, g, b, 0)
            cola.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))

    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
        lado = max(img.size)
        lienzo = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
        lienzo.paste(img, ((lado - img.width) // 2, (lado - img.height) // 2))
        img = lienzo
    return img


def main():
    if not os.path.exists(RUTA_ORIGEN):
        raise FileNotFoundError(f"Guarda primero tu imagen como: {RUTA_ORIGEN}")

    with Image.open(RUTA_ORIGEN) as raw:
        img = raw.convert("RGBA")

    img.thumbnail((256, 256), Image.Resampling.LANCZOS)

    esquinas = [
        img.getpixel((0, 0)),
        img.getpixel((img.width - 1, 0)),
        img.getpixel((0, img.height - 1)),
        img.getpixel((img.width - 1, img.height - 1)),
    ]
    if all(p[3] > 200 and p[0] >= 230 and p[1] >= 230 and p[2] >= 230 for p in esquinas):
        img = quitar_fondo_blanco(img)

    os.makedirs(os.path.dirname(RUTA_SALIDA), exist_ok=True)
    tamanos = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
    img.save(RUTA_SALIDA, format="ICO", sizes=tamanos)
    print(f"[OK] Ícono válido generado en: {RUTA_SALIDA}")


if __name__ == "__main__":
    main()