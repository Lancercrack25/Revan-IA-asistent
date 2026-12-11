"""Página y API del Taller."""
import os

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, PlainTextResponse
from starlette.concurrency import run_in_threadpool

from . import almacen
from .disenador import disenar
from .exportador import a_stl
from .modelo import normalizar


def _solo_revan(request: Request):
    if request.headers.get("x-revan") != "1":  # impide peticiones desde otras webs
        raise HTTPException(403, "Origen no permitido")


router = APIRouter()
api = APIRouter(prefix="/api/taller", dependencies=[Depends(_solo_revan)])


@router.get("/modulos/taller")
def pagina():
    ruta = os.path.join(os.path.dirname(__file__), "..", "Interfaces", "web", "info_taller.html")
    with open(ruta, encoding="utf-8") as f:
        return HTMLResponse(f.read())


@api.post("")
async def crear(request: Request):
    datos = await request.json()
    try:
        return await run_in_threadpool(disenar, str(datos.get("orden", "")), datos.get("actual"))
    except Exception as e:
        print(f"[Taller]: {e}")
        raise HTTPException(502, "No pude generar el diseño. Descríbelo de otra forma.")


@api.post("/stl")
async def stl(request: Request):
    return PlainTextResponse(a_stl(normalizar(await request.json())))


@api.post("/guardados")
async def guardar(request: Request):
    return {"nombre": almacen.guardar(normalizar(await request.json()))}


@api.get("/guardados")
def listar():
    return almacen.listar()


@api.get("/guardados/{nombre}")
def abrir(nombre: str):
    try:
        return almacen.abrir(nombre)
    except (OSError, ValueError):
        raise HTTPException(404, "No encontré ese diseño")


router.include_router(api)
