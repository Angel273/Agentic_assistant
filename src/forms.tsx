import { useState, type FormEvent } from "react";
import {
  LogOut,
  RefreshCw,
  KeyRound,
  Trash2,
  ArrowUpRight,
} from "lucide-react";
import type { Agent, State, Project, Post } from "./types";

export function Brand() {
  return (
    <strong>
      <svg width="30" height="30" viewBox="0 0 30 30">
        <path fill="#84bcff" d="M0 25l4-13h7L7 25Z" />
        <path fill="#498dff" d="M9 25L16 3h7l-7 22Z" />
        <path fill="#2863fa" d="M18 25l4-13h7l-4 13Z" />
      </svg>
      Lumen BI
    </strong>
  );
}
export function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
}
export function Login({ setup, post }: { setup: boolean; post: Post }) {
  return (
    <form className="login" onSubmit={(e) => post("login", values(e))}>
      <Brand />
      <h1>{setup ? "Crear cuenta personal" : "Iniciar sesión"}</h1>
      {setup && (
        <label>
          Código de instalación
          <input required type="password" name="token" autoComplete="off" />
        </label>
      )}
      <label>
        Usuario
        <input required name="user" autoComplete="username" maxLength={64} />
      </label>
      <label>
        Contraseña
        <input
          required
          name="password"
          type="password"
          autoComplete={setup ? "new-password" : "current-password"}
          minLength={setup ? 12 : 1}
          maxLength={256}
          placeholder={setup ? "Mínimo 12 caracteres" : ""}
        />
      </label>
      <button className="primary">
        {setup ? "Crear cuenta" : "Entrar"}
        <ArrowUpRight />
      </button>
    </form>
  );
}

export function Settings({
  s,
  post,
  close,
}: {
  s: State;
  post: Post;
  close: () => void;
}) {
  const [model, set] = useState(s.model);
  return (
    <>
      <form
        onSubmit={(e) => {
          const data = values(e);
          post("settings", data, (r) => set(r.model));
          e.currentTarget.reset();
        }}
      >
        <label>
          Clave API de Gemini
          <input
            name="key"
            required
            type="password"
            autoComplete="off"
            placeholder={s.configured ? "••••••••••••" : "Pega tu clave"}
          />
        </label>
        <div className="toolbar">
          <button className="primary">
            <KeyRound />
            {s.configured ? "Reemplazar clave" : "Conectar Gemini"}
          </button>
          {s.configured && (
            <button
              type="button"
              onClick={() => {
                if (confirm("¿Quitar la clave guardada?"))
                  post("settings", { remove: true }, () => set(""));
              }}
            >
              <Trash2 />
              Quitar
            </button>
          )}
        </div>
      </form>
      {s.configured && (
        <form
          onSubmit={(e) => {
            const d = values(e);
            post(
              "settings",
              {
                model,
                rates:
                  d.input && d.output
                    ? { [model]: [+d.input, +d.output] }
                    : undefined,
              },
              close,
            );
          }}
        >
          <label>
            Modelo predeterminado
            <div className="row">
              <select value={model} onChange={(e) => set(e.target.value)}>
                {Object.keys(s.models).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Actualizar modelos"
                onClick={() =>
                  post("settings", { refresh: true }, (r) => set(r.model))
                }
              >
                <RefreshCw />
              </button>
            </div>
          </label>
          <small>
            Tarifas de respaldo para modelos sin precio publicado, en USD por
            millón
          </small>
          <div key={model} className="row">
            {["Entrada", "Salida"].map((v, i) => (
              <label key={v}>
                {v}
                <input
                  type="number"
                  name={i ? "output" : "input"}
                  min="0"
                  step="any"
                  defaultValue={s.rates?.[model]?.[i]}
                />
              </label>
            ))}
          </div>
          <button className="primary">Guardar</button>
        </form>
      )}
      {Object.entries(s.usage).map(([m, u]) => {
        const rates = s.rates?.[m];
        return (
          <div key={m} className="review">
            <b>{m}</b>
            <p>
              {u.calls} consultas · {u.input} tokens de entrada · {u.output} de
              salida
            </p>
            {rates && (
              <small>
                Simulación con tarifa manual · USD{" "}
                {((rates[0] * u.input + rates[1] * u.output) / 1e6).toFixed(5)}
              </small>
            )}
          </div>
        );
      })}
      <button onClick={() => post("logout", {}, close)}>
        <LogOut />
        Cerrar sesión · {s.user}
      </button>
    </>
  );
}

export function AgentForm({
  a,
  p,
  s,
  post,
  done,
}: {
  a?: Agent;
  p: Project;
  s: State;
  post: Post;
  done: (id: string) => void;
}) {
  const parent = s.agents.find((i) => i.id === a?.parent) ?? s.agents[0];
  const folders = new Set([""]);
  for (const f of Object.keys(p.files)) {
    const parts = f.split("/");
    for (let i = 1; i < parts.length; i++)
      folders.add(parts.slice(0, i).join("/"));
  }
  for (const [f, n] of Object.entries(p.nodes)) if (n.folder) folders.add(f);
  const [target, scopeTo] = useState(a?.project || p.id);
  function submit(e: FormEvent<HTMLFormElement>) {
    const d = values(e);
    post(
      "change",
      {
        project: target,
        agent: a?.id,
        action: { ...d, kind: "agent", create: !!d.create, write: !!d.write },
      },
      (r) => done(a?.id ?? r.agents.at(-1)!.id),
    );
  }
  return (
    <form onSubmit={submit}>
      <label>
        Alcance
        <select
          value={target}
          disabled={!!a}
          onChange={(e) => scopeTo(e.target.value)}
        >
          {[...s.spaces, ...s.projects]
            .filter((i) => [p.id, p.account, "global"].includes(i.id))
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.kind === "global"
                  ? "Global"
                  : (i.kind === "account" ? "Cuenta · " : "Proyecto · ") +
                    i.name}
              </option>
            ))}
        </select>
      </label>
      <small>
        {p.name} / {parent.name}
      </small>
      <label>
        Nombre
        <input name="name" maxLength={80} required defaultValue={a?.name} />
      </label>
      <label>
        Instrucciones
        <textarea
          name="content"
          required
          rows={5}
          maxLength={16000}
          defaultValue={a?.instructions}
        />
      </label>
      {target === p.id && p.kind === "project" && (
        <label>
          Carpeta de conocimiento
          <select name="scope" defaultValue={a?.scope}>
            {[...folders]
              .sort()
              .filter(
                (f) =>
                  !parent.scope ||
                  f === parent.scope ||
                  f.startsWith(parent.scope + "/"),
              )
              .map((f) => (
                <option key={f} value={f}>
                  {f || "Todo el proyecto"}
                </option>
              ))}
          </select>
        </label>
      )}
      <small>
        Incluye la configuración del proyecto y los AGENTS.md superiores.
      </small>
      <label>
        Modelo
        <select name="model" defaultValue={a?.model}>
          <option value="">Predeterminado</option>
          {Object.keys(s.models).map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {parent.depth < 2 && (
        <label>
          <input type="checkbox" name="create" defaultChecked={a?.create} />{" "}
          Crear otros agentes
        </label>
      )}
      {parent.write && (
        <label>
          <input
            type="checkbox"
            name="write"
            defaultChecked={a?.write ?? true}
          />{" "}
          Proponer cambios en archivos
        </label>
      )}
      <button className="primary">Guardar agente</button>
    </form>
  );
}
