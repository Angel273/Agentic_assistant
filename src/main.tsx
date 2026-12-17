import { Tree, ChatEdit, Methods, Board } from "./work";
import { ListChecks, NotebookTabs } from "lucide-react";
import { ChatCost, TurnCost } from "./cost";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelLeft,
  SquarePen,
  Search,
  Settings as Gear,
  Sun,
  Moon,
  Plus,
  ArrowUp,
  ChevronDown,
  Folder,
  FolderPlus,
  MessageSquare,
  TriangleAlert,
  MessagesSquare,
  SlidersHorizontal,
  Wrench,
  Pencil,
  Bot,
  Sparkles,
  Database,
  ChartColumn,
  Braces,
  BookOpen,
  BrainCircuit,
  Trash2,
  CodeXml,
  LoaderCircle,
} from "lucide-react";
import { Meter } from "./meter";
import { mountWave } from "../wave.js";
import { Login, Brand, AgentForm, Settings, values } from "./forms";
import { Dialog, Review, Rich } from "./content";
import { Explorer } from "./explorer";
import { ScopeForm, refs } from "./spaces";
import type { State, Post, Chat, Agent } from "./types";
import "@fontsource-variable/inter/index.css";
import "../style.css";
import "./app.css";

function Wave() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountWave(ref.current!), []);
  return <canvas ref={ref} aria-hidden />;
}
const quick = [
  {
    icon: ListChecks,
    name: "Próximos pasos",
    prompt:
      "Revisa los pendientes, riesgos y aprobaciones registrados. ¿Qué debería hacer primero y por qué?",
  },
  {
    icon: Database,
    name: "Consulta SQL",
    prompt: "Guíame para escribir una consulta SQL que ",
  },
  {
    icon: ChartColumn,
    name: "Medida DAX",
    prompt: "Ayúdame a crear una medida DAX para ",
  },
  {
    icon: CodeXml,
    name: "HTML Power BI",
    prompt: "Diseña un componente HTML para Power BI que ",
  },
];
const narrow = () => matchMedia("(max-width:840px)").matches;
function Badge({ a }: { a: Agent }) {
  const Icon = [BrainCircuit, Bot, Braces, CodeXml][a.depth];
  return (
    <i className={"badge b" + a.depth}>
      <Icon />
    </i>
  );
}

