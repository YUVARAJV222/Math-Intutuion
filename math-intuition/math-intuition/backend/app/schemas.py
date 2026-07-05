from pydantic import BaseModel, Field
from typing import List, Optional


class ExplainRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=300, examples=["derivative of sin(x)"])
    force_refresh: bool = False  # bypass cache and re-ask Gemini


class VisualSpec(BaseModel):
    type: str                     # e.g. "unit_circle", "graph_trace", "generic_diagram"
    description: str              # plain text description of what the visual shows
    params: dict = {}             # type-specific parameters the frontend can render


class ExplainResponse(BaseModel):
    id: int
    query: str
    domain: str
    headline: str
    rote_version: str
    intuition: str
    step_by_step: List[str]
    visual: VisualSpec
    from_cache: bool


class HistoryItem(BaseModel):
    id: int
    query_raw: str
    headline: Optional[str]
    domain: Optional[str]
    explanation_id: Optional[int]
    created_at: str
