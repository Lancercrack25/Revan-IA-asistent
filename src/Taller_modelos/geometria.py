"""Triángulos de cada figura (centrada en el origen, caras hacia afuera)."""
from math import cos, pi, radians, sin


def _revolucion(perfil: list, lados: int = 48) -> list:
    """Gira un perfil [(radio, y), ...], de abajo hacia arriba, alrededor del eje Y."""
    def punto(r, y, i):
        a = 2 * pi * i / lados
        return (r * sin(a), y, r * cos(a))

    caras = []
    for (r1, y1), (r2, y2) in zip(perfil, perfil[1:]):
        for i in range(lados):
            a, b = punto(r1, y1, i), punto(r1, y1, i + 1)
            c, d = punto(r2, y2, i + 1), punto(r2, y2, i)
            if r1 > 1e-9:
                caras.append((a, b, c))
            if r2 > 1e-9:
                caras.append((a, c, d))
    return caras


def _caja(x, y, z) -> list:
    v = [(sx * x / 2, sy * y / 2, sz * z / 2) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    lados = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return [t for a, b, c, d in lados for t in ((v[a], v[b], v[c]), (v[a], v[c], v[d]))]


def _colocar(p, rotacion, posicion):
    """Igual que Three.js: gira en Z, luego Y, luego X, y traslada."""
    x, y, z = p
    rx, ry, rz = map(radians, rotacion)
    x, y = x * cos(rz) - y * sin(rz), x * sin(rz) + y * cos(rz)
    x, z = x * cos(ry) + z * sin(ry), -x * sin(ry) + z * cos(ry)
    y, z = y * cos(rx) - z * sin(rx), y * sin(rx) + z * cos(rx)
    return (x + posicion[0], y + posicion[1], z + posicion[2])


def triangulos(pieza: dict) -> list:
    x, y, z = pieza["medidas"]
    r, tipo = x / 2, pieza["tipo"]
    if tipo == "caja":
        caras = _caja(x, y, z)
    elif tipo == "cilindro":
        caras = _revolucion([(0, -y / 2), (r, -y / 2), (r, y / 2), (0, y / 2)])
    elif tipo == "cono":
        caras = _revolucion([(0, -y / 2), (r, -y / 2), (0, y / 2)])
    else:
        caras = _revolucion([(r * sin(pi * i / 24), -r * cos(pi * i / 24)) for i in range(25)])
    return [[_colocar(p, pieza["rotacion"], pieza["posicion"]) for p in cara] for cara in caras]
