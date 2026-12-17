"""Relational workspace snapshot. All row changes share the workspace CAS transaction."""

from sqlalchemy import JSON, Column, ForeignKey, Integer, String, Table, select

from .spaces import all_spaces, migrate

tables = {}


def register(meta):
    for name, parent in [
        ("spaces", None),
        ("nodes", "spaces"),
        ("versions", "nodes"),
        ("agents", None),
        ("chats", None),
        ("messages", "chats"),
    ]:
        cols = [
            Column("id", String, primary_key=True),
            Column("position", Integer),
            Column("payload", JSON),
        ]
        if parent:
            cols.append(
                Column("owner", String, ForeignKey("bi_" + parent + ".id"), index=True)
            )
        tables[name] = Table("bi_" + name, meta, *cols)
    return Table(
        "bi_legacy",
        meta,
        Column("id", Integer, primary_key=True),
        Column("snapshot", JSON),
    )


def rows(s):
    out = {n: {} for n in tables}

    def add(table, id, data, owner=None, pos=0):
        r = {"id": id, "payload": data, "position": pos}
        if owner:
            r["owner"] = owner
        out[table][id] = r

    for i, p in enumerate(all_spaces(s)):
        add(
            "spaces",
            p["id"],
            {k: v for k, v in p.items() if k not in ("files", "history", "nodes")},
            pos=i,
        )
        for f, n in p["nodes"].items():
            add(
                "nodes",
                n["id"],
                {"path": f, "meta": n, "text": p["files"].get(f)},
                p["id"],
            )
            for j, v in enumerate(p["history"].get(f, [])):
                add("versions", n["id"] + ":" + str(j), v, n["id"], j)
    for i, a in enumerate(s["agents"]):
        add("agents", a["id"], a, pos=i)
    for i, c in enumerate(s["chats"]):
        add("chats", c["id"], {k: v for k, v in c.items() if k != "messages"}, pos=i)
        for j, m in enumerate(c["messages"]):
            add("messages", c["id"] + ":" + str(j), m, c["id"], j)
    return out


def persist(conn, s, previous):
    migrate(s)
    data = rows(s)
    for name, t in reversed(list(tables.items())):
        gone = previous.get(name, {}).keys() - data[name].keys()
        if gone:
            conn.execute(t.delete().where(t.c.id.in_(gone)))
    for name, t in tables.items():
        old = previous.get(name, {})
        new = [r for id, r in data[name].items() if id not in old]
        if new:
            conn.execute(t.insert(), new)
        for id, r in data[name].items():
            if id in old and old[id] != r:
                conn.execute(t.update().where(t.c.id == id).values(**r))
    return {
        k: v for k, v in s.items() if k not in ("spaces", "projects", "agents", "chats")
    } | {"schema": 2}


def load(conn, state):
    if state.get("schema") != 2:
        return migrate(state)
    result = {**state, "spaces": [], "projects": [], "agents": [], "chats": []}
    idx = {}
    for name, t in tables.items():
        for r in conn.execute(select(t).order_by(t.c.position)).mappings():
            x = r["payload"]
            if name == "spaces":
                x.update(nodes={}, files={}, history={})
                result["projects" if x["kind"] == "project" else "spaces"].append(x)
                idx[r["id"]] = x
            elif name == "nodes":
                p = idx[r["owner"]]
                f = x["path"]
                p["nodes"][f] = x["meta"]
                if x["text"] is not None:
                    p["files"][f] = x["text"]
                idx[r["id"]] = (p, f)
            elif name == "versions":
                p, f = idx[r["owner"]]
                p["history"].setdefault(f, []).append(x)
            elif name == "messages":
                idx[r["owner"]]["messages"].append(x)
            else:
                if name == "chats":
                    x["messages"] = []
                    idx[r["id"]] = x
                result[name].append(x)
    return result
