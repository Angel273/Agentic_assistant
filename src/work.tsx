import { useEffect, useState } from "react";
import {
  Building2,
  ChevronRight,
  MessageSquare,
  Pin,
  Folder,
  Plus,
  Ellipsis,
  Archive,
  Clock3,
  Check,
  Circle,
  ArrowUpRight,
  ListChecks,
  BookOpen,
} from "lucide-react";
import type { Chat, Project, State, Post } from "./types";
import "./work.css";

type Props = {
  s: State;
  post: Post;
  start: (pid: string, aid: string, c?: Chat) => void;
  close: () => void;
};
export function Tree({
  s,
  p,
  active,
  start,
  manage,
}: {
  s: State;
  p?: Project;
  active?: Chat;
  start: Props["start"];
  manage: (c: Chat) => void;
}) {
  const [expanded, set] = useState<Record<string, boolean>>(() =>
    JSON.parse(localStorage.lumenTree || "{}"),
  );
  useEffect(() => {
    if (!p && active) set((old) => ({ ...old, general: true }));
    if (p)
      set((old) => ({
        ...old,
        [p.id]: true,
        ...(p.account ? { [p.account]: true } : {}),
      }));
  }, [p?.id, active?.id]);
  useEffect(() => {
    localStorage.lumenTree = JSON.stringify(expanded);
  }, [expanded]);
  const chats = s.chats.filter((c) => !c.archived);
  function rows(list: Chat[]) {
    return [...list]
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
      .map((c) => (
        <div
          className={"branch thread " + (c === active ? "selected" : "")}
          key={c.id}
        >
          <button title={c.title} onClick={() => start(c.project, c.agent, c)}>
            {c.pinned ? <Pin /> : <MessageSquare />}
            <span>{c.title}</span>
          </button>
          <button
            aria-label={"Opciones de " + c.title}
            onClick={() => manage(c)}
          >
            <Ellipsis />
          </button>
        </div>
      ));
  }
  function group(
    id: string,
    title: string,
    children: React.ReactNode,
    item?: Project,
    initial = false,
  ) {
    const open = expanded[id] ?? initial;
    const Icon =
      item?.kind === "account"
        ? Building2
        : item
          ? Folder
          : id === "archive"
            ? Archive
            : id === "recent"
              ? Clock3
              : MessageSquare;
    return (
      <div key={id}>
        <div
          className={
            "branch " + (item && p === item && !active ? "selected" : "")
          }
        >
          <button
            aria-expanded={open}
            onClick={() => set({ ...expanded, [id]: !open })}
          >
            <ChevronRight className={open ? "unfold" : ""} />
            <Icon
              style={{
                color: item?.color || (item ? "var(--accent)" : undefined),
              }}
            />
            <span title={title}>{title}</span>
          </button>
          {item && (
            <button
              title={"Nuevo chat en " + item.name}
              onClick={() => start(id, "architect")}
            >
              <Plus />
            </button>
          )}
        </div>
        {open && <div className="limb">{children}</div>}
      </div>
    );
  }
  return (
    <div className="branches">
      {s.spaces
        .filter((x) => x.kind === "account")
        .map((a) =>
          group(
            a.id,
            a.name,
            <>
              {rows(chats.filter((c) => c.project === a.id))}
              {s.projects
                .filter((x) => x.account === a.id && x.status !== "Archivado")
                .map((x) =>
                  group(
                    x.id,
                    x.name,
                    rows(chats.filter((c) => c.project === x.id)),
                    x,
                  ),
                )}
            </>,
            a,
            s.spaces.length === 2,
          ),
        )}
      {group(
        "general",
        "Chats sin proyecto",
        rows(chats.filter((c) => !c.project)),
      )}
      {chats.some((c) => c.project === "global") &&
        group(
          "global",
          "Memoria personal",
          rows(chats.filter((c) => c.project === "global")),
        )}
      {chats.length > 0 &&
        group("recent", "Recientes", rows(chats.slice(0, 15)))}
      {s.chats.some(
        (c) =>
          c.archived ||
          s.projects.some(
            (x) => x.id === c.project && x.status === "Archivado",
          ),
      ) &&
        group(
          "archive",
          "Archivados",
          rows(
            s.chats.filter(
              (c) =>
                c.archived ||
                s.projects.some(
                  (x) => x.id === c.project && x.status === "Archivado",
                ),
            ),
          ),
        )}
    </div>
  );
}

