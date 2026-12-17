import { useState, useMemo, useRef, useEffect, type ReactNode } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { Copy, Check, Maximize2, CodeXml, X, Download } from "lucide-react";
import hljs from "highlight.js/lib/core";
import sql from "highlight.js/lib/languages/sql";
import xml from "highlight.js/lib/languages/xml";
import { format } from "sql-formatter";
import DOMPurify from "dompurify";
import { diffLines } from "diff";
import type { Message, Project } from "./types";

hljs.registerLanguage("sql", sql);
hljs.registerLanguage("xml", xml);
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

export function Preview({ code }: { code: string }) {
  const html = DOMPurify.sanitize(code, {
    FORCE_BODY: true,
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
      "iframe",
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
function detect(text: string) {
  if (/^\s*(?:select\s+.+?\s+from\s+|with\s+\w+\s+as\s*\()/is.test(text))
    return "sql";
  if (/^\s*<svg\b/i.test(text)) return "svg";
  if (
    /^\s*<(?:!doctype html|html|div|section|article|style|table|main|body|span)\b/i.test(
      text,
    )
  )
    return "html";
  return "";
}

function Block({ code, lang }: { code: string; lang: string }) {
  const [copied, set] = useState(false),
    [expanded, expand] = useState(false);
  const language = lang.toLowerCase() || detect(code);
  const html = ["html", "html5", "svg"].includes(language);
  const [preview, show] = useState(html);
  const formatted = useMemo(() => {
    if (language === "sql" && !code.includes("\n") && code.length < 20000) {
      try {
        return format(code, {
          keywordCase: "preserve",
          linesBetweenQueries: 1,
        });
      } catch {
        return code;
      }
    }
    return code;
  }, [code, language]);
  const colored = useMemo(() => {
    const syntax = html ? "xml" : language === "dax" ? "sql" : language;
    if (formatted.length > 60000 || !hljs.getLanguage(syntax)) return null;
    return hljs.highlight(formatted, { language: syntax, ignoreIllegals: true })
      .value;
  }, [formatted, language, html]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(formatted);
      set(true);
      setTimeout(() => set(false), 1600);
    } catch {
      window.prompt("Copia el código", formatted);
    }
  }
  const title = language.toUpperCase() || "Código";
  const content = (
    <div className="block artifact">
      <div className="row">
        <CodeXml />
        <b>{title}</b>
        {html && (
          <div className="tabs">
            <button aria-pressed={preview} onClick={() => show(true)}>
              Vista previa
            </button>
            <button aria-pressed={!preview} onClick={() => show(false)}>
              Código
            </button>
          </div>
        )}
        <div className="end" />
        <button title="Copiar código" aria-label="Copiar código" onClick={copy}>
          {copied ? <Check /> : <Copy />}
        </button>
        <a
          title="Descargar código"
          aria-label="Descargar código"
          download={
            "lumen." +
            (html ? "txt" : language.replace(/[^a-z0-9]/g, "") || "txt")
          }
          href={
            "data:text/plain;charset=utf-8," + encodeURIComponent(formatted)
          }
        >
          <Download />
        </a>
        {!expanded && (
          <button
            aria-label="Ampliar tarjeta"
            title="Ampliar tarjeta"
            onClick={() => expand(true)}
          >
            <Maximize2 />
          </button>
        )}
      </div>
      {preview ? (
        <Preview code={code} />
      ) : (
        <pre>
          {colored ? (
            <code dangerouslySetInnerHTML={{ __html: colored }} />
          ) : (
            <code>{formatted}</code>
          )}
        </pre>
      )}
    </div>
  );
  return expanded ? (
    <Dialog title={title} wide close={() => expand(false)}>
      {content}
    </Dialog>
  ) : (
    content
  );
}
export function Rich({
  text,
  answer = false,
}: {
  text: string;
  answer?: boolean;
}) {
  const raw = answer && !text.includes("```") ? detect(text) : "";
  if (raw) return <Block lang={raw} code={text.trim()} />;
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
        {
          {
            agent: "Agente",
            record: "Registrar en seguimiento",
            file: "Archivo",
            project: "Proyecto",
            account: "Cuenta",
            folder: "Carpeta",
            move: "Mover o renombrar",
          }[a.kind]
        }{" "}
        ·{" "}
        {
          { pending: "Pendiente", approved: "Aprobado", rejected: "Rechazado" }[
            m.status!
          ]
        }
      </small>
      <b>{a.path || a.name}</b>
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
