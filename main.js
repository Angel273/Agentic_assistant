import "@fontsource-variable/inter/index.css";
import "./style.css";
import {
  createElement,
  PanelLeft,
  SquarePen,
  Search,
  Settings,
  Sun,
  Moon,
  Plus,
  ArrowUp,
  ChevronDown,
  Folder,
  FolderPlus,
  Database,
  ChartNoAxesCombined,
  ChartPie,
  CodeXml,
  MessageSquare,
  SlidersHorizontal,
  X,
  Pencil,
  Trash2,
  Paperclip,
  Bot,
  Sparkles,
  Table2,
  ChartColumn,
  Braces,
  Layers,
} from "lucide";
const icons = {
  PanelLeft,
  SquarePen,
  Search,
  Settings,
  Sun,
  Moon,
  Plus,
  ArrowUp,
  ChevronDown,
  Folder,
  FolderPlus,
  Database,
  ChartNoAxesCombined,
  ChartPie,
  CodeXml,
  MessageSquare,
  SlidersHorizontal,
  X,
  Pencil,
  Trash2,
  Paperclip,
  Bot,
  Sparkles,
  Table2,
  ChartColumn,
  Braces,
  Layers,
};
const icon = (name, size = 18, color = "currentColor") =>
  createElement(icons[name], {
    width: size,
    height: size,
    stroke: color,
    "stroke-width": 1.8,
  }).outerHTML;
document.body.innerHTML = document.body.innerHTML.replace(
  /@(\w+)/g,
  (_, name) => icon(name, name === "ArrowUp" ? 22 : 19),
);
const $ = (s) => document.querySelector(s),
  body = document.body,
  modal = $("dialog"),
  input = $("textarea"),
  file = $("[type=file]");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const state = JSON.parse(localStorage.getItem("lumen") || "null") || {
  projects: [],
  chats: [],
  agents: [
    ["Analista de datos", "ChartNoAxesCombined", "#669dff"],
    ["Experto SQL", "Database", "#b590ff"],
    ["Visualización", "ChartPie", "#42d5b2"],
    ["Ingeniero de datos", "CodeXml", "#ffa65c"],
  ].map(([name, icon, color], id) => ({ name, icon, color, id })),
};
const { agents, projects, chats } = state;
let project = null,
  agent = null,
  chat = null,
  files = [];
const narrow = matchMedia("(max-width:840px)");
function layout() {
  body.classList.toggle("collapsed", narrow.matches);
}
layout();
narrow.onchange = layout;
function button(action, label, symbol = "", tail = "", active = false) {
  return `<button data-act="${action}" class="${active ? "selected" : ""}">${symbol}<span>${esc(label)}</span>${tail}</button>`;
}
const badge = (a) =>
  `<i class="badge" style="--accent:${a.color}">${icon(a.icon, 17)}</i>`;
const heading = (title, act, sym) =>
  `<h2>${title}<button aria-label="${act === "add" ? "Nuevo proyecto" : "Gestionar agentes"}" data-act="${act}">${icon(sym, 16)}</button></h2>`;
const chatButtons = (list) =>
  list
    .map((c) =>
      button(
        "chat:" + c.id,
        c.title,
        icon("MessageSquare", 16),
        "",
        chat === c,
      ),
    )
    .join("");
