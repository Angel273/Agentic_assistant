import { useState, useRef, type ChangeEvent } from "react";
import {
  FileText,
  FolderUp,
  Upload,
  Download,
  FilePlus2,
  Trash2,
} from "lucide-react";
import { Rich } from "./content";
import type { Project, Post } from "./types";
export const MEMORY = "memoria/configuracion.md";

export function Library({
  p,
  post,
  initial,
}: {
  p: Project;
  post: Post;
  initial: string;
}) {
  const [name, setName] = useState(initial),
    [text, setText] = useState(p.files[initial] ?? ""),
    [fresh, setFresh] = useState(false),
    [preview, toggle] = useState(false),
    [filter, search] = useState(""),
    [error, fail] = useState("");
  const folder = useRef<HTMLInputElement>(null),
    files = useRef<HTMLInputElement>(null);
  const dirty = text !== (fresh ? "" : (p.files[name] ?? ""));
  function select(f: string) {
    if (dirty && !confirm("¿Descartar cambios sin guardar?")) return;
    setName(f);
    setText(p.files[f] ?? "");
    setFresh(!f);
    toggle(false);
    fail("");
  }
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files || []).filter((f) =>
      /\.md$/i.test(f.name),
    );
    e.target.value = "";
    if (!list.length) return fail("Selecciona archivos .md.");
    if (list.length > 500 || list.reduce((n, f) => n + f.size, 0) > 4000000)
      return fail("Máximo 500 archivos y 4 MB.");
    if (dirty) return fail("Guarda primero tus cambios.");
    const entries: Record<string, string> = {};
    const decoder = new TextDecoder("utf-8", { fatal: true });
    try {
      for (const f of list) {
        const path =
          f.webkitRelativePath.split("/").slice(1).join("/") || f.name;
        if (Object.hasOwn(entries, path)) return fail("Hay rutas duplicadas.");
        entries[path] = decoder.decode(await f.arrayBuffer());
      }
    } catch {
      return fail("Usa Markdown con codificación UTF-8.");
    }
    const old = Object.keys(p.files).map((k) => k.toLowerCase());
    const duplicates = Object.keys(entries).filter((k) =>
      old.includes(k.toLowerCase()),
    );
    if (
      duplicates.length &&
      !confirm("¿Reemplazar estos archivos?\n" + duplicates.join("\n"))
    )
      return;
    await post(
      "import",
      { project: p.id, files: entries, overwrite: !!duplicates.length },
      (s) => {
        const next = s.projects.find((i) => i.id === p.id)!;
        const k = Object.keys(next.files).find(
          (n) => n.toLowerCase() === Object.keys(entries)[0].toLowerCase(),
        )!;
        setName(k);
        setText(next.files[k]);
        setFresh(false);
        fail("");
        search("");
      },
    );
  }
  function save() {
    if (
      fresh &&
      Object.keys(p.files).some((f) => f.toLowerCase() === name.toLowerCase())
    )
      return fail("Este archivo ya existe.");
    post(
      "change",
      { project: p.id, action: { kind: "file", path: name, content: text } },
      () => {
        setFresh(false);
        fail("");
        search("");
      },
    );
  }
  return (
    <>
      <div className="toolbar">
        <input
          hidden
          multiple
          type="file"
          ref={folder}
          {...{ webkitdirectory: "" }}
          onChange={upload}
        />
        <input
          hidden
          multiple
          accept=".md"
          type="file"
          ref={files}
          onChange={upload}
        />
        <button onClick={() => folder.current?.click()}>
          <FolderUp />
          Importar carpeta
        </button>
        <button onClick={() => files.current?.click()}>
          <Upload />
          Archivos .md
        </button>
        <button onClick={() => select("")}>
          <FilePlus2 />
          Nuevo archivo
        </button>
        <a href={"/api/zip/" + p.id}>
          <Download />
          ZIP
        </a>
      </div>
      <div className="library">
        <div className="tree">
          <input
            type="search"
            placeholder="Buscar en Markdown"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          {Object.keys(p.files)
            .sort()
            .filter((f) =>
              (f + " " + p.files[f])
                .toLowerCase()
                .includes(filter.toLowerCase()),
            )
            .map((f) => (
              <button
                key={f}
                className={!fresh && name === f ? "selected" : ""}
                onClick={() => select(f)}
              >
                <FileText />
                {f}
              </button>
            ))}
        </div>
        <div className="editor">
          {fresh ? (
            <input
              placeholder="carpeta/archivo.md"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          ) : (
            <b>{name}</b>
          )}
          <div className="toolbar">
            <button onClick={() => toggle(!preview)}>
              {preview ? "Editar" : "Vista previa"}
            </button>
            {!fresh && p.history[name]?.length > 0 && (
              <select
                aria-label="Versiones"
                value=""
                onChange={(e) => {
                  setText(p.history[name][+e.target.value].text);
                  toggle(false);
                }}
              >
                <option value="" disabled>
                  Versiones previas
                </option>
                {p.history[name].map((v, i) => (
                  <option key={i} value={i}>
                    {new Date(v.date).toLocaleString()}
                  </option>
                ))}
              </select>
            )}
            {!fresh && name !== MEMORY && (
              <button
                aria-label="Eliminar archivo"
                onClick={() => {
                  if (
                    confirm(
                      "¿Eliminar el archivo y sus versiones? Los chats se conservarán.",
                    )
                  )
                    post(
                      "remove",
                      { collection: "files", id: p.id, path: name },
                      () => {
                        setName(MEMORY);
                        setText(p.files[MEMORY]);
                        fail("");
                      },
                    );
                }}
              >
                <Trash2 />
              </button>
            )}
            <button
              className="primary"
              disabled={!name || (!fresh && !dirty)}
              onClick={save}
            >
              Guardar
            </button>
          </div>
          {preview ? (
            <Rich text={text} />
          ) : (
            <textarea
              aria-label="Contenido Markdown"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          )}
          {error && <p className="error">{error}</p>}
        </div>
      </div>
    </>
  );
}
