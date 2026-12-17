from io import BytesIO
from zipfile import ZipFile

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from server import domain as d

from .demo import api, app


def test_auth_and_approval(monkeypatch):
    client = TestClient(app)
    assert client.get("/api/state").json() == {"setup": True}
    assert client.get("/api/zip/a").status_code == 401
    assert client.post("/api/change", json={}).status_code == 403
    rev = 0

    def post(endpoint, status=200, **body):
        nonlocal rev
        r = client.post(
            "/api/" + endpoint,
            json=body,
            headers={"x-lumen": "1", "x-revision": str(rev)},
        )
        assert r.status_code == status, r.text
        assert "fake-token" not in r.text
        value = r.json()
        rev = value.get("rev", rev)
        return value

    auth = {"user": "test", "password": "passphrase-1234567"}
    post("login", 403, **auth)
    post("login", token="local-test-installation", **auth)
    post("settings", key="fake-token")
    assert api.read()["key"] != "fake-token"
    s = post(
        "change", action={"kind": "project", "name": "BI", "content": "HTML Content"}
    )
    pid = s["projects"][0]["id"]
    post("import", 400, project=pid, files={"sql/doc.md": "ok", "x.xlsx": "reject"})
    files = {
        "sql/ventas.md": "original",
        "AGENTS.md": "Principal",
        "sql/agents.md": "sub",
        "privado.md": "secret",
    }
    s = post("import", project=pid, files=files)
    assert "sql/doc.md" not in s["projects"][0]["files"]
    post("import", 409, project=pid, files=files)
    chat = {
        "agent": "architect",
        "model": "gemini-flash",
        "project": pid,
        "prompt": "crear SQL",
    }
    s = post("chat", **chat)
    assert len(s["agents"]) == 1
    args = {"chat": s["chats"][0]["id"], "index": 1}
    s = post("decision", approve=True, **args)
    post("decision", 400, approve=True, **args)
    chat.update(agent=s["agents"][-1]["id"], prompt="guardar privado.md")
    post("chat", 400, chat=args["chat"], **chat)
    s = post("chat", **chat)
    args.update(chat=s["chats"][0]["id"])
    post("decision", 400, approve=True, **args)
    post("decision", approve=False, **args)
    chat.update(prompt="guardar sql/ventas.md")
    s = post("chat", **chat)
    args.update(chat=s["chats"][0]["id"])
    post(
        "change",
        project=pid,
        action={"kind": "file", "path": "sql/ventas.md", "content": "new"},
    )
    post("decision", 409, approve=True, **args)
    s = post("chat", **chat)
    args.update(chat=s["chats"][0]["id"])
    s = post("decision", approve=True, **args)
    assert s["projects"][0]["history"]["sql/ventas.md"][0]["text"] == "new"
    with ZipFile(BytesIO(client.get("/api/zip/" + pid).content)) as z:
        assert z.read("sql/ventas.md").decode() == "Actualización"
        assert z.read("privado.md") == b"secret"

    root = dict(chat, agent="architect", prompt="análisis")
    start = post("chat", **root)
    cid = start["chats"][0]["id"]
    before = start["projects"][0]["files"]["MEMORY.md"]
    pending = post("chat", chat=cid, finish=True, **root)
    assert pending["projects"][0]["files"]["MEMORY.md"] == before
    note = pending["chats"][0]["messages"][-1]
    assert note["proposal"]["path"] == "MEMORY.md"
    saved = post("decision", chat=cid, index=3, approve=True)
    assert saved["projects"][0]["files"]["MEMORY.md"].startswith(before + "\n")
    assert saved["spaces"] == start["spaces"]
    post("remove", collection="chats", id=cid)

    general = {"agent": "general", "model": "gemini-flash"}
    post("chat", 400, **general, project=pid, prompt="crear oculto")
    post("chat", 400, **general, chat=args["chat"], prompt="crear oculto")
    free = post("chat", **general, prompt="crear oculto")["chats"][0]
    assert "proposal" not in free["messages"][-1]
    assert post("context", **general, chat=free["id"])["used"] == 234
    post("remove", collection="chats", id=free["id"])

    async def too_large(key, route, body):
        assert route.endswith(":countTokens")
        return {"totalTokens": 10001}

    monkeypatch.setattr(api.gemini, "request", too_large)
    post("chat", 400, **chat)
    post("logout")
    assert client.get("/api/state").json() == {"setup": False}
    assert len(post("login", **auth)["chats"]) == 4


@pytest.mark.parametrize(
    "bad",
    [
        "../x.md",
        "../sub/../a.md",
        "/a.md",
        "x/./b.md",
        "x\\y.md",
        "a.csv",
        "a//b.md",
        "d:x.md",
    ],
)
def test_paths(bad):
    with pytest.raises(HTTPException):
        d.path(bad)


def test_permissions():
    s = d.initial()
    p = d.apply(s, "", d.ROOT, d.Action(kind="project", name="P"))
    d.put(s["projects"][0], "SQL/test.md", "")
    a = d.Action(kind="agent", name="A", scope="SQL", content="Guía", create=True)
    parent = d.apply(s, p, d.ROOT, a)
    for spec in [{"name": "Fuera", "scope": ""}, {"name": "Extra", "write": True}]:
        with pytest.raises(HTTPException):
            d.apply(s, p, parent, a.model_copy(update=spec))
    for n in ("B", "C"):
        parent = d.apply(s, p, parent, a.model_copy(update={"name": n}))
    assert not s["agents"][-1]["create"]
    with pytest.raises(HTTPException):
        d.apply(s, p, parent, a.model_copy(update={"name": "D"}))


def test_costs():
    from server.pricing import estimate

    msg = {
        "model": "gemini-flash-lite-latest",
        "version": "gemini-2.5-flash-lite",
        "tokens": 1500,
        "inputTokens": 1000,
        "cached": 200,
        "thinking": 120,
    }
    cost = estimate(msg, {})
    assert cost["input"] == pytest.approx(0.000082)
    assert cost["output"] == pytest.approx(0.0002)
    assert estimate(
        {
            **msg,
            "version": "gemini-3.1-pro-preview",
            "inputTokens": 200001,
            "tokens": 200011,
        },
        {},
    )["rates"] == (4, 18, 0.4)
    assert estimate({"model": "gemini-flash-lite-latest", "tokens": 12}, {}) is None
    assert estimate({**msg, "version": "unknown"}, {}) is None
    assert (
        estimate({**msg, "version": "unknown"}, {msg["model"]: [1, 2]})["source"]
        == "Tarifa manual"
    )