function App() {
  const [managed, manage] = useState<Chat>(),
    [profile, focusProfile] = useState("Automático"),
    [semantic, rank] = useState(false),
    [scope, filterScope] = useState("");
  const [s, set] = useState<State>(),
    [error, fail] = useState(""),
    [busy, wait] = useState("");
  const [reasoning, think] = useState(false),
    [cards, tool] = useState(false);
  const [pane, show] = useState(""),
    [project, choose] = useState(""),
    [agent, assign] = useState("architect"),
    [chat, open] = useState(""),
    [model, switchTo] = useState("");
  const [editing, edit] = useState<Agent>(),
    [file, select] = useState(""),
    [query, search] = useState("");
  const [exploring, explore] = useState(false),
    [side, split] = useState(false);
  const [draft, type] = useState(""),
    [collapsed, collapse] = useState(narrow),
    [light, theme] = useState(localStorage.theme === "light");
  const input = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null);
  const active = s?.chats?.find((x) => x.id === chat),
    p =
      s?.projects?.find((x) => x.id === project) ??
      s?.spaces?.find((x) => x.id === project);
  const selected = s?.agents?.find((x) => x.id === agent) ?? s?.agents?.[0];
  const general = agent === "general";
  const agentName = general
    ? "Chat general"
    : agent === "architect"
      ? profile === "Automático"
        ? "Lumen"
        : profile
      : selected?.name;
  const current = model || selected?.model || s?.model || "";
  const agents =
    s?.agents?.filter(
      (a) => !a.project || [project, p?.account, "global"].includes(a.project),
    ) ?? [];
  function close() {
    show("");
    fail("");
  }
  function dialog(name: string) {
    fail("");
    show(name);
    if (narrow()) collapse(true);
  }
  function start(pid = project, aid = agent, c?: Chat) {
    if (busy === "chat") return;
    if (!pid || c) explore(false);
    else if (exploring && pid === project) split(true);
    focusProfile(c?.profile || "Automático");
    rank(false);
    think(false);
    tool(false);
    choose(pid);
    assign(aid);
    open(c?.id || "");
    switchTo(c?.model || "");
    type("");
    close();
    if (narrow()) collapse(true);
    input.current?.focus();
  }
  const post: Post = async (path, body, done) => {
    if (busy) return;
    wait(path);
    fail("");
    try {
      const r = await fetch(
        "/api/" + path,
        path === "state"
          ? {}
          : {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Lumen": "1",
                "X-Delta": "1",
                "X-Revision": String(s?.rev),
              },
              body: JSON.stringify(body),
            },
      );
      const data = await r.json();
      if (r.status === 401) {
        location.reload();
        return;
      }
      if (!r.ok) throw Error(data.detail);
      if (s?.user && data.user)
        for (const k of ["spaces", "projects", "chats"] as const) {
          const prior = new Map<string, unknown>(s[k].map((i) => [i.id, i]));
          data[k] = data[k].map((x: { reuse?: string }) =>
            x.reuse ? prior.get(x.reuse) : x,
          );
        }
      set(data);
      done?.(data);
      if (path === "logout") location.reload();
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo conectar.");
    } finally {
      wait("");
    }
  };
  useEffect(() => {
    post("state", {});
    const mq = matchMedia("(max-width:840px)");
    mq.onchange = () => collapse(mq.matches);
    window.onkeydown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search("");
        dialog("Buscar chats");
      }
    };
  }, []);
  useEffect(() => {
    document.body.classList.toggle("collapsed", collapsed);
    document.body.classList.toggle("light", light);
    localStorage.theme = light ? "light" : "dark";
  }, [collapsed, light]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [active, busy]);
  useEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = input.current.scrollHeight + "px";
    }
  }, [draft, s?.user]);
  const alert = error && (
    <div role="alert" className="error" onClick={() => fail("")}>
      {error}
    </div>
  );
  if (!s) return <>{alert || <LoaderCircle className="spin" />}</>;
  if (!s.user)
    return (
      <div className="gate">
        <Login setup={s.setup} post={post} />
        {alert}
      </div>
    );
  const currentSpace = p ?? s.spaces[1];
  const references = p ? refs(s, p) : {};
  function knowledge(path = "") {
    if (busy === "chat") return;
    const target = references[path];
    if (target && target[0] !== p) start(target[0].id, "architect");
    else if (!p) start(currentSpace.id, "architect");
    select(target?.[1] || "");
    explore(true);
    split(false);
    collapse(true);
  }
  const mention = draft.match(/(?:^|\s)@([^@\[\]\n]*)$/)?.[1];
  function send() {
    if (active?.origin) return;
    if (!s?.configured) return dialog("Configuración");
    if (!s.models[current]) return dialog("Modelo");
    if (!draft.trim() || busy) return;
    post(
      "chat",
      {
        prompt: draft,
        project,
        agent,
        chat,
        model: current,
        reasoning,
        cards,
        profile,
        semantic,
      },
      (r) => {
        tool(false);
        open(r.chats[0].id);
        type("");
        switchTo(current);
      },
    );
  }
  const list = (chats: Chat[]) =>
    chats.map((c) => (
      <button
        key={c.id}
        className={c.id === chat ? "selected" : ""}
        onClick={() => start(c.project, c.agent, c)}
      >
        {c.agent === "general" ? (
          <TriangleAlert className="danger" />
        ) : (
          <MessageSquare />
        )}
        <span>{c.title}</span>
      </button>
    ));
  return (
    <>
      <aside>
        <header>
          <Brand />
          <button aria-label="Ocultar menú" onClick={() => collapse(true)}>
            <PanelLeft />
          </button>
        </header>
        <nav>
          <button
            className="primary"
            onClick={() => start(project, general ? "general" : "architect")}
          >
            <SquarePen />
            Nuevo chat
          </button>
          <button
            className={general ? "selected" : ""}
            onClick={() => start("", "general")}
          >
            <MessagesSquare />
            Chat general
          </button>
          <button
            onClick={() => {
              search("");
              filterScope("");
              dialog("Buscar chats");
            }}
          >
            <Search />
            Buscar chats<kbd>Ctrl K</kbd>
          </button>
          <button onClick={() => dialog("Metodología")}>
            <NotebookTabs />
            Metodología
          </button>
          <button onClick={() => knowledge()}>
            <BookOpen />
            Explorador
          </button>
        </nav>
        <div id="lists">
          <h2>
            Cuentas
            <button
              aria-label="Nueva cuenta"
              onClick={() => dialog("Nueva cuenta")}
            >
              <Plus />
            </button>
          </h2>
          <Tree
            s={s}
            p={p}
            active={active}
            start={start}
            manage={(c) => {
              manage(c);
              dialog("Opciones de chat");
            }}
          />
          <button onClick={() => dialog("Nuevo proyecto")}>
            <FolderPlus />
            Nuevo proyecto
          </button>
          <h2>
            Agentes
            <button
              aria-label="Gestionar agentes"
              onClick={() => dialog("Gestionar agentes")}
            >
              <SlidersHorizontal />
            </button>
          </h2>
          {agents
            .filter((a) => a.id !== "architect")
            .map((a) => (
              <button
                key={a.id}
                onClick={() => start(project, a.id)}
                className={a.id === agent ? "selected" : ""}
              >
                <Badge a={a} />
                <span>{a.name}</span>
              </button>
            ))}
          {p && (
            <button
              onClick={() => {
                edit(undefined);
                dialog("Nuevo agente");
              }}
            >
              <Plus />
              Nuevo agente
            </button>
          )}
        </div>
        <footer>
          <button onClick={() => dialog("Configuración")}>
            <Gear />
            Configuración
          </button>
        </footer>
      </aside>
      <div id="shade" onClick={() => collapse(true)} />
      <div
        className={
          "explorerHost " + (exploring ? "open" : "") + (side ? " paired" : "")
        }
      >
        {s.user && (
          <Explorer
            s={s}
            p={currentSpace}
            initial={file}
            error={error}
            menu={(m) => {
              if (m === "Nuevo agente") edit(undefined);
              dialog(m);
            }}
            go={(id) => {
              start(id, "architect");
              select("");
            }}
            post={post}
            side={side}
            flip={() => split(!side)}
            exit={() => {
              explore(false);
              collapse(narrow());
            }}
            ask={(f, t) => {
              split(true);
              type(
                "@[" +
                  f +
                  "] " +
                  (t ? "Sobre esta selección: " + t + "\n" : ""),
              );
              setTimeout(() => input.current?.focus());
            }}
          />
        )}
      </div>
      <main className={exploring ? (side ? "sideChat" : "out") : ""}>
        <header>
          <button
            id="toggle"
            aria-label="Mostrar menú"
            onClick={() => collapse(false)}
          >
            <PanelLeft />
          </button>
          {exploring && (
            <button title="Cerrar chat lateral" onClick={() => split(false)}>
              ×
            </button>
          )}
          <button id="project" onClick={() => dialog("Proyectos")}>
            <Folder />
            <span>
              {p?.account
                ? s.spaces.find((i) => i.id === p.account)?.name + " / "
                : ""}
              {p?.name || "Sin proyecto"}
            </span>
            <ChevronDown />
          </button>
          {p && p.kind !== "global" && (
            <button
              title="Seguimiento"
              aria-label="Seguimiento"
              onClick={() => dialog("Seguimiento")}
            >
              <ListChecks />
              <span className="trackLabel">Seguimiento</span>
            </button>
          )}
          {active && !active.origin && p && selected?.write && (
            <button
              title="Finalizar y proponer memoria"
              aria-label="Finalizar y proponer memoria"
              onClick={() => {
                if (
                  !confirm(
                    "¿Generar con Gemini una propuesta de memoria para este espacio?",
                  )
                )
                  return;
                post("chat", {
                  prompt:
                    "Finaliza esta conversación. Propón actualizar MEMORY.md preservando su contenido e incorporando decisiones, avances, pendientes y próximos pasos. Distingue hechos confirmados de sugerencias.",
                  project,
                  agent,
                  chat,
                  model: current,
                  finish: true,
                });
              }}
            >
              <BrainCircuit />
            </button>
          )}
          {active && (
            <button
              aria-label="Eliminar chat"
              onClick={() => {
                if (confirm("¿Eliminar este chat y sus propuestas?"))
                  post("remove", { collection: "chats", id: chat }, () =>
                    start(),
                  );
              }}
            >
              <Trash2 />
            </button>
          )}
          <button
            id="theme"
            aria-label="Cambiar tema"
            onClick={() => theme(!light)}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          {p && (
            <button
              aria-label="Memoria del proyecto"
              onClick={() => knowledge()}
            >
              <BookOpen />
            </button>
          )}
        </header>
        <section className={active || busy === "chat" ? "chat" : ""}>
          <div id="hero">
            <Wave />
            <h1>¿Qué quieres analizar?</h1>
          </div>
          <div id="messages" ref={log}>
            {active?.messages.map((m, i) =>
              m.role === "user" ? (
                <article key={i}>{m.text}</article>
              ) : (
                <div className="answer" key={i}>
                  <small>
                    {agentName} · {m.model} · {m.tokens} tokens
                    {m.reasoning ? " · Razonamiento ampliado" : ""}
                    {m.cardTool ? " · Tarjeta generada" : ""}
                  </small>
                  <Rich answer text={m.text} />
                  <TurnCost message={m} />
                  {!!m.sources?.length && (
                    <details className="sources">
                      <summary>
                        {m.sources.length} fuentes en contexto{" "}
                        {m.semantic ? " · Búsqueda híbrida" : ""}
                      </summary>
                      {m.sources.map((f) =>
                        references[f] && !active.origin ? (
                          <button key={f} onClick={() => knowledge(f)}>
                            <BookOpen />
                            {f}
                          </button>
                        ) : (
                          <small key={f}>{f}</small>
                        ),
                      )}
                    </details>
                  )}
                  {m.proposal && (
                    <Review
                      m={m}
                      p={p}
                      decide={(approve) =>
                        post("decision", { chat, index: i, approve })
                      }
                    />
                  )}
                </div>
              ),
            )}
            {busy === "chat" && (
              <>
                <article>{draft}</article>
                <div className="answer row">
                  <LoaderCircle className="spin" />
                  {agentName}
                </div>
              </>
            )}
          </div>
          <div id="bottom">
            {!pane && alert}
            {active?.origin ? (
              <button
                className="history"
                onClick={() => start(project, "architect")}
              >
                Solo lectura · {active.origin} · Iniciar otro chat
              </button>
            ) : (
              <>
                <div className="contextRow">
                  {general && (
                    <div className="warning" role="status">
                      <TriangleAlert />
                      Modo no estricto · Sin fuentes del proyecto
                    </div>
                  )}
                  {active && <ChatCost messages={active.messages} />}
                  <Meter
                    key={[chat, current, s.rev].join("/")}
                    chat={chat}
                    project={project}
                    agent={agent}
                    model={current}
                    revision={s.rev}
                    limit={s.models[current]?.input}
                    previous={active?.messages.at(-1)?.inputTokens}
                  />
                </div>
                <form
                  id="composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                >
                  {mention !== undefined && p && (
                    <div className="mentions">
                      {Object.keys(references)
                        .filter((f) =>
                          f.toLowerCase().includes(mention.toLowerCase()),
                        )
                        .slice(0, 20)
                        .map((f) => (
                          <button
                            type="button"
                            key={f}
                            onClick={() => {
                              type(
                                draft.slice(0, draft.lastIndexOf("@")) +
                                  "@[" +
                                  f +
                                  "] ",
                              );
                              input.current?.focus();
                            }}
                          >
                            {f}
                          </button>
                        ))}
                    </div>
                  )}
                  <textarea
                    ref={input}
                    rows={1}
                    aria-label="Mensaje"
                    maxLength={50000}
                    value={busy === "chat" ? "" : draft}
                    disabled={busy === "chat"}
                    placeholder="Escribe tu consulta..."
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        send();
                      }
                    }}
                  />
                  <div className="row">
                    {!general && (
                      <button
                        type="button"
                        className="box"
                        aria-label="Añadir conocimiento"
                        onClick={() => knowledge()}
                      >
                        <Plus />
                      </button>
                    )}
                    <button
                      type="button"
                      id="agent"
                      onClick={() => dialog("Agentes")}
                    >
                      <Sparkles />
                      <span>{agentName}</span>
                      <ChevronDown />
                    </button>
                    <button
                      type="button"
                      id="model"
                      onClick={() =>
                        dialog(s.configured ? "Modelo" : "Configuración")
                      }
                    >
                      <span>{current || "Gemini"}</span>
                      <ChevronDown />
                    </button>
                    <button
                      type="button"
                      className={
                        cards || reasoning || semantic ? "tool active" : "tool"
                      }
                      aria-label="Herramientas"
                      title="Herramientas y razonamiento"
                      onClick={() => dialog("Herramientas")}
                    >
                      <Wrench />
                    </button>
                    <button id="send" aria-label="Enviar" disabled={!!busy}>
                      <ArrowUp />
                    </button>
                  </div>
                </form>
              </>
            )}
            <div id="tasks">
              {quick.map(({ name, prompt, icon: Icon }, i) => (
                <button
                  key={name}
                  style={general && i === 0 ? { display: "none" } : undefined}
                  onClick={() => {
                    type(prompt);
                    input.current?.focus();
                  }}
                >
                  <Icon
                    color={["#70a7ff", "#bd9aff", "#4ed9bb", "#ffac67"][i]}
                  />
                  {name}
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>
      {pane && (
        <Dialog
          title={pane}
          wide={["Metodología", "Seguimiento"].includes(pane)}
          close={close}
        >
          {alert}
          {pane === "Opciones de chat" && managed && (
            <ChatEdit
              s={s}
              active={active}
              c={managed}
              post={post}
              close={close}
              start={start}
            />
          )}
          {pane === "Metodología" && (
            <Methods s={s} post={post} close={close} />
          )}
          {pane === "Seguimiento" && p && (
            <Board
              s={s}
              p={p}
              post={post}
              close={close}
              start={start}
              method={() => dialog("Metodología")}
              files={() => {
                close();
                knowledge();
              }}
            />
          )}
          {pane === "Herramientas" && (
            <>
              {!general && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={semantic}
                      onChange={(e) => rank(e.target.checked)}
                    />{" "}
                    Búsqueda híbrida
                  </label>
                  <small>
                    Envía a Gemini Embedding la consulta y el inicio de hasta 60
                    archivos automáticos autorizados por turno. El costo
                    adicional no está en el estimado.
                  </small>
                </>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={reasoning}
                  onChange={(e) => think(e.target.checked)}
                />{" "}
                Razonamiento ampliado
              </label>
              <small>
                Para modelos Gemini compatibles. Puede aumentar el tiempo y el
                costo. Se restablece al cambiar de chat.
              </small>
              <label>
                <input
                  type="checkbox"
                  checked={cards}
                  onChange={(e) => tool(e.target.checked)}
                />{" "}
                Generar tarjeta de código
              </label>
              <small>
                En el próximo mensaje Gemini podrá llamar a la herramienta de
                tarjetas en lugar de proponer cambios. HTML y SVG se muestran
                automáticamente.
              </small>
              <button
                className="primary"
                style={{ marginTop: 18 }}
                onClick={close}
              >
                Listo
              </button>
            </>
          )}
          {pane === "Configuración" && (
            <Settings s={s} post={post} close={close} />
          )}
          {["Nueva cuenta", "Nuevo proyecto", "Propiedades"].includes(pane) && (
            <ScopeForm
              kind={pane}
              p={p}
              post={post}
              s={s}
              done={(id) => {
                if (pane === "Propiedades") close();
                else start(id, "architect");
              }}
            />
          )}
          {pane === "Proyectos" && (
            <>
              <button onClick={() => start("", "architect")}>
                Sin proyecto
              </button>
              {s.spaces.map((i) => (
                <button key={i.id} onClick={() => start(i.id, "architect")}>
                  <BookOpen />
                  {i.name}
                </button>
              ))}
              {s.projects.map((i) => (
                <div className="row" key={i.id}>
                  <button onClick={() => start(i.id, "architect")}>
                    <Folder />
                    <span>
                      {s.spaces.find((a) => a.id === i.account)?.name} /{" "}
                      {i.name}
                    </span>
                  </button>
                  <button
                    className="end"
                    aria-label="Eliminar proyecto"
                    onClick={() => {
                      if (
                        confirm(
                          "¿Borrar el proyecto " +
                            i.name +
                            " y su documentación?",
                        )
                      )
                        post(
                          "remove",
                          { collection: "projects", id: i.id },
                          () => (i === p ? start("", "architect") : close()),
                        );
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <button onClick={() => dialog("Nuevo proyecto")}>
                <Plus />
                Nuevo proyecto
              </button>
            </>
          )}
          {pane === "Agentes" && (
            <>
              <button onClick={() => start("", "general")}>
                <TriangleAlert className="danger" />
                Chat general
              </button>
              {[
                "Automático",
                "SQL",
                "Power BI",
                "Documentación",
                "QA",
                "Gestión de proyectos",
                "Arquitecto",
              ].map((name) => (
                <button
                  key={name}
                  onClick={() => {
                    if (busy) return;
                    if (active || general) start(project, "architect");
                    else {
                      assign("architect");
                      close();
                    }
                    focusProfile(name);
                  }}
                >
                  <Sparkles />
                  {name === "Automático" ? "Lumen · Automático" : name}
                </button>
              ))}
              {agents
                .filter((a) => a.id !== "architect")
                .map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      if (busy === "chat") return;
                      if (active && agent !== a.id) start(project, a.id);
                      else {
                        assign(a.id);
                        if (!active) switchTo("");
                        close();
                      }
                    }}
                  >
                    <Badge a={a} />
                    {a.name}
                  </button>
                ))}
              <button onClick={() => dialog("Gestionar agentes")}>
                <SlidersHorizontal />
                Gestionar agentes
              </button>
            </>
          )}
          {pane === "Gestionar agentes" && (
            <>
              {agents.map((a) => (
                <button
                  key={a.id}
                  style={{ paddingLeft: 8 + a.depth * 12 }}
                  onClick={() => {
                    edit(a);
                    dialog(a.depth ? "Editar agente" : "Arquitecto");
                  }}
                >
                  <Badge a={a} />
                  <span>
                    {a.name}
                    <small>{agents.find((b) => b.id === a.parent)?.name}</small>
                  </span>
                  {!!a.depth && <Pencil className="end" />}
                </button>
              ))}
              <button
                onClick={() => {
                  edit(undefined);
                  dialog(p ? "Nuevo agente" : "Nuevo proyecto");
                }}
              >
                <Plus />
                {p ? "Nuevo agente" : "Nuevo proyecto"}
              </button>
            </>
          )}
          {pane === "Arquitecto" && <Rich text={s.agents[0].instructions} />}
          {p && ["Nuevo agente", "Editar agente"].includes(pane) && (
            <AgentForm
              s={s}
              p={
                editing
                  ? ([...s.spaces, ...s.projects].find(
                      (i) => i.id === editing.project,
                    ) ?? p)
                  : p
              }
              a={editing}
              post={post}
              done={(id) => start(project, id)}
            />
          )}
          {pane === "Editar agente" && editing && (
            <button
              onClick={() => {
                if (confirm("¿Borrar este agente?"))
                  post("remove", { collection: "agents", id: editing.id }, () =>
                    start(project, "architect"),
                  );
              }}
            >
              <Trash2 />
              Eliminar agente
            </button>
          )}
          {pane === "Modelo" && (
            <>
              <small>
                El cambio conserva el contexto. La precisión puede variar entre
                modelos.
              </small>
              {Object.entries(s.models).map(([m, limits]) => (
                <button
                  key={m}
                  className={m === current ? "selected" : ""}
                  onClick={() => {
                    if (busy === "chat") return;
                    if (
                      active &&
                      m !== current &&
                      !confirm("¿Cambiar de modelo para el siguiente mensaje?")
                    )
                      return;
                    switchTo(m);
                    close();
                  }}
                >
                  {m}
                  <small className="end">
                    {limits.input.toLocaleString()} tokens
                  </small>
                </button>
              ))}
            </>
          )}
          {pane === "Buscar chats" && (
            <>
              <input
                autoFocus
                type="search"
                placeholder="Buscar..."
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <select
                aria-label="Buscar en"
                value={scope}
                onChange={(e) => filterScope(e.target.value)}
              >
                <option value="">Todas las cuentas</option>
                {s.spaces.concat(s.projects).map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
              {list(
                s.chats.filter(
                  (c) =>
                    (!scope ||
                      c.project === scope ||
                      s.projects.some(
                        (x) => x.id === c.project && x.account === scope,
                      )) &&
                    (c.title.toLowerCase().includes(query.toLowerCase()) ||
                      c.messages.some((m) =>
                        m.text.toLowerCase().includes(query.toLowerCase()),
                      )),
                ),
              )}
            </>
          )}
          {busy && <LoaderCircle className="spin" />}
        </Dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
