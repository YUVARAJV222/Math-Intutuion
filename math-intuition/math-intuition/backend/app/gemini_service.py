"""
Wraps the Gemini API. The whole trick of this project lives in the prompt
below: instead of asking "explain X", we force Gemini into a fixed structure
(headline / rote version / intuition / steps / visual spec) so the frontend
can always render the same "old way -> the why" layout, no matter what
equation or concept the user typed in.
"""
import json
import os
import re
from typing import Optional

import google.generativeai as genai

MODEL_NAME = os.environ.get("GEMINI_MODEL", "gemini-2.0-flash")

SYSTEM_INSTRUCTIONS = """You are the reasoning engine behind "Why, Not What" -
an app that turns memorized math/physics equations into visual intuition.

You will be given a short query naming an equation, formula, or concept
(e.g. "derivative of sin x", "F=ma", "quadratic formula", "why e^(i*pi)=-1").

Respond with STRICT JSON ONLY (no markdown fences, no commentary) matching
exactly this schema:

{
  "domain": "math" | "physics" | "other",
  "headline": "<one punchy sentence capturing the 'aha', not the equation itself>",
  "rote_version": "<1-2 sentences: what a student is usually told to memorize,
                    written the way a textbook states it flatly>",
  "intuition": "<3-6 sentences in plain, spoken language explaining WHY the
                 fact is true, using a concrete mental picture, motion, or
                 physical analogy. No jargon without immediately explaining it.
                 Write like you're explaining it to a curious friend on a
                 whiteboard, not writing a textbook proof.>",
  "step_by_step": [
      "<step 1: a short, concrete step in the reasoning, one idea per step>",
      "<step 2>",
      "... 3 to 6 steps total, each buildable into a sentence a student could say aloud"
  ],
  "visual": {
      "type": "unit_circle" | "graph_trace" | "vector_diagram" | "area_shape" | "matrix_transform" | "probability_dist" | "generic_diagram",
      "description": "<plain-text description of exactly what should be drawn
                       and how it animates or responds to interaction, written
                       so a frontend developer with no math background could
                       implement it>",
      "params": { "<any key numbers the drawing needs, e.g. function, domain, labels>": "..." }
  }
}

Rules:
- Prefer "unit_circle" for anything about sin/cos/tan/angles/rotation.
- Prefer "graph_trace" for anything about derivatives/slopes/rates of change of a plottable function.
- Prefer "vector_diagram" for forces, velocity, momentum, fields.
- Prefer "area_shape" for integrals, area, geometric proofs (non-probability).
- Prefer "matrix_transform" for anything about matrices, linear transformations,
  eigenvectors/eigenvalues, determinants, rotation/scaling matrices, or systems of
  linear equations. Params should include the matrix entries as "matrix": [[a,b],[c,d]]
  when the query names a specific matrix, or "generic" if it's a conceptual question.
- Prefer "probability_dist" for probability, expected value, distributions,
  Bayes' theorem, combinatorics, or statistics questions. Params should describe
  the shape ("uniform" | "normal" | "binomial" | "discrete_outcomes") and, if
  relevant, a "highlight_region" describing which part of the distribution matters
  to the answer (e.g. "area left of the mean", "P(A|B) overlap region").
- Use "generic_diagram" only if nothing else fits.
- Never say "just memorize" or "it can be shown that" - always give the actual reason.
- Keep the whole response under 220 words total excluding the visual params.
- Output valid JSON and nothing else.
"""


class GeminiError(Exception):
    pass


def _get_model():
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key or api_key == "your_gemini_api_key_here":
        raise GeminiError(
            "GEMINI_API_KEY is not set. Add it to backend/.env (see .env.example)."
        )
    genai.configure(api_key=api_key)
    return genai.GenerativeModel(
        model_name=MODEL_NAME,
        system_instruction=SYSTEM_INSTRUCTIONS,
    )


def _extract_json(text: str) -> dict:
    # Gemini sometimes wraps JSON in ```json fences despite instructions; strip them.
    cleaned = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
    return json.loads(cleaned)


def generate_explanation(query: str) -> dict:
    """
    Calls Gemini and returns a dict matching the schema described above.
    Raises GeminiError on any failure (missing key, bad JSON, API error).
    """
    model = _get_model()
    try:
        response = model.generate_content(
            f"Query: {query}",
            generation_config={
                "temperature": 0.6,
                "response_mime_type": "application/json",
            },
        )
    except Exception as exc:  # noqa: BLE001 - surface any SDK/network error clearly
        raise GeminiError(f"Gemini API call failed: {exc}") from exc

    try:
        data = _extract_json(response.text)
    except (json.JSONDecodeError, AttributeError) as exc:
        raise GeminiError(f"Gemini returned malformed JSON: {exc}") from exc

    required = {"domain", "headline", "rote_version", "intuition", "step_by_step", "visual"}
    if not required.issubset(data.keys()):
        raise GeminiError(f"Gemini response missing fields: {required - data.keys()}")

    return data
