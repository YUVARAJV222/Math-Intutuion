"""
SQL database layer (SQLite) for the Math Intuition project.

Two tables:
- explanations: caches every "why" explanation Gemini ever generated for a
  query, so the same equation is never paid-for / regenerated twice.
- history: a log of every question asked, for the "recently explored" feed
  on the frontend.
"""
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from typing import Optional

DB_PATH = os.environ.get("DATABASE_PATH", "./data/intuition.db")


def _ensure_dir():
    d = os.path.dirname(DB_PATH)
    if d and not os.path.exists(d):
        os.makedirs(d, exist_ok=True)


@contextmanager
def get_conn():
    _ensure_dir()
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS explanations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                query_normalized TEXT NOT NULL UNIQUE,
                query_raw TEXT NOT NULL,
                domain TEXT NOT NULL,              -- 'math' | 'physics' | 'other'
                headline TEXT NOT NULL,             -- the "aha" one-liner
                rote_version TEXT NOT NULL,         -- "what you were told to memorize"
                intuition TEXT NOT NULL,            -- the plain-language "why"
                step_by_step TEXT NOT NULL,         -- JSON array of steps
                visual_spec TEXT NOT NULL,          -- JSON spec describing what to draw
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                query_raw TEXT NOT NULL,
                explanation_id INTEGER,
                created_at TEXT NOT NULL,
                FOREIGN KEY (explanation_id) REFERENCES explanations (id)
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_explanations_query ON explanations(query_normalized)"
        )


def normalize(query: str) -> str:
    return " ".join(query.strip().lower().split())


def get_cached_explanation(query: str) -> Optional[sqlite3.Row]:
    with get_conn() as conn:
        cur = conn.execute(
            "SELECT * FROM explanations WHERE query_normalized = ?",
            (normalize(query),),
        )
        return cur.fetchone()


def save_explanation(query_raw: str, domain: str, headline: str, rote_version: str,
                      intuition: str, step_by_step_json: str, visual_spec_json: str) -> int:
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO explanations
                (query_normalized, query_raw, domain, headline, rote_version,
                 intuition, step_by_step, visual_spec, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(query_normalized) DO UPDATE SET
                query_raw=excluded.query_raw,
                domain=excluded.domain,
                headline=excluded.headline,
                rote_version=excluded.rote_version,
                intuition=excluded.intuition,
                step_by_step=excluded.step_by_step,
                visual_spec=excluded.visual_spec
            """,
            (normalize(query_raw), query_raw, domain, headline, rote_version,
             intuition, step_by_step_json, visual_spec_json, datetime.utcnow().isoformat()),
        )
        # fetch the row id whether inserted or updated
        row = conn.execute(
            "SELECT id FROM explanations WHERE query_normalized = ?",
            (normalize(query_raw),),
        ).fetchone()
        return row["id"]


def log_history(query_raw: str, explanation_id: int):
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO history (query_raw, explanation_id, created_at) VALUES (?, ?, ?)",
            (query_raw, explanation_id, datetime.utcnow().isoformat()),
        )


def get_recent_history(limit: int = 12):
    with get_conn() as conn:
        cur = conn.execute(
            """
            SELECT h.id, h.query_raw, h.created_at, e.headline, e.domain, e.id as explanation_id
            FROM history h
            LEFT JOIN explanations e ON e.id = h.explanation_id
            ORDER BY h.id DESC
            LIMIT ?
            """,
            (limit,),
        )
        return cur.fetchall()
