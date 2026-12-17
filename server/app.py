import hashlib
import io
import os
import secrets
import time
import zipfile
from collections import deque
from pathlib import Path
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from cryptography.fernet import Fernet
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import (
    JSON,
    Column,
    Integer,
    MetaData,
    String,
    Table,
    create_engine,
    select,
)

from . import gemini, pricing, spaces, storage, work
from .domain import (
    MEMORY,
    ROOT,
    Action,
    apply,
    fingerprint,
    folders,
    get,
    initial,
    now,
    put,
    require,
    uid,
)

data = Path(os.getenv("LUMEN_DATA", ".data"))
data.mkdir(mode=0o700, exist_ok=True)


def secret(name, generate):
    if os.getenv(name):
        return os.environ[name]
    if os.getenv("DATABASE_URL"):
        raise RuntimeError(f"Configura {name}")
    file = data / name
    if not file.exists():
        with file.open("x") as f:
            file.chmod(0o600)
            f.write(generate())
    return file.read_text().strip()


vault = Fernet(secret("LUMEN_KEY", lambda: Fernet.generate_key().decode()))
setup = secret("LUMEN_SETUP", lambda: secrets.token_urlsafe(24))
if len(setup) < 16:
    raise RuntimeError("LUMEN_SETUP requiere al menos 16 caracteres")
url = os.getenv("DATABASE_URL", f"sqlite:///{data}/lumen.db")
db = create_engine(
    url.replace("postgres://", "postgresql://", 1).replace(
        "postgresql://", "postgresql+psycopg://", 1
    ),
    pool_pre_ping=True,
)
meta = MetaData()
# Single personal workspace. Revision compare-and-swap also protects long model calls.
workspace = Table(
    "workspace",
    meta,
    Column("id", Integer, primary_key=True),
    Column("rev", Integer),
    Column("user", String),
    Column("password", String),
    Column("session", String),
    Column("expires", Integer),
    Column("key", String),
    Column("state", JSON),
)
legacy = storage.register(meta)
meta.create_all(db)
with db.begin() as conn:
    if conn.scalar(select(workspace.c.id)) is None:
        conn.execute(
            workspace.insert().values(
                id=1, rev=0, user="", session="", expires=0, key="", state=initial()
            )
        )
    old = conn.execute(select(workspace).with_for_update()).mappings().one()
    if old["state"].get("schema") != 2:
        conn.execute(legacy.insert().values(id=1, snapshot=old["state"]))
        if conn.scalar(select(legacy.c.snapshot)) != old["state"]:
            raise RuntimeError("Error verificando la copia previa")
        st = storage.persist(conn, old["state"], {})
        if storage.load(conn, st) != {**old["state"], "schema": 2}:
            raise RuntimeError("La migración no coincide con el original")
        conn.execute(workspace.update().values(state=st, rev=old["rev"] + 1))
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
hasher = PasswordHasher()
attempts = deque()


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse(
        {"detail": "Datos inválidos. Revisa los campos y sus longitudes."}, 422
    )


@app.middleware("http")
async def protect(req: Request, call_next):
    if req.url.path.startswith("/api/"):
        if req.method != "GET" and req.headers.get("x-lumen") != "1":
            return JSONResponse({"detail": "Solicitud no válida."}, 403)
        if req.method == "POST" and not req.headers.get("content-length", "").isdigit():
            return JSONResponse({"detail": "Falta el tamaño de la solicitud."}, 411)
        if int(req.headers.get("content-length", "0")) > 10_000_000:
            return JSONResponse({"detail": "Solicitud mayor a 10 MB."}, 413)
    response = await call_next(req)
    response.headers.update(
        {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; frame-src 'self' about:; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
        }
    )
    return response


def read(req=None):
    with db.connect() as c:
        r = dict(c.execute(select(workspace)).mappings().one())
        if req is not None and not authorized(req, r):
            return r
        r["state"] = storage.load(c, r["state"])
        require(
            c.scalar(select(workspace.c.rev)) == r["rev"],
            "Recarga e intenta nuevamente.",
            409,
        )
        return r


