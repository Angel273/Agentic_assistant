"""Account boundaries, virtual folders and file operations."""

import copy
import re
from typing import Literal

from pydantic import BaseModel, Field

from .domain import MEMORY, ROOT, get, inside, now, path, put, require, uid

GLOBAL = "global"
DEFAULT = "personal"


def all_spaces(s):
    return s["spaces"] + s["projects"]


def space(s, id):
    return get(all_spaces(s), id)


def account(p):
    return p.get("account") or (p["id"] if p.get("kind") == "account" else "")


def allowed(a, p):
    return (
        a["id"] in (ROOT, "general")
        or a["project"] == GLOBAL
        or (p is not None and a["project"] in (p["id"], account(p)))
    )


def node(folder=False):
    return {
        "id": uid(),
        "folder": folder,
        "modified": now(),
        "mode": "inherit",
        "star": False,
    }


def ensure(p):
    nodes = p.setdefault("nodes", {})
    p.setdefault("trash", [])
    for f in list(p["files"]) + list(nodes):
        if f not in nodes:
            nodes[f] = node()
        parent = f.rpartition("/")[0]
        while parent:
            if parent not in nodes:
                nodes[parent] = node(True)
            require(nodes[parent]["folder"], "La ruta contiene un archivo.")
            parent = parent.rpartition("/")[0]
        require(nodes[f]["folder"] == (f not in p["files"]), "Conflicto de nombres.")
    require(len(nodes) <= 3000, "Máximo de 3000 elementos por espacio.")
    return p


def make(kind, name, id=None, description="", color="#608dfa"):
    p = {
        "id": id or uid(),
        "name": name,
        "kind": kind,
        "description": description,
        "color": color,
        "files": {},
        "history": {},
        "status": "Activo",
        "created": now(),
        "shares": [],
    }
    if kind != "project":
        put(p, "MEMORY.md", "# " + name + "\n")
    if kind == "account":
        put(p, "ACCOUNT.md", "# " + name + "\n\n" + description)
    return ensure(p)


def migrate(s):
    legacy = "spaces" not in s
    if legacy:
        s["spaces"] = [
            make("global", "Memoria personal", GLOBAL),
            make("account", "Mis proyectos", DEFAULT),
        ]
        for p in s["projects"]:
            p.update(
                kind="project",
                account=DEFAULT,
                status="Activo",
                description="",
                shares=[],
                created=now(),
            )
        s["templates"] = []
    for p in all_spaces(s):
        ensure(p)
    if legacy:
        agents = {a["id"]: a for a in s["agents"]}
        projects = {p["id"]: p for p in s["projects"]}
        for chat in s["chats"]:
            if agent := agents.get(chat["agent"]):
                chat["policy"] = policy_stamp(
                    s, projects.get(chat.get("project")), agent
                )
    return s


def create(s, a, context):
    migrate(s)
    name = a.name.strip()
    require(name, "Escribe un nombre.")
    if a.kind == "account":
        require(
            all(i["name"].casefold() != name.casefold() for i in s["spaces"]),
            "La cuenta ya existe.",
        )
        p = make("account", name, description=a.content, color=a.color)
        s["spaces"].append(p)
        return p["id"]
    aid = a.account or (account(space(s, context)) if context else DEFAULT)
    require(space(s, aid)["kind"] == "account", "Selecciona una cuenta.")
    require(
        not any(
            i["account"] == aid and i["name"].casefold() == name.casefold()
            for i in s["projects"]
        ),
        "Ese proyecto ya existe.",
    )
    p = make("project", name, description=a.content)
    p["account"] = aid
    put(p, "PROJECT.md", "# " + name + "\n\n" + a.content)
    put(p, "MEMORY.md", "# Memoria del proyecto\n")
    if a.template and a.template != "Operativo":
        if a.template in [
            "Business Intelligence",
            "Power BI",
            "SQL",
            "HTML",
            "Modelado",
            "Procesos",
            "Automatización",
        ]:
            for folder in [a.template, "Documentación", "Desarrollo"]:
                p["nodes"][folder] = node(True)
            put(
                p,
                "AGENTS.md",
                f"# {a.template}\n\nConsulta PROJECT.md y MEMORY.md. Si faltan requisitos, pregunta antes de asumirlos.",
            )
        else:
            template = get(s["templates"], a.template)
            require(template["account"] == aid, "Plantilla de otra cuenta.")
            for f, t in template["files"].items():
                put(p, f, t)
            for f in template["folders"]:
                p["nodes"][f] = node(True)
    ensure(p)
    from .work import bind

    bind(s, p)
    if a.template == "Operativo":
        for folder in [
            "01 Requerimientos",
            "02 Aprobaciones",
            "03 Comunicaciones/Borradores",
            "03 Comunicaciones/Enviados",
            "03 Comunicaciones/Recibidos",
            "04 Desarrollo/SQL",
            "04 Desarrollo/DAX",
            "04 Desarrollo/Power Query",
            "04 Desarrollo/HTML",
            "05 Validaciones",
            "06 Entregables",
            "07 Seguimiento",
        ]:
            p["nodes"][folder] = node(True)
        ensure(p)
    s["projects"].append(p)
    return p["id"]


