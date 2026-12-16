"""Gemini Developer API standard paid text rates in USD per million tokens.
https://ai.google.dev/gemini-api/docs/pricing
https://ai.google.dev/gemini-api/docs/changelog
"""

import re

# Uncached input, output (including thinking), cached input.
RATES = {
    "gemini-4-carbon": (4, 20, 0.2),
    "gemini-4-neon": (3, 15, 0.15),
    "gemini-4-hydrogen": (1.5, 7.5, 0.075),
    "gemini-4-argon": (4, 20, 0.2),
    "gemini-3.5-flash-lite": (0.30, 2.50, 0.03),
    "gemini-3.1-flash-lite": (0.25, 1.50, 0.025),
    "gemini-3-flash-preview": (0.50, 3, 0.05),
    "gemini-2.5-flash-lite": (0.10, 0.40, 0.01),
    "gemini-2.5-flash": (0.30, 2.50, 0.03),
}
# Only used as a labeled approximation when the API didn't resolve an alias.
REFERENCES = {
    "gemini-flash-lite-latest": "gemini-3.5-flash-lite",
    "gemini-flash-latest": "gemini-3.8-flash",
    "gemini-pro-latest": "gemini-3.1-pro-preview",
}


def published(model, inputs, date):
    if model in ("gemini-3.6-flash", "gemini-3.8-flash"):
        return (0.75, 3.75, 0.075) if date < "2027-01-01" else (1.5, 7.5, 0.15)
    if model in (
        "gemini-3.1-pro-preview",
        "gemini-3.1-pro-preview-customtools",
        "gemini-3-pro-preview",
    ):
        return (4, 18, 0.4) if inputs > 200000 else (2, 12, 0.2)
    if model == "gemini-2.5-pro":
        return (2.5, 15, 0.25) if inputs > 200000 else (1.25, 10, 0.125)
    return RATES.get(model)


def estimate(msg, custom):
    inputs, total = msg.get("inputTokens"), msg.get("tokens")
    if inputs is None or not total or inputs > total:
        return None
    requested = msg["model"]
    version = msg.get("version") or requested
    model = re.sub(r"-\d{3}$", "", version.removeprefix("models/"))
    date = msg.get("date", "")[:10]
    source = "Google"
    if model in REFERENCES:
        source = "Referencia para alias"
        model = REFERENCES[model]
    if model == "gemini-2.5-flash" and date >= "2026-12-01":
        model = "gemini-3.5-flash-lite"
    rates = published(model, inputs, date)
    if not rates and requested in custom:
        source = "Tarifa manual"
        model = requested
        a, b = custom[requested]
        rates = (a, b, a)
    if not rates:
        return None
    cached = min(inputs, max(0, msg.get("cached", 0)))
    output = total - inputs
    a, b, c = rates
    return {
        "model": model,
        "source": source,
        "rates": rates,
        "input": ((inputs - cached) * a + cached * c) / 1e6,
        "output": output * b / 1e6,
        "outputTokens": output,
        "cached": cached,
    }