def save(row, **changes):
    with db.begin() as c:
        result = c.execute(
            workspace.update()
            .where(workspace.c.rev == row["rev"])
            .values(rev=row["rev"] + 1, **changes)
        )
        require(
            result.rowcount == 1, "Hubo otro cambio. Recarga antes de continuar.", 409
        )
        prev = storage.load(c, c.scalar(select(workspace.c.state)))
        state = storage.persist(c, row["state"], storage.rows(prev))
        c.execute(workspace.update().values(state=state))
    row.update(changes)
    row["rev"] += 1
    data = public(row)
    if row.get("delta"):
        for collection in ("projects", "spaces", "chats"):
            prior = {i["id"]: i for i in prev[collection]}
            data[collection] = [
                {"reuse": i["id"]} if prior.get(i["id"]) == i else i
                for i in data[collection]
            ]
    return data


def public(row):
    state = row["state"]
    for chat in state["chats"]:
        for message in chat["messages"]:
            if message["role"] == "model" and not message.get("cost"):
                message["cost"] = pricing.estimate(message, state.get("rates", {}))
    return {
        **row["state"],
        "user": row["user"],
        "rev": row["rev"],
        "configured": bool(row["key"]),
    }


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def authorized(req, row):
    return row["expires"] > time.time() and secrets.compare_digest(
        row["session"], digest(req.cookies.get("lumen", ""))
    )


@app.get("/api/state")
def state(req: Request):
    row = read(req)
    return public(row) if authorized(req, row) else {"setup": not row["user"]}


class Login(BaseModel):
    user: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)
    token: str = ""


@app.post("/api/login")
def login(body: Login, res: Response):
    while attempts and attempts[0] < time.time() - 60:
        attempts.popleft()
    require(len(attempts) < 8, "Espera un minuto antes de intentarlo de nuevo.", 429)
    attempts.append(time.time())
    row = read()
    name = body.user.strip()
    if not row["user"]:
        require(
            secrets.compare_digest(digest(body.token), digest(setup)),
            "Código de instalación incorrecto.",
            403,
        )
        require(
            name and len(body.password) >= 12,
            "Usa un nombre y contraseña de al menos 12 caracteres.",
        )
        password = hasher.hash(body.password)
    else:
        password = row["password"]
        try:
            hasher.verify(password, body.password)
        except VerificationError:
            raise HTTPException(403, "Usuario o contraseña incorrectos.")
        require(row["user"] == name, "Usuario o contraseña incorrectos.", 403)
    attempts.clear()
    token = secrets.token_urlsafe(32)
    res.set_cookie(
        "lumen",
        token,
        max_age=43200,
        secure=bool(os.getenv("DATABASE_URL")) or os.getenv("LUMEN_HTTPS") == "1",
        httponly=True,
        samesite="strict",
    )
    return save(
        row,
        user=name,
        password=password,
        session=digest(token),
        expires=int(time.time()) + 43200,
    )


def auth(request: Request):
    row = read(request)
    row["delta"] = request.headers.get("x-delta") == "1"
    require(authorized(request, row), "Sesión expirada.", 401)
    if request.method != "GET":
        require(
            str(row["rev"]) == request.headers.get("x-revision"),
            "Recarga la página para ver los últimos cambios.",
            409,
        )
    return row


Row = Annotated[dict, Depends(auth)]


@app.post("/api/logout")
def logout(row: Row, res: Response):
    save(row, session="", expires=0)
    res.delete_cookie("lumen")
    return {"setup": False}


def key(row):
    require(row["key"], "Configura tu clave de Gemini para conversar.")
    return vault.decrypt(row["key"].encode()).decode()


class Settings(BaseModel):
    key: str = Field("", max_length=512)
    remove: bool = False
    model: str = ""
    refresh: bool = False
    rates: dict[str, tuple[float, float]] | None = None


@app.post("/api/settings")
async def settings(body: Settings, row: Row):
    s = row["state"]
    if body.remove:
        s.update(models={}, model="")
        return save(row, key="")
    if body.key or body.refresh:
        token = body.key.strip() or key(row)
        require(token.isascii() and token.isprintable(), "Clave no válida.")
        catalog = await gemini.models(token)
        s["models"] = catalog
        if s["model"] not in catalog:
            s["model"] = next(
                (m for m in catalog if m.endswith("-flash")), next(iter(catalog))
            )
        return save(row, key=vault.encrypt(token.encode()).decode())
    require(body.model in s["models"], "Modelo no disponible.")
    s["model"] = body.model
    if body.rates:
        for m, rates in body.rates.items():
            require(
                m in s["models"] and all(0 <= i < 1e6 for i in rates),
                "Tarifa no válida.",
            )
            s.setdefault("rates", {})[m] = rates
    return save(row)


