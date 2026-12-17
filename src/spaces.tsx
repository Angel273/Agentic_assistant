import { useState } from "react";
import type { Post, Project, State } from "./types";
import { values } from "./forms";

export function ScopeForm({
  p,
  s,
  post,
  kind,
  done,
}: {
  p?: Project;
  s: State;
  post: Post;
  kind: string;
  done: (id: string) => void;
}) {
  const update = kind === "Propiedades",
    company = update ? p?.kind === "account" : kind === "Nueva cuenta";
  const accounts = s.spaces.filter((i) => i.kind === "account");
  const [aid, set] = useState(
    p?.account || (p?.kind === "account" ? p.id : accounts[0]?.id),
  );
  return (
    <form
      onSubmit={(e) => {
        const d = values(e);
        const shares = new FormData(e.currentTarget).getAll("share");
        delete d.share;
        if (update && p) {
          if (
            p.account &&
            p.account !== aid &&
            !confirm(
              "¿Transferir el proyecto con sus archivos, agentes y conversaciones a la otra cuenta?",
            )
          )
            return;
          post("explorer", { op: "update", project: p.id, ...d, shares }, () =>
            done(p.id),
          );
        } else
          post(
            "change",
            { action: { kind: company ? "account" : "project", ...d } },
            (r) => done((company ? r.spaces : r.projects).at(-1)!.id),
          );
      }}
    >
      {!company && (
        <label>
          Cuenta
          <select
            required
            name="account"
            value={aid}
            onChange={(e) => set(e.target.value)}
          >
            {accounts.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Nombre
        <input
          name="name"
          required
          maxLength={80}
          defaultValue={update ? p?.name : ""}
        />
      </label>
      <label>
        Descripción
        <textarea
          name={update ? "description" : "content"}
          maxLength={5000}
          rows={3}
          defaultValue={update ? p?.description : ""}
        />
      </label>
      {company ? (
        <label>
          Color
          <input
            name="color"
            type="color"
            defaultValue={update ? p?.color : "#528cff"}
          />
        </label>
      ) : update ? (
        <>
          <label>
            Estado
            <select name="status" defaultValue={p?.status}>
              {["Activo", "Pausado", "Finalizado", "Archivado"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {s.projects.some((i) => i.id !== p?.id && i.account === aid) && (
            <details>
              <summary>Autorizar consultas con @ a otros proyectos</summary>
              {s.projects
                .filter((i) => i.id !== p?.id && i.account === aid)
                .map((i) => (
                  <label key={i.id}>
                    <input
                      type="checkbox"
                      name="share"
                      value={i.id}
                      defaultChecked={p?.shares.includes(i.id)}
                    />
                    {i.name}
                  </label>
                ))}
            </details>
          )}
        </>
      ) : (
        <label>
          Plantilla
          <select name="template" defaultValue="" key={aid}>
            <option value="Operativo">Operativo · 7 carpetas de trabajo</option>
            <option value="">Proyecto vacío</option>
            {[
              "Business Intelligence",
              "Power BI",
              "SQL",
              "HTML",
              "Modelado",
              "Procesos",
              "Automatización",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
            {s.templates
              .filter((t) => t.account === aid)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <button className="primary">
        {update ? "Guardar" : company ? "Crear cuenta" : "Crear proyecto"}
      </button>
    </form>
  );
}

export function refs(s: State, p: Project) {
  const out: Record<string, [Project, string]> = {};
  function include(i: Project, prefix = "") {
    for (const f of Object.keys(i.nodes)) out[prefix + f] = [i, f];
  }
  if (p.id !== "global") include(s.spaces[0], "personal/");
  if (p.account)
    include(
      s.spaces.find((x) => x.id === p.account)!,
      "cuenta/",
    );
  for (const i of s.projects)
    if (p.shares.includes(i.id) && i.account === p.account)
      include(i, "proyectos/" + i.name + "/");
  include(p);
  return out;
}
