import json
import os

from dotenv import load_dotenv

load_dotenv()  # must run before any os.environ reads below

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from . import database
from .gemini_service import GeminiError, generate_explanation
from .schemas import ExplainRequest, ExplainResponse, HistoryItem, VisualSpec

app = FastAPI(
    title="Why, Not What API",
    description="Turns memorized equations into visual intuition, using Gemini + SQLite.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten this to your frontend's origin in production
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    database.init_db()


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/explain", response_model=ExplainResponse)
def explain(req: ExplainRequest):
    query = req.query.strip()
    if not query:
        raise HTTPException(400, "Query cannot be empty.")

    cached = None if req.force_refresh else database.get_cached_explanation(query)

    if cached:
        explanation_id = cached["id"]
        data = {
            "domain": cached["domain"],
            "headline": cached["headline"],
            "rote_version": cached["rote_version"],
            "intuition": cached["intuition"],
            "step_by_step": json.loads(cached["step_by_step"]),
            "visual": json.loads(cached["visual_spec"]),
        }
        from_cache = True
    else:
        try:
            data = generate_explanation(query)
        except GeminiError as exc:
            raise HTTPException(502, str(exc)) from exc

        explanation_id = database.save_explanation(
            query_raw=query,
            domain=data["domain"],
            headline=data["headline"],
            rote_version=data["rote_version"],
            intuition=data["intuition"],
            step_by_step_json=json.dumps(data["step_by_step"]),
            visual_spec_json=json.dumps(data["visual"]),
        )
        from_cache = False

    database.log_history(query, explanation_id)

    return ExplainResponse(
        id=explanation_id,
        query=query,
        domain=data["domain"],
        headline=data["headline"],
        rote_version=data["rote_version"],
        intuition=data["intuition"],
        step_by_step=data["step_by_step"],
        visual=VisualSpec(**data["visual"]),
        from_cache=from_cache,
    )


@app.get("/api/history", response_model=list[HistoryItem])
def history(limit: int = 12):
    rows = database.get_recent_history(limit)
    return [
        HistoryItem(
            id=r["id"],
            query_raw=r["query_raw"],
            headline=r["headline"],
            domain=r["domain"],
            explanation_id=r["explanation_id"],
            created_at=r["created_at"],
        )
        for r in rows
    ]


@app.get("/api/explanation/{explanation_id}", response_model=ExplainResponse)
def get_explanation(explanation_id: int):
    with database.get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM explanations WHERE id = ?", (explanation_id,)
        ).fetchone()
    if not row:
        raise HTTPException(404, "Explanation not found.")
    return ExplainResponse(
        id=row["id"],
        query=row["query_raw"],
        domain=row["domain"],
        headline=row["headline"],
        rote_version=row["rote_version"],
        intuition=row["intuition"],
        step_by_step=json.loads(row["step_by_step"]),
        visual=VisualSpec(**json.loads(row["visual_spec"])),
        from_cache=True,
    )
