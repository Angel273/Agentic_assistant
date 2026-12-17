import asyncio

import pytest
from fastapi import HTTPException

from server import domain as d
from server import spaces, work


def setup():
    s = spaces.migrate(d.initial())

    def add(name, account="personal"):
        return spaces.space(
            s,
            d.apply(
                s,
                "",
                d.ROOT,
                d.Action(
                    kind="project", name=name, account=account, template="Operativo"
                ),
            ),
        )

    old = add("Viejo")
    work.edit(
        s, work.Edit(op="publish", text="Regla inicial", steps=["Validar", "Revisar"])
    )
    projects = [add(x) for x in ("A", "B", "C")]
    other = d.apply(s, "", d.ROOT, d.Action(kind="account", name="Otra"))
    return s, old, projects, add("A", other)


def test_versions_and_records():
    s, old, projects, other = setup()
    root = s["agents"][0]
    p = projects[0]
    assert "04 Desarrollo/DAX" in p["nodes"] and p["method"] == 1
    assert "Metodología v1" not in work.sources(s, old, root)
    work.edit(s, work.Edit(op="publish", text="Nueva", steps=["Revisar", "Enviar"]))
    assert "Regla inicial" in work.sources(s, p, root)["Metodología v1"]
    work.edit(s, work.Edit(op="toggle", id=p["id"], target=p["records"][0]["id"]))
    work.edit(s, work.Edit(op="upgrade", id=p["id"]))
    assert p["records"][0]["done"] and len(p["records"]) == 3
    assert "Nueva" in work.sources(s, p, root)["Metodología v2"]
    assert work.sources(s, p, {"id": "general"}) == {}
    for pr in projects + [other]:
        work.edit(
            s, work.Edit(op="record", kind="Aprobación", text=pr["id"], id=pr["id"])
        )
    work.edit(
        s, work.Edit(op="record", kind="Decisión", text="dato privado", id=p["id"])
    )
    summary = str(work.sources(s, s["spaces"][1], root))
    assert all(x["id"] in summary for x in projects)
    assert "dato privado" not in summary and other["id"] not in summary
    assert projects[1]["id"] not in str(work.sources(s, p, root))
    assert "Seguimiento" not in work.sources(s, p, {**root, "scope": "sql"})
    assert "Estado" not in str(
        work.sources(s, s["spaces"][1], {**root, "id": "custom"})
    )


def test_history_boundary():
    s, p, projects, other = setup()
    c = {"id": "test", "agent": d.ROOT, "project": p["id"], "messages": []}
    s["chats"].append(c)

    def op(action, target=""):
        work.edit(s, work.Edit(op=action, id="test", target=target, text="Resumen"))

    op("rename")
    op("archive")
    op("pin")
    assert c["title"] == "Resumen" and c["archived"] and c["pinned"]
    with pytest.raises(HTTPException):
        op("move", other["id"])
    op("move", projects[0]["id"])
    assert c["origin"].endswith("Viejo")


def test_hybrid_filters_before_sending():
    s, _, projects, _ = setup()
    p = projects[0]
    for n in range(9):
        d.put(p, f"{n}.md", "dato" + str(n))
        spaces.ensure(p)
        p["nodes"][f"{n}.md"]["mode"] = "auto" if n < 8 else "excluded"
    pool = {}
    files = spaces.knowledge(s, p, s["agents"][0], "dato1", pool)
    assert "PROJECT.md" in files and len(pool) == 8

    async def fake(token, path, body):
        assert "dato8" not in str(body)
        return {
            "embeddings": [{"values": [1, 0]}]
            + [{"values": [int(i == 7), 1]} for i in range(8)]
        }

    result = asyncio.run(work.hybrid("fake", "dato1", pool, fake))
    assert len(result) == 6 and "7.md" in result and "1.md" in result