function draw() {
  localStorage.setItem("lumen", JSON.stringify(state));
  body.classList.toggle("light", !!state.light);
  $("#theme").innerHTML = icon(state.light ? "Moon" : "Sun", 20);
  $("#project").innerHTML =
    icon("Folder") +
    "<span>" +
    esc(project?.name || "Sin proyecto") +
    "</span>" +
    icon("ChevronDown", 15);
  $("#lists").innerHTML =
    heading("Proyectos", "add", "Plus") +
    projects
      .map((p) =>
        button("project:" + p.id, p.name, icon("Folder"), "", p === project),
      )
      .join("") +
    button("add", "Nuevo proyecto", icon("FolderPlus")) +
    heading("Agentes", "manage", "SlidersHorizontal") +
    agents
      .map((a) => button("agent:" + a.id, a.name, badge(a), "", a === agent))
      .join("") +
    (chats.length
      ? "<h2>Chats recientes</h2>" + chatButtons(chats.slice(0, 20))
      : "");
  $("#agent").innerHTML =
    icon(agent?.icon || "Sparkles", 16, agent?.color || "#7faaff") +
    "<span>" +
    esc(agent?.name || "Seleccionar agente") +
    "</span>" +
    icon("ChevronDown", 14);
  $("#files").innerHTML = files
    .map((f, i) => button("remove:" + i, f, icon("Paperclip"), icon("X", 14)))
    .join("");
  $("section").classList.toggle("chat", !!chat);
  const log = $("#messages");
  log.innerHTML =
    chat?.messages
      .map(
        (m) =>
          "<article><small>" +
          esc([m.agent, ...m.files].filter(Boolean).join(" · ")) +
          "</small>" +
          esc(m.text) +
          "</article>",
      )
      .join("") || "";
  log.scrollTop = log.scrollHeight;
}
const tasks = [
  ["Analizar datos", "Table2", "#70a7ff", "Analiza los datos de "],
  ["Crear consulta SQL", "Braces", "#bd9aff", "Crea una consulta SQL para "],
  ["Visualizar datos", "ChartColumn", "#4ed9bb", "Crea un gráfico de "],
  ["Definir KPIs", "Layers", "#ffac67", "Define los KPIs de "],
];
$("#tasks").innerHTML = tasks
  .map(([name, sym, color], i) =>
    button("task:" + i, name, icon(sym, 17, color)),
  )
  .join("");