class Change(BaseModel):
    project: str = ""
    agent: str = ""
    action: Action


@app.post("/api/change")
def change(body: Change, row: Row):
    s = row["state"]
    parent = get(s["agents"], body.agent)["parent"] if body.agent else ROOT
    require(not body.agent or body.action.kind == "agent", "Edición inválida.")
    apply(s, body.project, parent, body.action, body.agent)
    if body.project and body.action.kind in ("file", "folder", "agent"):
        work.log(
            spaces.space(s, body.project),
            "Actualización · " + (body.action.path or body.action.name),
            "explorer",
        )
    return save(row)


@app.post("/api/explorer")
def explorer(body: spaces.Operation, row: Row):
    spaces.operate(row["state"], body)
    actions = {
        "copy": "Copia",
        "rename": "Cambio de nombre",
        "move": "Traslado",
        "folder": "Nueva carpeta",
        "trash": "Papelera",
        "restore": "Restauración",
        "update": "Propiedades",
        "properties": "Permisos",
    }
    if body.op in actions:
        detail = " · ".join(
            filter(
                None,
                [
                    ", ".join(body.paths),
                    body.name,
                    body.to if body.op != "restore" else "",
                ],
            )
        )
        work.log(
            spaces.space(row["state"], body.project),
            actions[body.op] + " · " + detail[:500],
            "explorer",
        )
        if body.op == "move" and body.source and body.source != body.project:
            work.log(
                spaces.space(row["state"], body.source),
                "Traslado · " + detail[:500],
                "explorer",
            )
    return save(row)


class Import(BaseModel):
    project: str
    files: dict[str, str]
    overwrite: bool = False


@app.post("/api/import")
def upload(body: Import, row: Row):
    p = spaces.space(row["state"], body.project)
    names = {f.casefold() for f in body.files}
    require(
        len(names) == len(body.files) and names,
        "Hay rutas duplicadas o faltan archivos Markdown.",
    )
    require(
        body.overwrite or names.isdisjoint(f.casefold() for f in p["files"]),
        "Ya existen archivos. Confirma el reemplazo.",
        409,
    )
    for f, text in body.files.items():
        put(p, f, text)
    work.log(p, f"Importación de {len(names)} archivos", "explorer")
    return save(row)


@app.get("/api/zip/{project}")
def export(project: str, row: Row):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w", zipfile.ZIP_DEFLATED) as z:
        p = spaces.space(row["state"], project)
        for f, n in p["nodes"].items():
            if n["folder"]:
                z.writestr(f + "/", "")
        for f, text in p["files"].items():
            z.writestr(f, text)
    return Response(
        stream.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=conocimiento.zip"},
    )


class Removal(BaseModel):
    collection: str
    id: str
    path: str = ""


@app.post("/api/remove")
def remove(body: Removal, row: Row):
    s = row["state"]
    if body.collection == "files":
        p = spaces.space(s, body.id)
        require(
            body.path in p["files"] and body.path != MEMORY,
            "La configuración del proyecto es obligatoria.",
        )
        p["nodes"].pop(body.path, None)
        del p["files"][body.path]
        p["history"].pop(body.path, None)
        paths = folders(p)
        require(
            all(a["scope"] in paths for a in s["agents"] if a["project"] == p["id"]),
            "Primero cambia la carpeta asignada al agente.",
        )
    else:
        require(
            body.collection in ("agents", "chats", "projects"), "Colección inválida."
        )
        items = s[body.collection]
        item = get(items, body.id)
        if body.collection == "agents":
            require(
                item["id"] != ROOT and not any(a["parent"] == body.id for a in items),
                "No se puede eliminar el Arquitecto ni un agente con hijos.",
            )
            require(
                not any(c["agent"] == body.id for c in s["chats"]),
                "Borra primero los chats de este agente.",
            )
        if body.collection == "projects":
            require(
                not any(i["project"] == body.id for i in s["agents"] + s["chats"]),
                "Borra primero los chats y agentes de este proyecto.",
            )
        if body.collection == "projects":
            for other in s["projects"]:
                other["shares"] = [x for x in other["shares"] if x != body.id]
        items.remove(item)
    return save(row)


