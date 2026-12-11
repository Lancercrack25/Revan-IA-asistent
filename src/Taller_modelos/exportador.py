"""Diseño -> STL para impresión 3D."""
from .geometria import triangulos


def a_stl(diseno: dict) -> str:
    lineas = ["solid revan"]
    for pieza in diseno["piezas"]:
        for cara in triangulos(pieza):
            lineas += ["facet normal 0 0 0", "outer loop"]
            # La impresora usa Z como altura; en la mesa la altura es Y
            lineas += [f"vertex {x:.4f} {-z:.4f} {y:.4f}" for x, y, z in cara]
            lineas += ["endloop", "endfacet"]
    return "\n".join(lineas + ["endsolid revan"])
