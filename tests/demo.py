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
                for n in ("flash", "pro")
            ]
        }
    if route.endswith(":countTokens"):
        parts = body["generateContentRequest"]["contents"]
        return {"totalTokens": 234 if parts[-1]["role"] == "model" else 123}
    assert route.endswith(":generateContent")
    prompt = body["contents"][-1]["parts"][0]["text"]
    system = body["systemInstruction"]["parts"][0]["text"]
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
            "memoria/configuracion.md",
        }
    if prompt.startswith("crear"):
        reply["proposal"] = {
            "kind": "agent",
            "name": prompt[6:],
            "content": "Ayuda al analista",
            "scope": "sql",
            "write": True,
            "create": True,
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
        "usageMetadata": {"promptTokenCount": 123, "totalTokenCount": 178},
        "candidates": [
            {
                "content": {"parts": [{"text": json.dumps(reply)}]},
                "finishReason": "STOP",
            }
        ],
    }


gemini.request = fake