@app.post("/api/work")
def update_work(body: work.Edit, row: Row):
    work.edit(row["state"], body)
    return save(row)


class Context(BaseModel):
    project: str = ""
    agent: str
    chat: str = ""
    model: str


class Message(Context):
    profile: str = "Automático"
    semantic: bool = False
    finish: bool = False
    reasoning: bool = False
    cards: bool = False
    prompt: str = Field(max_length=50000, min_length=1)


def resolve_context(s, body, pool=None):
    if body.agent == gemini.GENERAL:
        require(not body.project, "El chat general no admite proyectos.")
        a = {"id": gemini.GENERAL, "project": "", "scope": "", "create": False}
    else:
        a = get(s["agents"], body.agent)
    p = spaces.space(s, body.project) if body.project else None
    require(spaces.allowed(a, p), "Proyecto no autorizado.")
    require(body.model in s["models"], "Selecciona un modelo disponible.")

    c = (
        get(s["chats"], body.chat)
        if body.chat
        else {
            "id": uid(),
            "title": getattr(body, "prompt", "").strip()[:64],
            "agent": body.agent,
            "project": body.project,
            "messages": [],
            "scope": a["scope"],
        }
    )
    require(
        c["agent"] == body.agent
        and c["project"] == body.project
        and c["scope"] == a["scope"],
        "Inicia un chat nuevo para cambiar de ámbito.",
    )
    require(not c.get("origin"), "Chat trasladado de solo lectura. Inicia uno nuevo.")
    profile = c.setdefault("profile", getattr(body, "profile", "Automático"))
    require(profile in work.PROFILES, "Perfil inválido.")
    if a["id"] == ROOT:
        a = {
            **a,
            "name": "Lumen",
            "instructions": "Eres Lumen, asistente de trabajo de BI. Responde directamente según las memorias autorizadas. Adapta tu enfoque al perfil "
            + profile
            + ". Para diseñar agentes aplica estas pautas: "
            + a["instructions"].replace("Eres el Arquitecto de Lumen BI.", ""),
        }
    if p and p["kind"] == "account" and a["id"] == ROOT:
        visible = [
            x["id"]
            for x in s["projects"]
            if x["account"] == p["id"] and x["status"] != "Archivado"
        ]
        require(
            set(c.get("visibleProjects", [])).issubset(visible),
            "Cambió el acceso a proyectos. Inicia otra conversación.",
        )
        c["visibleProjects"] = visible
    stamp = spaces.policy_stamp(s, p, a)
    require(
        not c.get("policy") or c["policy"] == stamp,
        "Los permisos del contexto cambiaron. Abre un chat nuevo para no reenviar información anterior.",
    )
    c["policy"] = stamp
    prompt = getattr(body, "prompt", "") or next(
        (m["text"] for m in reversed(c["messages"]) if m["role"] == "user"), ""
    )
    files = spaces.knowledge(s, p, a, prompt, pool)
    files.update(work.sources(s, p, a))
    team = (
        [
            i["name"]
            for i in s["agents"]
            if i["project"] == body.project
            and (a["id"] == ROOT or i["parent"] == a["id"])
        ]
        if a["create"]
        else []
    )
    return a, p, c, files, team


@app.post("/api/context")
async def measure(body: Context, row: Row):
    a, p, c, files, team = resolve_context(row["state"], body)
    if c["messages"] and c["messages"][-1].get("semantic"):
        pool = {}
        prompt = next(m["text"] for m in reversed(c["messages"]) if m["role"] == "user")
        files = spaces.knowledge(row["state"], p, a, prompt, pool)
        files.update(work.sources(row["state"], p, a))
        files.update(
            {k: t for k, t in pool.items() if k in c["messages"][-1]["sources"]}
        )
    require(c["messages"], "El chat aún no tiene mensajes.")
    payload = gemini.context(
        a, spaces.label(row["state"], p), files, c["messages"], team
    )
    return {"used": await gemini.count_context(key(row), body.model, payload)}


