import pytest
from fastapi import HTTPException

from server import domain as d
from server import spaces as w


def new():
    s = w.migrate(d.initial())

    def create(name, aid="personal"):
        id = d.apply(s, "", d.ROOT, d.Action(kind="project", account=aid, name=name))
        return w.space(s, id)

    a = create("Uno")
    b = create("Dos")
    account = d.apply(s, "", d.ROOT, d.Action(kind="account", name="Otra"))
    c = create("Uno", account)
    return s, a, b, c


def test_isolation_and_permissions():
    s, p, q, r = new()
    root = s["agents"][0]
    d.put(q, "ventas.md", "un dato")
    d.put(r, "otra.md", "confidencial")
    d.put(p, "interno/data.md", "resumen ventas")
    for i in (q, r, p):
        w.ensure(i)
    ctx = w.knowledge(s, p, root, "ventas")
    assert {
        "cuenta/ACCOUNT.md",
        "personal/MEMORY.md",
        "PROJECT.md",
        "MEMORY.md",
    } <= set(ctx)
    assert not any("confidencial" in t or t == "un dato" for t in ctx.values())
    with pytest.raises(HTTPException):
        w.operate(
            s, w.Operation(project=p["id"], op="update", name="Uno", shares=[r["id"]])
        )
    w.operate(
        s, w.Operation(project=p["id"], op="update", name="Uno", shares=[q["id"]])
    )
    assert "un dato" not in w.knowledge(s, p, root, "ventas").values()
    assert "un dato" in w.knowledge(s, p, root, "@[proyectos/Dos/ventas.md]").values()
    folder = p["nodes"]["interno"]
    folder["mode"] = "manual"
    assert "interno/data.md" not in w.knowledge(s, p, root, "ventas")
    assert "interno/data.md" in w.knowledge(s, p, root, "@interno/")
    folder["mode"] = "auto"
    assert "interno/data.md" in w.knowledge(s, p, root, "ventas")
    assert "interno/data.md" not in w.knowledge(s, p, root, "peras")
    folder["mode"] = "excluded"
    with pytest.raises(HTTPException):
        w.knowledge(s, p, root, "@[interno/data.md]")
    assert w.knowledge(s, p, {"id": "general"}, "") == {}
    assert w.allowed({"id": "a", "project": "global"}, r)
    assert not w.allowed({"id": "a", "project": "personal"}, r)
    assert w.allowed({"id": "a", "project": "personal"}, p)
    assert not w.allowed({"id": "a", "project": p["id"]}, q)


def test_file_lifecycle():
    s, p, _, _ = new()
    d.put(p, "dir/data.sql", "SELECT 1")
    d.put(p, "dir/data.sql", "SELECT 2")
    w.ensure(p)
    id = p["nodes"]["dir/data.sql"]["id"]

    def op(action, paths, to=""):
        w.operate(s, w.Operation(op=action, project=p["id"], paths=paths, to=to))

    op("rename", ["dir"], "nuevo")
    op("copy", ["nuevo"])
    assert id != p["nodes"]["nuevo (copia)/data.sql"]["id"]
    op("trash", ["nuevo"])
    op("restore", [], p["trash"][0]["id"])
    assert p["nodes"]["nuevo/data.sql"]["id"] == id
    assert p["history"]["nuevo/data.sql"][0]["text"] == "SELECT 1"
    with pytest.raises(HTTPException):
        op("move", ["nuevo"], "nuevo")


def test_transfer():
    s, p, q, r = new()
    d.put(p, "dir/demo.sql", "SELECT 1")
    w.ensure(p)

    def transfer(dst):
        w.operate(
            s, w.Operation(project=dst["id"], source=p["id"], op="copy", paths=["dir"])
        )

    with pytest.raises(HTTPException):
        transfer(r)
    transfer(q)
    assert q["files"]["dir/demo.sql"] == "SELECT 1"
    assert q["nodes"]["dir/demo.sql"]["id"] != p["nodes"]["dir/demo.sql"]["id"]
