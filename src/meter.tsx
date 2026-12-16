import { useEffect, useState } from "react";

type Props = {
  chat: string;
  project: string;
  agent: string;
  model: string;
  limit: number;
  revision: number;
  previous?: number;
};
export function Meter({
  chat,
  project,
  agent,
  model,
  limit,
  revision,
  previous,
}: Props) {
  const [used, set] = useState<number | null>(),
    [retry, refresh] = useState(0);
  useEffect(() => {
    if (!chat || !limit) return;
    const control = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/context", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Lumen": "1",
            "X-Revision": String(revision),
          },
          body: JSON.stringify({ chat, agent, project, model }),
          signal: control.signal,
        });
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!control.signal.aborted) set(data.used);
      } catch {
        if (!control.signal.aborted) set(null);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [chat, project, agent, model, revision, limit, retry]);
  if (!limit) return null;
  const count = used === null ? previous : used;
  const pct = count === undefined ? 0 : (100 * count) / limit;
  const label = !chat
    ? "Contexto al enviar"
    : used === null
      ? "Última entrada"
      : "Contexto";
  const fmt = (n: number) => n.toLocaleString("es-SV");
  const percent =
    pct > 0 && pct < 0.1
      ? "<0,1"
      : pct.toLocaleString("es-ES", { maximumFractionDigits: 1 });
  const title = !chat
    ? "Se medirá tras el primer mensaje"
    : used === null
      ? "No se pudo actualizar. Pulsa para reintentar."
      : "Instrucciones, documentos e historial. No incluye el borrador.";
  return (
    <button
      type="button"
      className="meter"
      title={title}
      onClick={() => {
        if (chat) {
          set(undefined);
          refresh(retry + 1);
        }
      }}
      disabled={!chat || used === undefined}
    >
      {label}
      {chat && (
        <>
          <progress
            value={Math.min(pct, 100)}
            max="100"
            aria-label="Contexto usado"
            style={{
              accentColor:
                pct >= 95 ? "#fc6868" : pct >= 80 ? "#f7aa44" : "#5795ff",
            }}
          />
          <b>
            {count === undefined
              ? used === null
                ? "Reintentar"
                : "…"
              : percent + " %"}
          </b>
        </>
      )}
      <span>
        {count !== undefined ? fmt(count) + " / " : ""}
        {fmt(limit)} tokens
      </span>
    </button>
  );
}