@app.post("/api/chat")
async def chat(body: Message, row: Row):
    token = key(row)
    s = row["state"]
    require(body.prompt.strip(), "Escribe una consulta.")
    pool = {} if body.semantic else None
    a, p, c, files, team = resolve_context(s, body, pool)
    if pool:
        files.update(await work.hybrid(token, body.prompt, pool, gemini.request))
    memory_path = (a["scope"] + "/" if a["scope"] else "") + "MEMORY.md"
    if body.finish:
        require(
            p
            and a.get("write")
            and body.chat
            and spaces.can_read(p, memory_path, a["id"]),
            "Memoria no autorizada.",
        )
        body.prompt = "Resume las decisiones confirmadas, el progreso, pendientes y próximos pasos de este chat como una nota breve en Markdown. No incluyas secretos, propuestas rechazadas ni datos de otras cuentas. Devuelve solo la nota en answer, sin proposal."
    answer, proposal, inputs, total, used, billing = await gemini.generate(
        token,
        body.model,
        s["models"][body.model],
        a,
        spaces.label(s, p),
        files,
        c["messages"],
        body.prompt,
        team,
        body.reasoning,
        body.cards,
    )
    if body.finish:
        before = p["files"].get(memory_path, "# Memoria")
        proposal = Action(
            kind="file",
            path=memory_path,
            content=before + "\n\n## " + now()[:10] + "\n" + answer + "\n",
        )
        body.prompt = "Finalizar y proponer memoria"
    msg = {
        "role": "model",
        "text": answer,
        "model": body.model,
        "tokens": total,
        "inputTokens": inputs,
        "reasoning": body.reasoning,
        "cardTool": used,
        "date": now(),
        "sources": list(files),
        "semantic": bool(pool),
    }
    msg.update(billing)
    msg["cost"] = pricing.estimate(msg, s.get("rates", {}))
    if proposal:
        msg.update(
            proposal=proposal.model_dump(),
            status="pending",
            fingerprint=fingerprint(s, body.project, body.agent),
        )
    c["messages"].extend([{"role": "user", "text": body.prompt}, msg])
    c["model"] = body.model
    if body.chat:
        s["chats"].remove(c)
    s["chats"].insert(0, c)
    usage = s["usage"].setdefault(body.model, {"input": 0, "output": 0, "calls": 0})
    usage["calls"] += 1
    usage["input"] += inputs
    usage["output"] += max(0, total - inputs)
    return save(row)


class Decision(BaseModel):
    chat: str
    index: int = Field(ge=0)
    approve: bool


@app.post("/api/decision")
def decision(body: Decision, row: Row):
    s = row["state"]
    c = get(s["chats"], body.chat)
    require(body.index < len(c["messages"]), "Propuesta inexistente.")
    msg = c["messages"][body.index]
    require(msg.get("status") == "pending", "Propuesta ya procesada.")
    if body.approve:
        require(
            msg["fingerprint"] == fingerprint(s, c["project"], c["agent"]),
            "La documentación o el agente cambiaron. Solicita una propuesta actualizada.",
            409,
        )
        action = Action.model_validate(msg["proposal"])
        if action.kind == "project":
            require(
                c["project"] and spaces.account(spaces.space(s, c["project"])),
                "Elige una cuenta antes de crear el proyecto.",
            )
        if action.kind in ("file", "move", "folder"):
            p = spaces.space(s, c["project"])
            require(
                spaces.can_read(p, action.path, c["agent"])
                and (
                    action.kind != "move"
                    or spaces.can_read(p, action.content, c["agent"])
                ),
                "Ruta restringida.",
            )
        if action.kind == "move":
            require(
                all(
                    spaces.can_read(p, k, c["agent"])
                    for k in p["nodes"]
                    if k == action.path or k.startswith(action.path + "/")
                ),
                "La carpeta contiene documentos restringidos.",
            )
        apply(s, c["project"], c["agent"], action)
        if c["project"] and action.kind in ("file", "folder", "move", "agent"):
            work.log(
                spaces.space(s, c["project"]),
                "Propuesta aprobada · " + (action.path or action.name),
                c["id"],
            )
    msg["status"] = "approved" if body.approve else "rejected"
    return save(row)


app.mount("/", StaticFiles(directory="dist", html=True, check_dir=False))
