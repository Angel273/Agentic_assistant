import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { sql } from "@codemirror/lang-sql";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { json } from "@codemirror/lang-json";
import { EditorView } from "@codemirror/view";
import { useState, useMemo } from "react";
import { diffLines } from "diff";
import { Rich, Preview } from "./content";
import { Save, MessageSquare } from "lucide-react";
import type { Version } from "./types";
export function Editor({
  file,
  value,
  update,
  save,
  history,
  ask,
}: {
  file: string;
  value: string;
  update: (v: string) => void;
  save: () => void;
  history: Version[];
  ask: (v: string) => void;
}) {
  const [view, set] = useState("Editar"),
    [idx, version] = useState(0);
  const ext = file.split(".").at(-1)!.toLowerCase();
  const extensions = useMemo(
    () => [
      EditorView.lineWrapping,
      (
        { html, md: markdown, json, sql, css, dax: sql } as Record<
          string,
          () => ReturnType<typeof sql>
        >
      )[ext]?.() || [],
    ],
    [ext],
  );
  const [selection, select] = useState("");
  const old = history[idx];
  return (
    <div className="desk">
      <div className="tools">
        {["Editar", "Dividir", "Vista previa"].map((x) => (
          <button
            key={x}
            className={x === view ? "selected" : ""}
            onClick={() => set(x)}
          >
            {x}
          </button>
        ))}
        {history.length > 0 && (
          <select
            aria-label="Historial de versiones"
            value={view === "Cambios" ? idx : ""}
            onChange={(e) => {
              version(+e.target.value);
              set("Cambios");
            }}
          >
            <option disabled value="">
              Versiones
            </option>
            {history.map((v, i) => (
              <option key={i} value={i}>
                {new Date(v.date).toLocaleString()}
              </option>
            ))}
          </select>
        )}
        <button onClick={() => ask(view === "Vista previa" ? "" : selection)}>
          <MessageSquare />
          Consultar
        </button>
        <button className="primary end" onClick={save}>
          <Save />
          Guardar
        </button>
      </div>
      {view === "Cambios" && old ? (
        <div className="review">
          <button
            onClick={() => {
              update(old.text);
              set("Editar");
            }}
          >
            Restaurar como borrador
          </button>
          <pre>
            {diffLines(old.text, value).map((x, i) => (
              <div
                key={i}
                className={x.added ? "plus" : x.removed ? "minus" : ""}
              >
                {x.value}
              </div>
            ))}
          </pre>
        </div>
      ) : (
        <div className="panels">
          {view !== "Vista previa" && (
            <CodeMirror
              value={value}
              theme={
                document.body.classList.contains("light") ? "light" : "dark"
              }
              extensions={extensions}
              height="100%"
              onChange={update}
              onUpdate={(u) => {
                if (u.selectionSet || u.docChanged) {
                  const r = u.state.selection.main;
                  select(u.state.sliceDoc(r.from, r.to));
                }
              }}
            />
          )}
          {view !== "Editar" && (
            <div className="reading">
              {ext === "html" ? (
                <Preview code={value} />
              ) : ext === "md" ? (
                <Rich text={value} />
              ) : (
                <pre>{value}</pre>
              )}
            </div>
          )}
        </div>
      )}
      <small>
        {ext.toUpperCase()} · UTF-8 · ≈ {Math.ceil(value.length / 4)} tokens
      </small>
    </div>
  );
}
