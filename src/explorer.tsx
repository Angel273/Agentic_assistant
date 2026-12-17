import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Folder,
  FolderOpen,
  FileText,
  FileCode2,
  Plus,
  FolderUp,
  Download,
  Star,
  Clock,
  Trash2,
  LayoutGrid,
  List,
  Search,
  MessageSquare,
  X,
  Building2,
  PanelLeft,
  Ellipsis,
  BookOpen,
  Upload,
  ChevronDown,
  Check,
} from "lucide-react";
import { Editor } from "./editor";
import { Dialog } from "./content";
import type { State, Project, Post } from "./types";
import "./explorer.css";
const leaf = (f: string) => f.split("/").at(-1)!,
  parent = (f: string) => f.split("/").slice(0, -1).join("/");
const join = (folder: string, f: string) => (folder ? folder + "/" + f : f);
const modes: Record<string, string> = {
  inherit: "Heredar",
  always: "Permanente",
  auto: "Automático",
  manual: "Solo con @",
  excluded: "Excluido",
};
type Place = { id: string; dir: string };
type Props = {
  s: State;
  p: Project;
  post: Post;
  go: (id: string) => void;
  ask: (f: string, t: string) => void;
  menu: (n: string) => void;
  side: boolean;
  flip: () => void;
  exit: () => void;
  initial: string;
  error: string;
};
function icon(f: string, folder: boolean) {
  return folder ? (
    <Folder className="gold" fill="currentColor" />
  ) : f.endsWith(".md") ? (
    <FileText className="sky" />
  ) : (
    <FileCode2 className="mint" />
  );
}
export function Explorer({
  s,
  p,
  post,
  go,
  ask,
  menu,
  side,
  flip,
  exit,
  initial,
  error,
}: Props) {
  const all = [...s.spaces, ...s.projects];
  const [dir, locate] = useState(parent(initial)),
    [view, mode] = useState(""),
    [q, search] = useState(""),
    [grid, layout] = useState(false);
  const [selected, pick] = useState<string[]>([]),
    [sort, order] = useState("Nombre"),
    [reverse, desc] = useState(false);
  const [tabs, tab] = useState<string[]>([]),
    [active, focus] = useState(""),
    [drafts, write] = useState<Record<string, string>>({});
  const [popup, pop] = useState(""),
    [context, show] = useState<[number, number]>(),
    [errorLocal, warn] = useState("");
  const [tree, toggle] = useState(innerWidth > 980),
    [recent, remember] = useState<string[]>(
      JSON.parse(localStorage.recent || "[]"),
    );
  const [folded, fold] = useState<string[]>([]);
  const back = useRef<Place[]>([]),
    forward = useRef<Place[]>([]),
    clipboard = useRef<{ id: string; paths: string[]; cut: boolean } | null>(
      null,
    );
  const upload = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null),
    root = useRef<HTMLDivElement>(null);
  const nodes = p.nodes;
  const byId = Object.fromEntries(
    all.flatMap((pr) =>
      Object.entries(pr.nodes).map(([f, n]) => [n.id, { pr, f }]),
    ),
  );
  const file = byId[active]?.pr === p ? byId[active]?.f : "";
  const dirty = (id: string) =>
    !!byId[id] &&
    drafts[id] !== undefined &&
    drafts[id] !== byId[id]?.pr.files[byId[id]?.f];
  const selectedFile = selected[0];
  const match = (f: string) =>
    !q ||
    (f + " " + (p.files[f] || "")).toLowerCase().includes(q.toLowerCase());
  const type = (f: string) =>
    nodes[f].folder ? "Carpeta" : f.split(".").at(-1)!.toUpperCase();
  const size = (f: string) => new Blob([p.files[f] || ""]).size;
  const compare = (a: string, b: string) =>
    sort === "Modificado"
      ? nodes[b].modified.localeCompare(nodes[a].modified)
      : sort === "Tamaño"
        ? size(b) - size(a)
        : (sort === "Tipo" ? type(a) : a).localeCompare(
            sort === "Tipo" ? type(b) : b,
            "es",
            { numeric: true },
          );
  const list = Object.keys(nodes)
    .filter(
      (f) =>
        match(f) &&
        (view === "Favoritos"
          ? nodes[f].star
          : view === "Recientes"
            ? recent.includes(nodes[f].id)
            : q
              ? !dir || f.startsWith(dir + "/")
              : parent(f) === dir),
    )
    .sort((a, b) =>
      view === "Recientes"
        ? recent.indexOf(nodes[a].id) - recent.indexOf(nodes[b].id)
        : +nodes[b].folder - +nodes[a].folder ||
          (reverse ? -1 : 1) * compare(a, b),
    );
  function reset() {
    pick([]);
    search("");
    mode("");
    focus("");
    show(undefined);
    pop("");
    warn("");
  }
  function visit(id: string, d = "", track = true) {
    if (!all.some((i) => i.id === id)) return;
    if (track) {
      back.current.push({ id: p.id, dir });
      forward.current = [];
    }
    reset();
    locate(d);
    if (id !== p.id) go(id);
    if (innerWidth <= 980) toggle(false);
  }
  function travel(prev: boolean) {
    const from = prev ? back : forward,
      to = prev ? forward : back;
    const x = from.current.pop();
    if (!x) return;
    to.current.push({ id: p.id, dir });
    visit(x.id, x.dir, false);
  }
  function open(f: string, pr = p) {
    const n = pr.nodes[f];
    if (!n) return;
    if (n.folder) {
      visit(pr.id, f);
      return;
    }
    if (pr.id !== p.id) visit(pr.id, parent(f));
    else locate(parent(f));
    focus(n.id);
    tab((old) => [...new Set([...old, n.id])]);
    pick([]);
    show(undefined);
    const ids = [n.id, ...recent.filter((i) => i !== n.id)].slice(0, 40);
    remember(ids);
    localStorage.recent = JSON.stringify(ids);
  }
  useEffect(() => {
    if (initial && nodes[initial]) open(initial);
  }, [initial, p.id]);
  useEffect(() => {
    pick([]);
    mode("");
    warn("");
    show(undefined);
    search("");
    pop("");
  }, [p.id]);
  useEffect(() => {
    if (dir && !nodes[dir]) locate("");
    if (!nodes[selectedFile]) pick([]);
  }, [nodes]);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (Object.keys(drafts).some(dirty)) e.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  });
  function update(id: string, v: string) {
    write((prev) => ({ ...prev, [id]: v }));
  }
  function save() {
    if (!file || !dirty(active)) return;
    post(
      "change",
      {
        project: p.id,
        action: { kind: "file", path: file, content: drafts[active] },
      },
      () =>
        write((old) => {
          if (old[active] !== drafts[active]) return old;
          const d = { ...old };
          delete d[active];
          return d;
        }),
    );
  }
  function run(
    op: string,
    fields: Record<string, unknown> = {},
    done = () => {},
  ) {
    post("explorer", { project: p.id, paths: selected, op, ...fields }, () => {
      pick([]);
      pop("");
      warn("");
      done();
    });
  }
  function paste(to = dir, clip = clipboard.current) {
    if (!clip) return warn("Copia o corta un elemento primero.");
    if (
      clip.id !== p.id &&
      !confirm(
        "¿Transferir al espacio " +
          p.name +
          "? El contenido heredará los accesos de la carpeta de destino.",
      )
    )
      return;
    run(
      clip.cut ? "move" : "copy",
      { paths: clip.paths, to, source: clip.id },
      () => {
        if (clip.cut) clipboard.current = null;
      },
    );
  }
  function remove() {
    if (
      Object.keys(drafts).some(
        (id) =>
          dirty(id) &&
          byId[id]?.pr === p &&
          selected.some(
            (f) => byId[id].f === f || byId[id].f.startsWith(f + "/"),
          ),
      )
    )
      return warn("Guarda los cambios pendientes antes de eliminar.");
    if (selected.length && confirm("¿Mover la selección a la papelera?"))
      run("trash");
  }
  function command(item: string) {
    show(undefined);
    warn("");
    if (item === "Copiar" || item === "Cortar") {
      clipboard.current = { id: p.id, paths: selected, cut: item === "Cortar" };
      return;
    }
    if (item === "Pegar") return paste();
    if (item === "Duplicar") return run("copy", { to: dir });
    if (item === "Abrir") return open(selectedFile);
    if (item === "Favorito") return run("star");
    if (item === "Eliminar") return remove();
    if (item === "Preguntar") return ask(selectedFile, "");
    if (item === "Agregar a memoria") {
      const old = p.files["MEMORY.md"] || "";
      if (
        confirm(
          "¿Incorporar este archivo a MEMORY.md? Se compartirá según los permisos de la memoria.",
        )
      )
        post("change", {
          project: p.id,
          action: {
            kind: "file",
            path: "MEMORY.md",
            content:
              old + "\n\n## " + selectedFile + "\n" + p.files[selectedFile],
          },
        });
      return;
    }
    pop(item);
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") || "").trim();
    const dest = join(dir, name);
    if (popup === "Nuevo archivo") {
      if (
        Object.keys(nodes).some((f) => f.toLowerCase() === dest.toLowerCase())
      )
        return warn("Ese nombre ya existe.");
      post(
        "change",
        { project: p.id, action: { kind: "file", path: dest, content: "" } },
        (r) => {
          pop("");
          const pr = [...r.spaces, ...r.projects].find((x) => x.id === p.id)!;
          open(dest, pr);
        },
      );
    } else if (popup === "Nueva carpeta") run("folder", { to: dest });
    else if (popup === "Renombrar")
      run("rename", { to: join(parent(selectedFile), name) });
    else if (popup === "Mover") run("move", { to: data.get("to") });
    else if (popup === "Guardar plantilla")
      run("template", { name, paths: data.getAll("included") });
    else
      run("properties", {
        mode: data.get("mode"),
        agents: data.getAll("agents"),
      });
  }
  async function load(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await loadFiles(files, dir);
  }
  async function loadFiles(input: File[], to: string) {
    const items = input.filter((f) =>
      /\.(md|dax|sql|html|css|json)$/i.test(f.name),
    );
    if (
      !items.length ||
      items.length > 500 ||
      items.reduce((n, f) => n + f.size, 0) > 4000000
    )
      return warn("Selecciona hasta 500 archivos de texto y 4 MB.");
    const files: Record<string, string> = {};
    try {
      for (const f of items) {
        const path = join(
          to,
          f.webkitRelativePath.split("/").slice(1).join("/") || f.name,
        );
        files[path] = new TextDecoder("utf-8", { fatal: true }).decode(
          await f.arrayBuffer(),
        );
      }
    } catch {
      return warn("Guarda los archivos como UTF-8.");
    }
    const conflicts = Object.keys(files).filter((f) =>
      Object.keys(nodes).some((n) => f.toLowerCase() === n.toLowerCase()),
    );
    if (conflicts.length && !confirm("¿Reemplazar?\n" + conflicts.join("\n")))
      return;
    post(
      "import",
      { project: p.id, files, overwrite: !!conflicts.length },
      reset,
    );
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]") || !root.current?.offsetWidth)
        return;
      const ctrl = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase();
      if (ctrl && k === "s" && file) {
        e.preventDefault();
        save();
        return;
      }
      if (
        (e.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable],main",
        )
      )
        return;
      if (k === "escape") {
        show(undefined);
        pick([]);
        return;
      }
      if (ctrl && k === "f") {
        e.preventDefault();
        root.current?.querySelector<HTMLInputElement>("[type=search]")?.focus();
        return;
      }
      if (file || view === "Papelera") return;
      if (ctrl && k === "n") {
        e.preventDefault();
        command(e.shiftKey ? "Nueva carpeta" : "Nuevo archivo");
      }
      if (ctrl && k === "a") {
        e.preventDefault();
        pick(list);
      }
      if (ctrl && k === "v") {
        e.preventDefault();
        paste();
      }
      if (ctrl && k === "z" && p.trash.length) {
        e.preventDefault();
        run("restore", { to: p.trash.at(-1)!.id });
      }
      if (!selected.length) return;
      if (ctrl && ["c", "x"].includes(k)) {
        e.preventDefault();
        command(k === "c" ? "Copiar" : "Cortar");
      }
      if (k === "f2" && selected.length === 1) command("Renombrar");
      if (k === "delete") remove();
      if (k === "enter") open(selectedFile);
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  function drop(e: React.DragEvent, to: string) {
    e.preventDefault();
    e.stopPropagation();
    const paths = e.dataTransfer.getData("application/lumen");
    if (paths)
      paste(to, { paths: JSON.parse(paths), id: p.id, cut: !e.ctrlKey });
    else if (e.dataTransfer.files.length)
      loadFiles(Array.from(e.dataTransfer.files), to);
  }
  function branch(pr: Project, f = "", depth = 0): React.ReactNode {
    const id = pr.id + ":" + f;
    const contents = Object.keys(pr.nodes)
      .filter((n) => pr.nodes[n].folder && parent(n) === f)
      .sort();
    const children =
      !f && pr.kind === "account"
        ? s.projects.filter((i) => i.account === pr.id)
        : [];
    const expanded = !folded.includes(id);
    const Icon = f
      ? Folder
      : pr.kind === "account"
        ? Building2
        : pr.kind === "global"
          ? BookOpen
          : FolderOpen;
    return (
      <div key={id}>
        <button
          className={pr === p && f === dir && !view ? "selected" : ""}
          style={{ paddingLeft: 6 + depth * 14 }}
          onClick={() => visit(pr.id, f)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            if (p === pr) drop(e, f);
          }}
        >
          <i
            style={{
              visibility:
                contents.length + children.length ? "visible" : "hidden",
            }}
            onClick={(e) => {
              e.stopPropagation();
              fold(expanded ? [...folded, id] : folded.filter((v) => v !== id));
            }}
          >
            {expanded ? <ChevronDown /> : <ChevronRight />}
          </i>
          <Icon style={{ color: f ? "#efba58" : pr.color }} />
          <span>{f ? leaf(f) : pr.name}</span>
        </button>
        {expanded && depth < 30 && (
          <>
            {children.map((c) => branch(c, "", depth + 1))}
            {contents.map((n) => branch(pr, n, depth + 1))}
          </>
        )}
      </div>
    );
  }
  const account = s.spaces.find((i) => i.id === p.account);
  const closeTab = (id: string) => {
    if (dirty(id) && !confirm("¿Descartar el borrador?")) return;
    write((old) => {
      const d = { ...old };
      delete d[id];
      return d;
    });
    tab(tabs.filter((i) => i !== id));
    if (active === id) focus("");
  };
  const actions = selected.length
    ? [
        ...(selected.length === 1
          ? [
              "Abrir",
              "Preguntar",
              "Renombrar",
              ...(!nodes[selectedFile]?.folder && selectedFile !== "MEMORY.md"
                ? ["Agregar a memoria"]
                : []),
            ]
          : []),
        "Favorito",
        "Copiar",
        "Cortar",
        "Duplicar",
        "Mover",
        "Propiedades de acceso",
        "Eliminar",
      ]
    : [
        "Nuevo archivo",
        "Nueva carpeta",
        "Pegar",
        ...(p.kind === "project" ? ["Guardar plantilla"] : []),
      ];
  const message = errorLocal || error;
  return (
    <div ref={root} className="explorer" onClick={() => show(undefined)}>
      <div className="location tools">
        <button title="Directorios" onClick={() => toggle(!tree)}>
          <PanelLeft />
        </button>
        <button
          title="Atrás"
          onClick={() => travel(true)}
          disabled={!back.current.length}
        >
          <ArrowLeft />
        </button>
        <button
          title="Adelante"
          onClick={() => travel(false)}
          disabled={!forward.current.length}
        >
          <ArrowRight />
        </button>
        <button
          title="Subir"
          onClick={() =>
            dir
              ? visit(p.id, parent(dir))
              : account
                ? visit(account.id)
                : mode("")
          }
        >
          <ArrowUp />
        </button>
        <div className="crumbs">
          {account && (
            <>
              <button onClick={() => visit(account.id)}>{account.name}</button>
              <ChevronRight />
            </>
          )}
          <button onClick={() => visit(p.id)}>{p.name}</button>
          {dir &&
            dir.split("/").map((v, i) => (
              <div key={i}>
                <ChevronRight />
                <button
                  onClick={() =>
                    visit(
                      p.id,
                      dir
                        .split("/")
                        .slice(0, i + 1)
                        .join("/"),
                    )
                  }
                >
                  {v}
                </button>
              </div>
            ))}
        </div>
        <button
          className={side ? "selected" : ""}
          title="Chat lateral"
          onClick={flip}
        >
          <MessageSquare />
        </button>
        <button title="Salir del explorador" onClick={exit}>
          <X />
        </button>
      </div>
      <div className="work">
        {tree && (
          <div className="directories">
            <button onClick={() => menu("Nueva cuenta")}>
              <Plus />
              Nueva cuenta
            </button>
            <button onClick={() => menu("Nuevo proyecto")}>
              <Plus />
              Nuevo proyecto
            </button>
            <h2>Accesos del espacio</h2>
            {p.kind !== "global" && (
              <button onClick={() => menu("Seguimiento")}>
                <BookOpen />
                Seguimiento
              </button>
            )}
            {["Favoritos", "Recientes", "Papelera"].map((v, i) => (
              <button
                key={v}
                className={view === v ? "selected" : ""}
                onClick={() => {
                  reset();
                  mode(v);
                  if (innerWidth <= 980) toggle(false);
                }}
              >
                {[<Star />, <Clock />, <Trash2 />][i]}
                {v}
              </button>
            ))}
            <button onClick={() => menu("Gestionar agentes")}>
              <BookOpen />
              Gestionar agentes
            </button>
            <h2>Cuentas</h2>
            {s.spaces.map((i) => branch(i))}
          </div>
        )}
        <div className="browser">
          <div className="tabsBar">
            <button
              className={!file ? "selected" : ""}
              onClick={() => focus("")}
            >
              <Folder />
              {view || leaf(dir) || p.name}
            </button>
            {tabs.map(
              (id) =>
                byId[id] && (
                  <button
                    className={id === active ? "selected" : ""}
                    key={id}
                    title={byId[id].pr.name + "/" + byId[id].f}
                    onClick={() => open(byId[id].f, byId[id].pr)}
                  >
                    <FileText />
                    {leaf(byId[id].f)}
                    {dirty(id) ? " ●" : ""}
                    <X
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(id);
                      }}
                    />
                  </button>
                ),
            )}
          </div>
          {message && (
            <div className="error" onClick={() => warn("")}>
              {message}
            </div>
          )}
          {file ? (
            <Editor
              key={active}
              file={file}
              value={drafts[active] ?? p.files[file]}
              update={(t) => update(active, t)}
              save={save}
              history={p.history[file] || []}
              ask={(t) => ask(file, t)}
            />
          ) : view === "Papelera" ? (
            <div className="items">
              {p.trash.map((item) => (
                <button
                  key={item.id}
                  onClick={() => run("restore", { to: item.id })}
                >
                  {item.name} · Restaurar
                </button>
              ))}
              {!p.trash.length && <small>Papelera vacía</small>}
            </div>
          ) : (
            <>
              <div className="tools bar">
                <button
                  className="primary"
                  onClick={() => command("Nuevo archivo")}
                >
                  <Plus />
                  Archivo
                </button>
                <button
                  title="Nueva carpeta"
                  onClick={() => command("Nueva carpeta")}
                >
                  <Folder />
                  Carpeta
                </button>
                <button
                  title="Importar carpeta"
                  onClick={() => folder.current?.click()}
                >
                  <FolderUp />
                </button>
                <button
                  title="Importar archivos"
                  onClick={() => upload.current?.click()}
                >
                  <Upload />
                </button>
                <input
                  hidden
                  multiple
                  type="file"
                  ref={folder}
                  {...{ webkitdirectory: "" }}
                  onChange={load}
                />
                <input
                  hidden
                  multiple
                  type="file"
                  ref={upload}
                  accept=".md,.sql,.html,.css,.dax,.json"
                  onChange={load}
                />
                <a title="Exportar ZIP" href={"/api/zip/" + p.id}>
                  <Download />
                </a>
                <button
                  title="Más acciones"
                  onClick={(e) => {
                    e.stopPropagation();
                    show([e.clientX, e.clientY]);
                  }}
                >
                  <Ellipsis />
                </button>
                <button
                  className="end"
                  title="Cambiar vista"
                  onClick={() => layout(!grid)}
                >
                  {grid ? <List /> : <LayoutGrid />}
                </button>
                <label className="lookup">
                  <Search />
                  <input
                    placeholder="Buscar en este espacio"
                    type="search"
                    value={q}
                    onChange={(e) => {
                      search(e.target.value);
                      pick([]);
                    }}
                  />
                </label>
              </div>
              {!dir && !view && (
                <div className="spaceInfo">
                  <b>{p.name}</b>
                  <small>
                    {p.kind === "project"
                      ? p.status
                      : p.kind === "account"
                        ? "Cuenta"
                        : "Global"}{" "}
                    {p.description && " · " + p.description}
                  </small>
                  {p.kind !== "global" && (
                    <button onClick={() => menu("Propiedades")}>
                      Propiedades
                    </button>
                  )}
                </div>
              )}
              {!grid && (
                <div className="entry headings">
                  {["Nombre", "Tipo", "Tamaño", "Modificado"].map((x) => (
                    <button
                      key={x}
                      onClick={() => {
                        desc(sort === x && !reverse);
                        order(x);
                      }}
                    >
                      {x}
                      {sort === x && (reverse ? " ↓" : " ↑")}
                    </button>
                  ))}
                </div>
              )}
              <div
                className={"items " + (grid ? "tiles" : "")}
                onClick={(e) => {
                  if (e.target === e.currentTarget) pick([]);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  pick([]);
                  show([e.clientX, e.clientY]);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => drop(e, dir)}
              >
                {!dir &&
                  !view &&
                  !q &&
                  p.kind === "account" &&
                  s.projects
                    .filter((i) => i.account === p.id)
                    .map((i) => (
                      <button
                        className="entry projectEntry"
                        key={i.id}
                        onClick={() => visit(i.id)}
                      >
                        <div>
                          <FolderOpen />
                          {i.name}
                        </div>
                        <span>Proyecto</span>
                        <span />
                        <span>{i.status}</span>
                      </button>
                    ))}
                {list.map((f, i) => {
                  const n = nodes[f];
                  return (
                    <button
                      key={n.id}
                      className={
                        "entry " + (selected.includes(f) ? "selected" : "")
                      }
                      draggable
                      title={f}
                      onClick={(e) => {
                        if (e.shiftKey && selected.length) {
                          const j = list.indexOf(selected[0]);
                          pick(list.slice(Math.min(i, j), Math.max(i, j) + 1));
                        } else if (e.ctrlKey || e.metaKey)
                          pick(
                            selected.includes(f)
                              ? selected.filter((x) => x !== f)
                              : [...selected, f],
                          );
                        else pick([f]);
                      }}
                      onDoubleClick={() => open(f)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                          open(f);
                        }
                      }}
                      onDragStart={(e) =>
                        e.dataTransfer.setData(
                          "application/lumen",
                          JSON.stringify(selected.includes(f) ? selected : [f]),
                        )
                      }
                      onDrop={(e) => {
                        if (n.folder) drop(e, f);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!selected.includes(f)) pick([f]);
                        show([e.clientX, e.clientY]);
                      }}
                    >
                      <div>
                        {icon(f, n.folder)}
                        <span>{q || view ? f : leaf(f)}</span>
                        {n.star && <Star className="gold" />}
                        {selected.includes(f) && <Check className="sky" />}
                      </div>
                      <span>{type(f)}</span>
                      <span>
                        {!n.folder && size(f).toLocaleString() + " B"}
                      </span>
                      <span>{new Date(n.modified).toLocaleDateString()}</span>
                    </button>
                  );
                })}
                {!list.length && (
                  <small>
                    {q ? "Sin coincidencias" : "Sin archivos en esta vista"}
                  </small>
                )}
              </div>
              <div className="info">
                {list.length} elementos · {selected.length} seleccionados{" "}
                {clipboard.current && (
                  <button onClick={() => paste()}>Pegar</button>
                )}
                {selected.length === 1 && (
                  <button onClick={() => open(selectedFile)}>Abrir</button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      {context && (
        <div
          className="flyout"
          style={{
            top: Math.max(6, Math.min(context[1], innerHeight - 440)),
            left: Math.min(context[0], innerWidth - 220),
          }}
        >
          {actions.map((x) => (
            <button key={x} onClick={() => command(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      {popup && (
        <Dialog title={popup} close={() => pop("")}>
          {message && <div className="error">{message}</div>}
          <form onSubmit={submit}>
            {popup === "Propiedades de acceso" ? (
              <>
                <small>
                  {selected.length} seleccionados ·{" "}
                  {Object.keys(p.files)
                    .filter((k) =>
                      selected.some((f) => k === f || k.startsWith(f + "/")),
                    )
                    .reduce((n, f) => n + size(f), 0)
                    .toLocaleString()}{" "}
                  bytes · ≈{" "}
                  {Math.ceil(
                    Object.keys(p.files)
                      .filter((k) =>
                        selected.some((f) => k === f || k.startsWith(f + "/")),
                      )
                      .reduce((n, f) => n + p.files[f].length, 0) / 4,
                  )}{" "}
                  tokens
                </small>
                <label>
                  Carga de contexto
                  <select name="mode" defaultValue={nodes[selectedFile]?.mode}>
                    {Object.entries(modes).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  Agentes autorizados · sin selección se hereda el acceso
                </small>
                {s.agents
                  .filter(
                    (a) =>
                      !a.project ||
                      [p.id, p.account, "global"].includes(a.project),
                  )
                  .map((a) => (
                    <label key={a.id}>
                      <input
                        name="agents"
                        type="checkbox"
                        value={a.id}
                        defaultChecked={nodes[selectedFile]?.agents?.includes(
                          a.id,
                        )}
                      />
                      {a.name}
                    </label>
                  ))}
              </>
            ) : popup === "Mover" ? (
              <select name="to">
                <option value="">Raíz</option>
                {Object.keys(nodes)
                  .filter((f) => nodes[f].folder)
                  .map((f) => (
                    <option key={f}>{f}</option>
                  ))}
              </select>
            ) : (
              <label>
                Nombre
                <input
                  autoFocus
                  required
                  name="name"
                  defaultValue={popup === "Renombrar" ? leaf(selectedFile) : ""}
                  placeholder={popup === "Nuevo archivo" ? "archivo.md" : ""}
                />
              </label>
            )}
            {popup === "Guardar plantilla" &&
              Object.keys(p.files).map((f) => (
                <label key={f}>
                  <input type="checkbox" name="included" value={f} />
                  {f}
                </label>
              ))}
            <button className="primary">Guardar</button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
