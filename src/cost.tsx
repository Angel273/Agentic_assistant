import type { Message } from "./types";
import { ChevronDown } from "lucide-react";

function usd(n: number) {
  return n > 0 && n < 0.000001 ? "< $0.000001" : "$" + n.toFixed(6);
}
export function TurnCost({ message: m }: { message: Message }) {
  const c = m.cost;
  if (!c)
    return (
      <small className="cost">
        Costo no disponible ·{" "}
        {m.inputTokens === undefined || !m.tokens
          ? "Falta el desglose de tokens"
          : "Sin tarifa para este modelo"}
      </small>
    );
  return (
    <details className="cost">
      <summary>
        <span>Pregunta {usd(c.input)}</span>
        <span>Respuesta {usd(c.output)}</span>
        <b>≈ {usd(c.input + c.output)} USD</b>
        <ChevronDown />
      </summary>
      <div>
        <b>{c.model}</b> · {c.source}
        <p>
          Entrada · {m.inputTokens} tokens de consulta, historial e
          instrucciones, incluidos los documentos enviados.{" "}
          {c.cached > 0 && <>{c.cached} en caché.</>}
        </p>
        <p>
          Salida · {c.outputTokens} tokens
          {m.thinking ? ", incluidos " + m.thinking + " de razonamiento" : ""}.
        </p>
        <p>
          USD por millón · Entrada ${c.rates[0]} · Salida ${c.rates[1]}
          {c.cached > 0 && <> · Caché ${c.rates[2]}</>}
        </p>
        {!m.version && (
          <p>
            Estimación histórica sin detalle de caché ni versión confirmada.
          </p>
        )}
        {c.source !== "Tarifa manual" && (
          <a
            target="_blank"
            rel="noopener noreferrer"
            href="https://ai.google.dev/gemini-api/docs/pricing"
          >
            Ver tarifas de Google ↗
          </a>
        )}
      </div>
    </details>
  );
}
export function ChatCost({ messages }: { messages: Message[] }) {
  const replies = messages.filter((m) => m.role === "model");
  const known = replies.filter((m) => m.cost);
  const total = known.reduce((v, m) => v + m.cost!.input + m.cost!.output, 0);
  if (!replies.length) return null;
  return (
    <div className="chatCost" title="Estimación en USD de los turnos guardados">
      {!known.length ? (
        "Chat · Costo no disponible"
      ) : (
        <>
          Chat{" "}
          {known.length !== replies.length &&
            "parcial (" + known.length + "/" + replies.length + ")"}{" "}
          <b>≈ {usd(total)} USD</b>
        </>
      )}
    </div>
  );
}
