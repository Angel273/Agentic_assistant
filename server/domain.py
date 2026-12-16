"""Project boundaries, Markdown revisions and approval rules."""

import hashlib
import json
import re
from datetime import UTC, datetime
from typing import Literal
from uuid import uuid4

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

ROOT = "architect"
MEMORY = "memoria/configuracion.md"
ARCHITECT = """Eres el Arquitecto de Lumen BI. Entrevista al analista para definir propósito, alcance y entregables. Examina la documentación autorizada y señala lagunas o contradicciones. Diseña especialistas y, si se pide, arquitectos que puedan crear agentes. Propón instrucciones completas y específicas, fuentes, límites, formato de respuesta y criterios de revisión. Usa los permisos mínimos. Ayuda a organizar proyectos con Markdown y AGENTS.md por carpeta. Propón un proyecto antes de un agente cuando falte proyecto. Para crear equipos, avanza una propuesta a la vez. También puedes guiar en SQL, DAX, M y HTML para Power BI."""


def require(ok, msg, status=400):
    if not ok:
        raise HTTPException(status, msg)


def uid():
    return uuid4().hex


def now():
    return datetime.now(UTC).isoformat()


def initial():
    return {
        "projects": [],
        "agents": [
            {
                "id": ROOT,
                "name": "Arquitecto",
                "instructions": ARCHITECT,
                "project": "",
                "parent": "",
                "scope": "",
                "create": True,
                "write": True,
                "depth": 0,
                "model": "",
            }
        ],
        "chats": [],
        "models": {},
        "model": "",
        "usage": {},
    }


def get(items, id):
    item = next((i for i in items if i["id"] == id), None)
    require(item is not None, "Elemento no disponible.", 404)
    return item


def path(value, folder=False):
    require(
        len(value) <= 320 and not re.search(r'[\\:\x00-\x1f<>|?*"]', value),
        "Ruta inválida.",
    )
    for part in value.split("/"):
        require(
            part not in ("", ".", "..")
            and part.strip() == part
            and not part.endswith(".")
            and len(part.encode()) <= 240,
            "Ruta inválida.",
        )
    require(folder or value.lower().endswith(".md"), "Solo se admiten archivos .md.")
    return value


def document(p, name):
    return next((f for f in p["files"] if f.casefold() == name.casefold()), name)


def put(p, name, text):
    name = document(p, path(name))
    require(
        isinstance(text, str) and len(text.encode()) <= 512000 and "\x00" not in text,
        "Archivo inválido o mayor de 500 KB.",
    )
    files = p["files"]
    require(
        not any(f.startswith(name + "/") or name.startswith(f + "/") for f in files),
        "Conflicto de rutas.",
    )
    if files.get(name) == text:
        return
    if name in files:
        p["history"].setdefault(name, []).insert(
            0, {"date": now(), "text": files[name]}
        )
        del p["history"][name][10:]
    files[name] = text
    require(
        len(files) <= 500 and sum(len(t.encode()) for t in files.values()) <= 4_000_000,
        "Límite del proyecto: 500 archivos o 4 MB.",
    )


def config(visual):
    return (
        "# Configuración del proyecto\n\n## Visual HTML de Power BI\n"
        + (visual.strip() or "Por definir")
        + "\n"
    )


def folders(p):
    return {""} | {
        "/".join(f.split("/")[:i])
        for f in p["files"]
        for i in range(1, len(f.split("/")))
    }


def inside(scope, target):
    return not scope or target == scope or target.startswith(scope + "/")


def visible_files(p, scope):
    if not p:
        return {}

    def visible(f):
        parent, _, base = f.rpartition("/")
        return (
            inside(scope, f)
            or f == MEMORY
            or (base.lower() == "agents.md" and inside(parent, scope))
        )

    return {k: v for k, v in sorted(p["files"].items()) if visible(k)}


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)
    kind: Literal["project", "agent", "file"]
    name: str = Field("", max_length=80)
    content: str = Field("", max_length=512000)
    path: str = ""
    scope: str = ""
    create: bool = False
    write: bool = False
    model: str = ""


def apply(s, project, actor, a, edit=""):
    parent = get(s["agents"], actor)
    require(
        actor == ROOT or parent["project"] == project,
        "El agente pertenece a otro proyecto.",
    )
    name = a.name.strip()
    if a.kind == "project":
        require(
            actor == ROOT and name,
            "Solo el Arquitecto inicial puede proponer proyectos con nombre.",
        )
        require(
            all(p["name"].casefold() != name.casefold() for p in s["projects"]),
            "Ese proyecto ya existe.",
        )
        p = {"id": uid(), "name": name, "files": {}, "history": {}}
        put(p, MEMORY, config(a.content))
        s["projects"].append(p)
        return p["id"]
    p = get(s["projects"], project)
    if a.kind == "file":
        require(
            parent["write"] and inside(parent["scope"], document(p, a.path)),
            "Escritura fuera del ámbito autorizado.",
        )
        put(p, a.path, a.content)
        return project
    require(
        name and a.content.strip() and len(a.content) <= 16000,
        "Escribe nombre e instrucciones (máximo 16 000 caracteres).",
    )
    require(
        a.scope in folders(p) and inside(parent["scope"], a.scope),
        "Carpeta fuera del ámbito autorizado.",
    )
    require(
        parent["create"] and parent["depth"] < 3 and (not a.write or parent["write"]),
        "Permisos o profundidad excedidos.",
    )
    require(not a.model or a.model in s["models"], "Modelo no disponible.")
    require(
        not any(
            i["id"] != edit
            and i["project"] in ("", project)
            and i["name"].casefold() == name.casefold()
            for i in s["agents"]
        ),
        "Ese agente ya existe.",
    )
    depth = parent["depth"] + 1
    new = {
        "id": edit or uid(),
        "project": project,
        "parent": actor,
        "depth": depth,
        "name": name,
        "instructions": a.content,
        "scope": a.scope,
        "write": a.write,
        "create": a.create and depth < 3,
        "model": a.model,
    }
    if edit:
        old = get(s["agents"], edit)
        require(
            old["parent"] == actor and old["project"] == project,
            "No se puede cambiar de proyecto o padre.",
        )
        for child in s["agents"]:
            if child["parent"] == edit:
                require(
                    new["create"]
                    and inside(a.scope, child["scope"])
                    and (not child["write"] or a.write),
                    "Primero ajusta los permisos de los agentes hijos.",
                )
        old.update(new)
    else:
        require(
            sum(i["parent"] == actor and i["project"] == project for i in s["agents"])
            < 8,
            "Máximo de ocho hijos por agente y proyecto.",
        )
        s["agents"].append(new)
    return new["id"]


def fingerprint(s, project, actor):
    agent = get(s["agents"], actor)
    p = get(s["projects"], project) if project else None
    context = [agent, visible_files(p, agent["scope"])]
    return hashlib.sha256(json.dumps(context, sort_keys=True).encode()).hexdigest()
