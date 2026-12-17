"""Personal workspace operations, versioned rules and structured project records."""

import json
from typing import Literal

from pydantic import BaseModel, Field

from . import spaces
from .domain import ROOT, get, now, require, uid

KINDS = [
    "Pendiente",
    "Decisión",
    "Aprobación",
    "Comunicación",
    "Cambio",
    "Hecho",
    "Regla",
    "Riesgo",
    "Excepción",
]
PROFILES = [
    "Automático",
    "SQL",
    "Power BI",
    "Documentación",
    "QA",
    "Gestión de proyectos",
    "Arquitecto",
]


class Edit(BaseModel):
    op: Literal[
        "rename",
        "archive",
        "pin",
        "move",
        "publish",
        "upgrade",
        "record",
        "revise",
        "toggle",
        "evidence",
    ]
    id: str = ""
    target: str = ""
    text: str = Field("", max_length=16000)
    steps: list[str] = Field(default_factory=list, max_length=50)
    kind: str = ""
    proof: str = Field("", max_length=500)
    owner: str = Field("", max_length=100)
    due: str = Field("", max_length=10)


def latest(s):
    return len(s.get("methods", []))


def bind(s, p):
    p["method"] = latest(s)
    if p["method"]:
        for title in s["methods"][-1]["steps"]:
            if not any(
                x.get("stepName", x["text"]) == title and x.get("step")
                for x in p.get("records", [])
            ):
                record(p, "Pendiente", title, step=True)


def log(p, text, source=""):
    p.setdefault("journal", []).insert(
        0, {"date": now(), "text": text, "source": source}
    )


def record(p, kind, text, proof="", owner="", due="", source="", step=False):
    require(
        kind in KINDS and 0 < len(text.strip()) <= 4000,
        "Revisa el tipo y el texto del registro.",
    )
    item = {
        "id": uid(),
        "date": now(),
        "kind": kind,
        "text": text.strip(),
        "proof": proof.strip(),
        "owner": owner.strip(),
        "due": due,
        "source": source,
        "step": step,
        "stepName": text if step else "",
        "done": False,
    }
    p.setdefault("records", []).append(item)
    log(p, kind + " · " + item["text"], source)


def edit(s, b):
    text = b.text.strip()
    if b.op in ("rename", "archive", "pin", "move"):
        c = get(s["chats"], b.id)
        if b.op == "rename":
            require(0 < len(text) <= 120, "Escribe un título de hasta 120 caracteres.")
            c["title"] = text
        elif b.op == "move":
            origin = spaces.space(s, c["project"])
            dest = spaces.space(s, b.target)
            require(
                origin != dest
                and spaces.account(origin)
                and spaces.account(origin) == spaces.account(dest),
                "Elige otro espacio de la misma cuenta.",
            )
            require(
                c["agent"] == ROOT
                and not any(m.get("status") == "pending" for m in c["messages"]),
                "Solo puedes trasladar chats de Lumen sin propuestas pendientes.",
            )
            # Past replies may contain privileged data. Never replay them in the destination.
            c.setdefault("origin", spaces.label(s, origin))
            c["project"] = dest["id"]
        else:
            flag = "pinned" if b.op == "pin" else "archived"
            c[flag] = not c.get(flag)
        return
    if b.op == "publish":
        steps = [x.strip() for x in b.steps if x.strip()]
        require(
            text
            and all(len(x) <= 150 for x in steps)
            and len(set(steps)) == len(steps),
            "Incluye reglas y usa pasos únicos de hasta 150 caracteres.",
        )
        s.setdefault("methods", []).append(
            {"date": now(), "text": text, "steps": steps}
        )
        return
    p = spaces.space(s, b.id)
    require(p["kind"] != "global", "Elige una cuenta o proyecto.")
    if b.op == "upgrade":
        require(
            p["kind"] == "project" and latest(s) > p.get("method", 0),
            "Versión no disponible.",
        )
        bind(s, p)
        log(p, f"Metodología actualizada a v{latest(s)}")
    elif b.op in ("record", "revise"):
        if b.due:
            from datetime import date

            try:
                date.fromisoformat(b.due)
            except ValueError:
                require(False, "Fecha inválida.")
        if b.op == "revise":
            item = get(p.get("records", []), b.target)
            require(0 < len(text) <= 4000, "Revisa el detalle del registro.")
            log(p, "Corrección · " + item["kind"] + " · " + item["text"] + " → " + text)
            item.update(
                text=text, proof=b.proof.strip(), owner=b.owner.strip(), due=b.due
            )
        else:
            record(p, b.kind, text, b.proof, b.owner, b.due)
    else:
        item = get(p.get("records", []), b.target)
        if b.op == "toggle":
            require(item["kind"] in ("Pendiente", "Riesgo"), "Registro no editable.")
            item["done"] = not item["done"]
            action = "Completado" if item["done"] else "Reabierto"
        else:
            require(b.proof.strip(), "Indica la referencia de la evidencia.")
            item["proof"] = b.proof.strip()
            action = "Evidencia registrada · " + item["proof"]
        log(p, action + " · " + item["text"])