export function ChatEdit({
  s,
  c,
  post,
  close,
  start,
  active,
}: Props & { c: Chat; active?: Chat }) {
  const all = [...s.spaces, ...s.projects],
    p = all.find((x) => x.id === c.project),
    account = p?.account || p?.id;
  function run(op: string, text = "", target = "") {
    post("work", { op, id: c.id, text, target }, () => {
      if (active === c && (op === "move" || op === "archive"))
        start(c.project, "architect");
      else close();
    });
  }
  return (
    <div className="controls">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run("rename", String(new FormData(e.currentTarget).get("title")));
        }}
      >
        <label>
          Título
          <input name="title" required maxLength={120} defaultValue={c.title} />
        </label>
        <button className="primary">Guardar título</button>
      </form>
      <button onClick={() => run("pin")}>
        <Pin />
        {c.pinned ? "Desfijar" : "Fijar"}
      </button>
      <button onClick={() => run("archive")}>
        <Archive />
        {c.archived ? "Desarchivar" : "Archivar"}
      </button>
      {p && p.kind !== "global" && c.agent === "architect" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (
              confirm(
                "El historial trasladado quedará en modo de solo lectura para proteger el contexto original. ¿Continuar?",
              )
            )
              run(
                "move",
                "",
                String(new FormData(e.currentTarget).get("target")),
              );
          }}
        >
          <label>
            Mover dentro de la cuenta
            <select name="target" required defaultValue="">
              <option disabled value="">
                Elegir destino
              </option>
              {all
                .filter((x) => x !== p && (x.account || x.id) === account)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <button>Mover como historial de solo lectura</button>
        </form>
      )}
    </div>
  );
}

