import { useState, useRef, useEffect, type ReactNode } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { Copy, Check, Eye, X, Download } from "lucide-react";
import DOMPurify from "dompurify";
import { diffLines } from "diff";
import type { Message, Project } from "./types";

export function Dialog({
  title,
  close,
  wide = false,
  children,
}: {
  title: string;
  close: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <h2>
        {title}
        <button aria-label="Cerrar" onClick={close}>
          <X />
        </button>
      </h2>
      {children}
    </dialog>
  );
}

function Preview({ code }: { code: string }) {
  const html = DOMPurify.sanitize(code, {
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS: [
      "a",
      "form",
      "input",
      "button",
      "image",
      "img",
      "use",
      "animate",
      "set",
      "foreignObject",
      "style",
      "audio",
      "video",
      "source",
      "track",
      "link",
      "meta",
    ],
    FORBID_ATTR: [
      "href",
      "src",
      "srcset",
      "xlink:href",
      "action",
      "formaction",
    ],
  });
  return (
    <iframe
      title="Vista previa HTML"
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{font:14px system-ui}</style>${html}`}
    />
  );
}
function Block({ code, lang }: { code: string; lang: string }) {
  const [copied, set] = useState(false),
    [preview, open] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      set(true);
      setTimeout(() => set(false), 1800);
    } catch {
      window.prompt("Copia el código", code);
    }
  }
  const html = ["html", "svg"].includes(lang.toLowerCase());
  return (
    <div className="block">
      <div className="row">
        <b>{lang || "Código"}</b>
        <div className="end" />
        {html && (
          <button onClick={() => open(true)}>
            <Eye />
            Vista previa
          </button>
        )}
        <button aria-label="Copiar código" onClick={copy}>
          {copied ? <Check /> : <Copy />}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
      {preview && (
        <Dialog title="Vista previa estática" wide close={() => open(false)}>
          <Preview code={code} />
          <div className="row">
            <button onClick={copy}>
              {copied ? <Check /> : <Copy />}Copiar
            </button>
            <a
              download={"componente." + lang}
              href={"data:text/plain;charset=utf-8," + encodeURIComponent(code)}
            >
              <Download />
              Descargar
            </a>
          </div>
        </Dialog>
      )}
    </div>
  );
}
export function Rich({ text }: { text: string }) {
  return (
    <div className="rich">
      <Markdown
        remarkPlugins={[gfm]}
        skipHtml
        components={{
          img: () => null,
          a: ({ children }) => <>{children}</>,
          pre: ({ node, children }) => {
            const el = node?.children[0];
            if (el?.type !== "element" || el.children[0]?.type !== "text")
              return <pre>{children}</pre>;
            return (
              <Block
                lang={String(el.properties.className || "").replace(
                  /^language-/,
                  "",
                )}
                code={el.children[0].value.replace(/\n$/, "")}
              />
            );
          },
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
export function Review({
  m,
  p,
  decide,
}: {
  m: Message;
  p?: Project;
  decide: (v: boolean) => void;
}) {
  const a = m.proposal!;
  const key = Object.keys(p?.files || {}).find(
    (k) => k.toLowerCase() === a.path.toLowerCase(),
  );
  const before = key ? p!.files[key] : "";
  return (
    <div className="review">
      <small>
        {{ agent: "Agente", file: "Markdown", project: "Proyecto" }[a.kind]} ·{" "}
        {
          { pending: "Pendiente", approved: "Aprobado", rejected: "Rechazado" }[
            m.status!
          ]
        }
      </small>
      <b>{a.kind === "file" ? a.path : a.name}</b>
      {a.kind === "agent" && (
        <p>
          Carpeta /{a.scope} ·{" "}
          {a.create ? "Puede crear agentes" : "Sin creación de agentes"} ·{" "}
          {a.write ? "Puede proponer ediciones" : "Solo lectura"}
        </p>
      )}
      {a.kind === "file" ? (
        <pre>
          {diffLines(before, a.content).map((part, i) => (
            <div
              key={i}
              className={part.added ? "plus" : part.removed ? "minus" : ""}
            >
              {part.value}
            </div>
          ))}
        </pre>
      ) : (
        <pre>{a.content}</pre>
      )}
      {m.status === "pending" && (
        <div className="row">
          <button onClick={() => decide(false)}>Rechazar</button>
          <button className="primary" onClick={() => decide(true)}>
            Aprobar y guardar
          </button>
        </div>
      )}
    </div>
  );
}