function show(title, html) {
  modal.innerHTML =
    "<h2>" +
    title +
    '<button aria-label="Cerrar" data-act="close">' +
    icon("X") +
    "</button></h2>" +
    html;
  modal.showModal();
}
function edit(a) {
  show(
    a ? "Editar agente" : "Nuevo agente",
    `<form><input required maxlength="48" placeholder="Nombre del agente" value="${esc(a?.name || "")}"><textarea rows="4" placeholder="Instrucciones">${esc(a?.notes || "")}</textarea><button class="primary">Guardar</button></form>` +
      (a ? button("delete:" + a.id, "Eliminar agente", icon("Trash2")) : ""),
  );
  $("dialog form").onsubmit = (e) => {
    e.preventDefault();
    const name = $("dialog input").value.trim();
    if (!name) return;
    const item = a || { id: Date.now(), icon: "Bot", color: "#82c4ff" };
    Object.assign(item, { name, notes: $("dialog textarea").value });
    if (!a) agents.push(item);
    modal.close();
    draw();
  };
}
function start(c = null) {
  chat = c;
  input.value = "";
  files = [];
  resize();
  if (c) {
    project = projects.find((p) => p.id === c.project);
    agent = agents.find((a) => a.id === c.agent);
  }
}
function resize() {
  input.style.height = "auto";
  input.style.height = input.scrollHeight + "px";
}
input.oninput = resize;
document.onclick = (e) => {
  const target = e.target.closest("[data-act]");
  if (!target) {
    if (e.target === modal) modal.close();
    return;
  }
  const [act, id] = target.dataset.act.split(":");
  const a = agents.find((v) => v.id === Number(id));
  modal.close();
  if (act === "toggle") {
    body.classList.toggle("collapsed");
    return;
  }
  if (narrow.matches) body.classList.add("collapsed");
  switch (act) {
    case "new":
      start();
      input.focus();
      break;
    case "theme":
      state.light = !state.light;
      break;
    case "settings":
      show(
        "Configuración",
        button(
          "theme",
          state.light ? "Tema oscuro" : "Tema claro",
          icon(state.light ? "Moon" : "Sun"),
        ) +
          button("manage", "Gestionar agentes", icon("SlidersHorizontal")) +
          button("clear", "Borrar historial", icon("Trash2")),
      );
      break;
    case "clear":
      if (confirm("¿Borrar todos los chats de este navegador?")) {
        chats.length = 0;
        start();
      }
      break;
    case "search": {
      show(
        "Buscar chats",
        '<input type="search" placeholder="Buscar..."><div id="results">' +
          chatButtons(chats) +
          "</div>",
      );
      $("dialog input").oninput = (e) =>
        ($("#results").innerHTML = chatButtons(
          chats.filter(
            (c) =>
              c.messages.some((m) =>
                m.text.toLowerCase().includes(e.target.value.toLowerCase()),
              ) || c.title.toLowerCase().includes(e.target.value.toLowerCase()),
          ),
        ));
      break;
    }
    case "chat":
      start(chats.find((c) => c.id === +id));
      break;
    case "projects":
      show(
        "Proyectos",
        button("project:none", "Sin proyecto", icon("Folder")) +
          projects
            .map((p) => button("project:" + p.id, p.name, icon("Folder")))
            .join("") +
          button("add", "Nuevo proyecto", icon("Plus")),
      );
      break;
    case "add":
      show(
        "Nuevo proyecto",
        '<form><input required maxlength="60" placeholder="Nombre del proyecto"><button class="primary">Crear proyecto</button></form>',
      );
      $("dialog form").onsubmit = (e) => {
        e.preventDefault();
        const name = $("dialog input").value.trim();
        if (!name) return;
        project = { name, id: Date.now() };
        projects.push(project);
        if (chat) start();
        modal.close();
        draw();
      };
      break;
    case "project":
      project = projects.find((p) => p.id === +id);
      if (chat) start();
      break;
    case "agents":
      show(
        "Seleccionar agente",
        button("agent:none", "Sin agente", icon("Sparkles")) +
          agents
            .map((a) => button("agent:" + a.id, a.name, badge(a)))
            .join("") +
          button("manage", "Gestionar agentes", icon("SlidersHorizontal")),
      );
      break;
    case "manage":
      show(
        "Gestionar agentes",
        agents
          .map((a) =>
            button(
              "edit:" + a.id,
              a.name,
              badge(a),
              '<i class="end">' + icon("Pencil", 15) + "</i>",
            ),
          )
          .join("") + button("edit", "Nuevo agente", icon("Plus")),
      );
      break;
    case "edit":
      edit(a);
      break;
    case "delete":
      if (confirm("¿Eliminar agente?")) {
        agents.splice(agents.indexOf(a), 1);
        if (agent === a) agent = null;
      }
      break;
    case "task":
      if (!input.value) input.value = tasks[id][3];
      resize();
      input.focus();
      agent = agents.find((v) => v.id === [0, 1, 2, 0][id]) || agent;
      break;
    case "agent":
      agent = a;
      input.focus();
      break;
    case "attach":
      file.click();
      break;
    case "remove":
      files.splice(+id, 1);
      break;
  }
  draw();
};
file.onchange = () => {
  files.push(...Array.from(file.files, (f) => f.name));
  file.value = "";
  draw();
};
document.onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    $("[data-act=search]").click();
  }
  if (
    e.target === input &&
    e.key === "Enter" &&
    !e.shiftKey &&
    !e.isComposing
  ) {
    e.preventDefault();
    $("#composer").requestSubmit();
  }
};
$("#composer").onsubmit = (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text && !files.length) {
    input.focus();
    return;
  }
  if (!chat)
    chat = {
      title: (text || files[0]).slice(0, 70),
      id: Date.now(),
      project: project?.id,
      messages: [],
    };
  else chats.splice(chats.indexOf(chat), 1);
  chat.agent = agent?.id;
  chat.messages.push({ text, files, agent: agent?.name });
  chats.unshift(chat);
  files = [];
  input.value = "";
  resize();
  draw();
  input.focus();
};
draw();
const canvas = $("canvas");
function wave() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w) return;
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const glow = ctx.createRadialGradient(
    w / 2,
    h * 0.56,
    0,
    w / 2,
    h * 0.56,
    w * 0.44,
  );
  glow.addColorStop(0, "#185bff21");
  glow.addColorStop(1, "#185bff00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  for (let j = 0; j < 42; j++) {
    const z = j / 41;
    for (let i = 0; i < 185; i++) {
      const t = i / 184,
        x = t * w;
      const intensity = Math.sin(t * Math.PI) ** 1.65;
      const y =
        h *
        (0.53 +
          (z - 0.5) * 0.31 +
          (0.19 * Math.sin(10 * t + z * 3.6 - 1.4) +
            0.087 * Math.cos(19 * t - z * 2)) *
            Math.sqrt(intensity));
      ctx.fillStyle = `rgba(${37 + z * 63},${95 + z * 80},255,${intensity * (0.33 + z * 0.65)})`;
      ctx.beginPath();
      ctx.arc(x, y, (0.7 + z * 0.58) * Math.min(1, w / 540), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
new ResizeObserver(wave).observe(canvas);