export function Methods({
  s,
  post,
  close,
}: {
  s: State;
  post: Post;
  close: () => void;
}) {
  const versions = s.methods || [],
    n = versions.length;
  return (
    <div className="board">
      <small>
        {n ? "Versión vigente · v" + n : "Sin versión publicada"} · Las cuentas
        y los proyectos nuevos usan la última versión. Cada proyecto existente
        conserva sus reglas hasta que lo actualices.
      </small>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (
            confirm(
              "¿Publicar la versión " + (n + 1) + " para todas las cuentas?",
            )
          )
            post(
              "work",
              {
                op: "publish",
                text: data.get("text"),
                steps: String(data.get("steps")).split("\n"),
              },
              close,
            );
        }}
      >
        <label>
          Reglas globales
          <textarea
            required
            name="text"
            maxLength={16000}
            defaultValue={versions.at(-1)?.text}
            rows={6}
          />
        </label>
        <label>
          Pasos de cada proyecto · uno por línea
          <textarea
            name="steps"
            rows={4}
            defaultValue={versions.at(-1)?.steps.join("\n")}
          />
        </label>
        <button className="primary">Publicar v{n + 1}</button>
      </form>
      {[...versions].reverse().map((v, i) => (
        <details key={i}>
          <summary>
            v{n - i} · {new Date(v.date).toLocaleDateString()} ·{" "}
            {s.projects.filter((p) => p.method === n - i).length} proyectos
          </summary>
          <p>{v.text}</p>
          <ol>
            {v.steps.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  );
}
const kinds = [
  "Pendiente",
  "Decisión",
  "Aprobación",
  "Comunicación",
  "Cambio",
  "Hecho",
  "Regla",
  "Riesgo",
  "Excepción",
];
export function Board({
  p,
  s,
  post,
  start,
  method,
  files,
}: Props & { p: Project; method: () => void; files: () => void }) {
  const [view, set] = useState("Resumen"),
    [filter, choose] = useState("");
  const [editing, revise] = useState<{ id: string; space: string }>();
  const projects = s.projects.filter(
    (x) => x.account === p.id && x.status !== "Archivado",
  );
  const spaces = [p, ...projects],
    items = spaces.flatMap((space) =>
      (space.records || []).map((item) => ({ space, item })),
    );
  const original = items.find((x) => x.item.id === editing?.id)?.item;
  const tasks = items.filter((x) => x.item.kind === "Pendiente"),
    done = tasks.filter((x) => x.item.done).length;
  const next = tasks
    .filter((x) => !x.item.done)
    .sort((a, b) => (a.item.due || "z").localeCompare(b.item.due || "z"))[0];
  const n = s.methods?.length || 0,
    v = p.method || 0;
  const entries = items
    .filter(({ item: i }) =>
      view === "Resumen"
        ? !i.done && ["Pendiente", "Aprobación", "Riesgo"].includes(i.kind)
        : !filter || i.kind === filter,
    )
    .sort((a, b) =>
      view === "Resumen"
        ? (a.item.due || "z").localeCompare(b.item.due || "z")
        : b.item.date.localeCompare(a.item.date),
    );
  return (
    <div className="board">
      <div className="boardTop">
        <h3>{p.name}</h3>
        <button title="Abrir explorador" onClick={files}>
          <BookOpen />
        </button>
        <button onClick={() => start(p.id, "architect")}>
          <Plus />
          Chat
        </button>
      </div>
      <div className="switcher">
        {["Resumen", "Registros", "Bitácora", "Añadir"].map((t) => (
          <button
            className={t === view ? "selected" : ""}
            key={t}
            onClick={() => {
              revise(undefined);
              set(t);
            }}
          >
            {editing && t === "Añadir" ? "Editar" : t}
          </button>
        ))}
      </div>
      {view === "Resumen" && (
        <>
          <div className="progressBox">
            <div className="boardTop">
              <b>
                {tasks.length
                  ? done + " de " + tasks.length + " tareas completadas"
                  : "Sin tareas registradas"}
              </b>
              {!!tasks.length && (
                <b>{Math.round((done / tasks.length) * 100)} %</b>
              )}
            </div>
            <progress value={done} max={tasks.length || 1} />
            {next && <p>Próxima acción · {next.item.text}</p>}
            {projects.map((x) => (
              <button key={x.id} onClick={() => start(x.id, "architect")}>
                <Folder />
                {x.name} ·{" "}
                {tasks.filter((y) => y.space === x && !y.item.done).length}{" "}
                pendientes <ArrowUpRight />
              </button>
            ))}
          </div>
          <div className="boardTop">
            <button onClick={method}>
              <ListChecks />
              Metodología{" "}
              {p.kind === "project"
                ? v
                  ? "v" + v
                  : "sin asignar"
                : n
                  ? "v" + n
                  : ""}
            </button>
            {p.kind === "project" && n > v && (
              <button
                onClick={() => {
                  if (
                    confirm(
                      "¿Adoptar v" +
                        n +
                        " y añadir sus pasos? Se conservarán las tareas anteriores.",
                    )
                  )
                    post("work", { op: "upgrade", id: p.id });
                }}
              >
                Adoptar v{n}
              </button>
            )}
          </div>
          {v > 0 && (
            <details>
              <summary>Ver reglas de v{v}</summary>
              <p>{s.methods?.[v - 1].text}</p>
            </details>
          )}
        </>
      )}
      {view === "Registros" && (
        <select
          aria-label="Filtrar registros"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Todos los registros</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      )}
      {view === "Añadir" ? (
        <form
          key={editing?.id || "add"}
          onSubmit={(e) => {
            e.preventDefault();
            post(
              "work",
              {
                op: editing ? "revise" : "record",
                id: editing?.space || p.id,
                target: editing?.id,
                ...Object.fromEntries(new FormData(e.currentTarget)),
              },
              () => {
                revise(undefined);
                choose("");
                set("Registros");
              },
            );
          }}
        >
          <label>
            Tipo
            <select
              name="kind"
              disabled={!!original}
              defaultValue={original?.kind}
            >
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Detalle
            <textarea
              name="text"
              defaultValue={original?.text}
              required
              maxLength={4000}
              rows={3}
            />
          </label>
          <label>
            Responsable
            <input
              defaultValue={original?.owner}
              name="owner"
              maxLength={100}
            />
          </label>
          <label>
            Vencimiento
            <input defaultValue={original?.due} name="due" type="date" />
          </label>
          <label>
            Evidencia o referencia
            <input
              defaultValue={original?.proof}
              name="proof"
              maxLength={500}
            />
          </label>
          <button className="primary">Guardar registro</button>
        </form>
      ) : view === "Bitácora" ? (
        <>
          {spaces
            .flatMap((x) =>
              (x.journal || []).map((j) => ({ ...j, name: x.name })),
            )
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((j, i) => (
              <div className="event" key={i}>
                <small>
                  {j.name} · {new Date(j.date).toLocaleString("es")}
                </small>
                <p>{j.text}</p>
              </div>
            ))}
          {!spaces.some((x) => x.journal?.length) && (
            <small>Sin cambios registrados</small>
          )}
        </>
      ) : (
        <>
          {entries.map(({ space, item: i }) => (
            <div className="event" key={i.id}>
              <small>
                {space.name} · {i.kind} ·{" "}
                {new Date(i.date).toLocaleDateString("es")}{" "}
                {i.owner && " · " + i.owner} {i.due && " · Vence " + i.due}
              </small>
              <p>{i.text}</p>
              {i.proof ? (
                <small>Evidencia · {i.proof}</small>
              ) : (
                i.kind === "Aprobación" && (
                  <small className="danger">Reportada · Sin evidencia</small>
                )
              )}
              <div className="boardTop">
                {["Pendiente", "Riesgo"].includes(i.kind) && (
                  <button
                    onClick={() =>
                      post("work", { op: "toggle", id: space.id, target: i.id })
                    }
                  >
                    {i.done ? <Check /> : <Circle />}
                    {i.done ? "Reabrir" : "Completar"}
                  </button>
                )}
                <button
                  onClick={() => {
                    revise({ id: i.id, space: space.id });
                    set("Añadir");
                  }}
                >
                  Editar
                </button>
                {!i.proof && (
                  <button
                    onClick={() => {
                      const proof = prompt("Referencia de la evidencia");
                      if (proof)
                        post("work", {
                          op: "evidence",
                          id: space.id,
                          target: i.id,
                          proof,
                        });
                    }}
                  >
                    + Evidencia
                  </button>
                )}
              </div>
            </div>
          ))}
          {!entries.length && view === "Registros" && (
            <small>Sin registros</small>
          )}
        </>
      )}
    </div>
  );
}