def sources(s, p, a):
    if a["id"] == "general":
        return {}
    data = {}
    v = p.get("method", 0) if p and p["kind"] == "project" else latest(s)
    if v:
        rule = s["methods"][v - 1]
        data[f"Metodología v{v}"] = (
            rule["text"] + "\nPasos:\n" + "\n".join(rule["steps"])
        )
    if not p or a["scope"]:
        return data

    def include(space, label, summary=False):
        items = space.get("records", [])
        if summary:
            items = [
                x
                for x in items
                if x["kind"] in ("Pendiente", "Riesgo", "Aprobación") and not x["done"]
            ]
        if items:
            data[label] = json.dumps(items, ensure_ascii=False)
        journal = [
            x
            for x in space.get("journal", [])
            if x["source"] in ("", "Propuesta de chat")
        ]
        if not summary and journal:
            data[label + " · Bitácora"] = json.dumps(journal[:30], ensure_ascii=False)

    include(p, "Seguimiento")
    if p.get("account"):
        include(spaces.space(s, p["account"]), "Cuenta · Seguimiento")
    if p["kind"] == "account" and a["id"] == ROOT:
        for project in s["projects"]:
            if project["account"] == p["id"] and project["status"] != "Archivado":
                include(project, "Estado · " + project["name"], True)
    return data


async def hybrid(token, prompt, pool, request):
    """Rank eligible auto files per request, without persisting vectors."""
    import math
    import re

    require(
        len(pool) <= 60,
        "La búsqueda semántica admite hasta 60 archivos automáticos. Reduce la selección o desactívala.",
    )
    model = "models/gemini-embedding-001"

    def entry(t, kind):
        return {
            "model": model,
            "taskType": kind,
            "content": {"parts": [{"text": t[:1500]}]},
            "outputDimensionality": 256,
        }

    body = {
        "requests": [entry(prompt, "RETRIEVAL_QUERY")]
        + [entry(k + " " + t, "RETRIEVAL_DOCUMENT") for k, t in pool.items()]
    }
    response = await request(token, model + ":batchEmbedContents", body)
    vectors = response.get("embeddings", [])
    require(
        len(vectors) == len(pool) + 1, "No se pudo calcular la búsqueda semántica.", 502
    )

    def unit(v):
        values = v["values"]
        norm = math.sqrt(sum(i * i for i in values)) or 1
        return [i / norm for i in values]

    q = unit(vectors[0])

    def words(t):
        return set(re.findall(r"\w{4,}", t.casefold()))

    terms = words(prompt)
    scores = {}
    for (k, t), v in zip(pool.items(), vectors[1:]):
        semantic = sum(i * j for i, j in zip(q, unit(v)))
        scores[k] = semantic + 0.4 * len(terms & words(k + " " + t)) / max(
            1, len(terms)
        )
    return {k: pool[k] for k in sorted(scores, key=scores.get, reverse=True)[:6]}