def mode(p, f):
    while f:
        m = p["nodes"].get(f, {}).get("mode", "inherit")
        if m != "inherit":
            return m
        f = f.rpartition("/")[0]
    return "always"


def can_read(p, f, agent):
    while f:
        n = p["nodes"].get(f, {})
        if n.get("mode") == "excluded" or (
            n.get("agents") and agent not in n["agents"]
        ):
            return False
        f = f.rpartition("/")[0]
    return True


def knowledge(s, p, a, prompt, pool=None):
    if a["id"] == "general":
        return {}
    result = {}
    refs = re.findall(r"@\[([^\]]+)\]|@([\w./-]+)", prompt)
    refs = {x or y.rstrip(".,") for x, y in refs}
    words = set(re.findall(r"\w{4,}", prompt.casefold()))
    groups = []
    if p:
        groups.append((p, "", a["scope"], False))
    if p and p["kind"] == "project":
        groups.append((space(s, p["account"]), "cuenta/", "", False))
        for id in p.get("shares", []):
            other = space(s, id)
            if other.get("account") == p["account"]:
                groups.append((other, "proyectos/" + other["name"] + "/", "", True))
    if not p or p["id"] != GLOBAL:
        groups.append((space(s, GLOBAL), "personal/", "", False))
    for src, prefix, scope, shared in groups:
        candidates = []
        for f, t in src["files"].items():
            if not can_read(src, f, a["id"]):
                continue
            parent, _, base = f.rpartition("/")
            if not (
                inside(scope, f)
                or f in (MEMORY, "MEMORY.md", "PROJECT.md")
                or (base.lower() == "agents.md" and inside(parent, scope))
            ):
                continue
            key = prefix + f
            explicit = any(inside(r.rstrip("/"), key) for r in refs if r.strip("/"))
            if shared and not explicit:
                continue
            m = mode(src, f)
            if m == "manual" and not explicit:
                continue
            if m == "auto" and not explicit:
                if pool is not None:
                    pool[key] = t
                    continue
                score = len(
                    words & set(re.findall(r"\w{4,}", (f + " " + t).casefold()))
                )
                if score:
                    candidates.append((score, key, t))
            else:
                result[key] = t
        for _, k, t in sorted(candidates, reverse=True)[:6]:
            result[k] = t
    for ref in re.findall(r"@\[([^\]]+)\]", prompt):
        require(
            any(inside(ref.rstrip("/"), key) for key in result),
            "Referencia vacía o no autorizada: " + ref,
        )
    return result


def policy_stamp(s, p, a):
    # Stop replay of previous messages after a permission or sharing change.
    import hashlib
    import json

    if a["id"] == "general":
        return ""
    sources = [space(s, GLOBAL)]
    if p:
        sources.append(p)
        if p.get("account"):
            sources.append(space(s, p["account"]))
            sources.extend(space(s, i) for i in p["shares"])
    restricted = [
        (
            src["id"],
            sorted(
                (n["id"], can_read(src, f, a["id"]))
                for f, n in src["nodes"].items()
                if not can_read(src, f, a["id"])
            ),
        )
        for src in sources
    ]
    return hashlib.sha256(json.dumps(restricted).encode()).hexdigest()


