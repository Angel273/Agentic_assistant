"""Isolated server for browser integration tests only."""

import json
import os
import tempfile

tmp = tempfile.TemporaryDirectory()
os.environ.pop("DATABASE_URL", None)
os.environ.pop("LUMEN_HTTPS", None)
os.environ["LUMEN_DATA"] = tmp.name
os.environ["LUMEN_SETUP"] = "local-test-installation"
from server import app as api  # noqa: F401
from server.app import app, gemini  # noqa: F401


async def fake(key, route, body=None, params=None):
    assert key == "fake-token"
    if route == "models":
        return {
            "models": [
                {
                    "name": "models/gemini-" + n,
                    "supportedGenerationMethods": ["generateContent", "countTokens"],
                    "inputTokenLimit": 10000,
                    "outputTokenLimit": 1000,
                }
                for n in ("flash", "pro", "2.5-flash-lite")
            ]
        }
    if route.endswith(":countTokens"):
        parts = body["generateContentRequest"]["contents"]
        return {"totalTokens": 234 if parts[-1]["role"] == "model" else 123}
    assert route.endswith(":generateContent")
    prompt = body["contents"][-1]["parts"][0]["text"]
    system = body["systemInstruction"]["parts"][0]["text"]
    if body.get("tools"):
        assert body["tools"][0]["functionDeclarations"][0]["name"] == "mostrar_tarjeta"
        assert body["generationConfig"]["thinkingConfig"]["thinkingBudget"] == 4096
        return {
            "candidates": [
                {
                    "finishReason": "STOP",
                    "content": {
                        "parts": [
                            {"thought": True, "text": "hidden"},
                            {
                                "functionCall": {
                                    "name": "mostrar_tarjeta",
                                    "args": {
                                        "language": "html",
                                        "code": "<style>.kpi{color:blue}</style><div class='kpi'>Ventas</div>",
                                    },
                                }
                            },
                        ]
                    },
                }
            ]
        }
    if system == gemini.GENERAL_POLICY:
        assert (
            "proposal" not in body["generationConfig"]["responseSchema"]["properties"]
        )
        context = {"agente": {"scope": ""}}
    else:
        context = json.loads(system.split("Contexto autorizado en JSON:\n")[1])
    reply = {
        "answer": "Consulta sql/ventas.md\n\n```sql\nSELECT 1\n```\n\n```html\n<b>Indicador</b><script>parent.evil=true</script>\n```"
    }
    if context["agente"]["scope"] == "sql":
        assert set(context["documentos"]) == {
            "AGENTS.md",
            "sql/ventas.md",
            "sql/agents.md",
            "MEMORY.md",
            "PROJECT.md",
            *(["Metodología v1"] if "Metodología v1" in context["documentos"] else []),
            "personal/MEMORY.md",
            "cuenta/ACCOUNT.md",
            "cuenta/MEMORY.md",
        }
    if prompt.startswith("genera una consulta"):
        reply["answer"] = "SELECT nombre, SUM(monto) FROM ventas GROUP BY nombre;"
    if prompt.startswith("crear"):
        reply["proposal"] = {
            "kind": "agent",
            "name": prompt[6:],
            "content": "Ayuda al analista",
            "scope": "sql",
            "write": True,
            "create": True,
        }
    if prompt == "Anotar acuerdo":
        assert "Metodología v1" in context["documentos"]
        reply["proposal"] = {
            "kind": "record",
            "name": "Decisión",
            "content": "Acuerdo registrado",
        }
    if prompt.startswith("guardar"):
        reply["proposal"] = {
            "kind": "file",
            "path": prompt[8:],
            "content": "Actualización",
        }
    if prompt == "cambiar":
        assert "gemini-pro" in route and len(body["contents"]) == 3
    return {
        "modelVersion": "gemini-2.5-flash-lite",
        "usageMetadata": {"promptTokenCount": 123, "totalTokenCount": 178},
        "candidates": [
            {
                "content": {"parts": [{"text": json.dumps(reply)}]},
                "finishReason": "STOP",
            }
        ],
    }


gemini.request = fake