class Operation(BaseModel):
    project: str
    op: Literal[
        "folder",
        "rename",
        "move",
        "copy",
        "trash",
        "restore",
        "star",
        "properties",
        "update",
        "template",
    ]
    paths: list[str] = Field(default_factory=list, max_length=500)
    to: str = ""
    source: str = ""
    name: str = Field("", max_length=80)
    description: str = Field("", max_length=5000)
    color: str = "#608dfa"
    status: Literal["Activo", "Pausado", "Finalizado", "Archivado"] = "Activo"
    mode: Literal["inherit", "always", "auto", "manual", "excluded"] = "inherit"
    agents: list[str] = []
    shares: list[str] = []
    account: str = ""


def operate(s, b):
    p = ensure(space(s, b.project))
    nodes = p["nodes"]
    op = b.op
    if b.source and b.source != b.project:
        src = space(s, b.source)
        require(
            op in ("copy", "move") and account(src) == account(p),
            "Transferencia entre cuentas no permitida.",
        )
        require(
            not b.to or (b.to in nodes and nodes[b.to]["folder"]),
            "Carpeta no disponible.",
        )
        for f in b.paths:
            if any(f != other and inside(other, f) for other in b.paths):
                continue
            require(f in src["nodes"], "El origen cambió.")
            if op == "move":
                require(
                    not any(
                        a["project"] == src["id"] and inside(f, a["scope"])
                        for a in s["agents"]
                    ),
                    "Carpeta asignada a un agente.",
                )
            for old in list(src["nodes"]):
                if not inside(f, old):
                    continue
                new = path(
                    "/".join(
                        filter(
                            None, [b.to, old[len(f.rpartition("/")[0]) :].lstrip("/")]
                        )
                    ),
                    src["nodes"][old]["folder"],
                )
                require(
                    not any(k.casefold() == new.casefold() for k in nodes),
                    "Ya existe " + new,
                )
                for attr in ("nodes", "files", "history"):
                    if old in src[attr]:
                        p[attr][new] = (
                            src[attr].pop(old)
                            if op == "move"
                            else copy.deepcopy(src[attr][old])
                        )
                if op == "copy":
                    nodes[new]["id"] = uid()
        ensure(p)
        require(
            len(p["files"]) <= 500
            and sum(len(v.encode()) for v in p["files"].values()) <= 4000000,
            "Espacio insuficiente.",
        )
        return
    if op == "update":
        name = b.name.strip()
        require(name and p["kind"] != "global", "Nombre inválido.")
        if p["kind"] == "project":
            aid = b.account or p["account"]
            require(space(s, aid)["kind"] == "account", "Cuenta inválida.")
            if aid != p["account"]:
                require(
                    not any(
                        c["project"] == p["id"]
                        and get(s["agents"], c["agent"])["project"] == p["account"]
                        for c in s["chats"]
                    ),
                    "Hay conversaciones vinculadas a agentes de la cuenta original.",
                )
                for i in s["projects"]:
                    i["shares"] = [x for x in i["shares"] if x != p["id"]]
                p["account"] = aid
            require(
                all(
                    x != p["id"] and space(s, x).get("account") == aid for x in b.shares
                ),
                "Solo se comparten proyectos de la misma cuenta.",
            )
            p.update(status=b.status, shares=b.shares)
        require(
            not any(
                i != p
                and i.get("account") == p.get("account")
                and i["name"].casefold() == name.casefold()
                for i in all_spaces(s)
            ),
            "Nombre duplicado.",
        )
        p.update(name=name, description=b.description, color=b.color)
        return
    if op == "template":
        require(
            p["kind"] == "project" and b.name.strip(),
            "Selecciona un proyecto y un nombre.",
        )
        s["templates"].append(
            {
                "id": uid(),
                "name": b.name,
                "account": p["account"],
                "files": {k: p["files"][k] for k in b.paths if k in p["files"]},
                "folders": [k for k, v in nodes.items() if v["folder"]],
            }
        )
        return
    if op == "restore":
        item = get(p["trash"], b.to)
        require(
            not (item["nodes"].keys() & nodes.keys()),
            "Ya existe una ruta en el destino.",
        )
        for key in ["nodes", "files", "history"]:
            p[key].update(item[key])
        p["trash"].remove(item)
        ensure(p)
        require(
            len(p["files"]) <= 500
            and sum(len(v.encode()) for v in p["files"].values()) <= 4000000,
            "No hay espacio suficiente para restaurar.",
        )
        return
    if op == "folder":
        dest = path(b.to, True)
        require(
            not any(k.casefold() == dest.casefold() for k in nodes),
            "Ya existe ese nombre.",
        )
        nodes[dest] = node(True)
        ensure(p)
        return
    require(
        b.paths
        and len(set(b.paths)) == len(b.paths)
        and all(f in nodes for f in b.paths),
        "Selecciona elementos existentes.",
    )
    if op in ("move", "copy"):
        require(
            not b.to or (b.to in nodes and nodes[b.to]["folder"]),
            "El destino debe ser una carpeta existente.",
        )
    if op == "rename":
        require(len(b.paths) == 1, "Renombra un elemento a la vez.")
    for root in b.paths:
        if any(root != f and inside(f, root) for f in b.paths):
            continue
        if op == "star":
            nodes[root]["star"] = not nodes[root]["star"]
            continue
        if op == "properties":
            require(
                all(allowed(get(s["agents"], i), p) for i in b.agents),
                "Agente no disponible.",
            )
            nodes[root].update(mode=b.mode, agents=b.agents)
            continue
        keys = [f for f in nodes if inside(root, f)]
        if op == "trash":
            require(
                not any(
                    a["project"] == p["id"] and a["scope"] in keys for a in s["agents"]
                ),
                "Carpeta asignada a un agente.",
            )
            item = {"id": uid(), "name": root, "date": now()}
            for attr in ["nodes", "files", "history"]:
                item[attr] = {f: p[attr].pop(f) for f in keys if f in p[attr]}
            p["trash"].append(item)
            continue
        dest = (
            b.to
            if op == "rename"
            else "/".join(filter(None, [b.to, root.split("/")[-1]]))
        )
        if op == "copy" and dest == root:
            head, sep, ext = (
                root.rpartition(".") if not nodes[root]["folder"] else (root, "", "")
            )
            dest = head + " (copia)" + sep + ext
        require(not inside(root, dest), "Destino inválido.")
        for f in keys:
            new = path(dest + f[len(root) :], nodes[f]["folder"])
            require(
                not any(k.casefold() == new.casefold() for k in nodes),
                "Ya existe " + new,
            )
            for attr in ["nodes", "files", "history"]:
                if f in p[attr]:
                    p[attr][new] = (
                        copy.deepcopy(p[attr][f]) if op == "copy" else p[attr].pop(f)
                    )
            if op == "copy":
                nodes[new]["id"] = uid()
            nodes[new]["modified"] = now()
        if op != "copy":
            for a in s["agents"]:
                if a["project"] == p["id"] and inside(root, a["scope"]):
                    a["scope"] = dest + a["scope"][len(root) :]
                    for c in s["chats"]:
                        if c["agent"] == a["id"]:
                            c["scope"] = a["scope"]
    ensure(p)
    for a in s["agents"]:
        if a["project"] == p["id"] and a["parent"] != ROOT:
            require(
                inside(get(s["agents"], a["parent"])["scope"], a["scope"]),
                "El agente hijo quedaría fuera de la carpeta de su padre.",
            )
    require(
        len(p["files"]) <= 500
        and sum(len(v.encode()) for v in p["files"].values()) <= 4000000,
        "Límite de documentos superado.",
    )


def label(s, p):
    if not p:
        return ""
    return " / ".join(
        ([space(s, p["account"])["name"]] if p.get("account") else []) + [p["name"]]
    )
