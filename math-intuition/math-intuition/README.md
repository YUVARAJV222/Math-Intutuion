# Why, Not What

Turns memorized equations ("the derivative of sin is cos") into visual,
intuitive explanations ("here's *why* — watch the point move around the
circle"). Type any equation or concept, and the app pulls a structured
explanation from Gemini, caches it in SQLite, and renders it with a visual.

## Architecture

```
math-intuition/
├── backend/
│   ├── app/
│   │   ├── main.py            FastAPI app + routes
│   │   ├── database.py        SQLite schema + queries (cache + history)
│   │   ├── gemini_service.py  Gemini API wrapper + the core prompt
│   │   └── schemas.py         Request/response models
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── index.html             Page structure
    ├── style.css              Chalkboard design system
    └── app.js                 Hero unit-circle demo + API calls + visual renderer
```

**Flow:** frontend sends a query → backend checks SQLite cache → if missed,
calls Gemini with a strict JSON schema (headline / rote version / intuition /
step-by-step / visual spec) → saves to SQLite → returns to frontend →
frontend renders "what you memorized" next to "why it's true," plus a
generated SVG visual and a step list.

The **hero demo** (unit circle showing d/dx sin(x) = cos(x)) is hand-built in
`app.js`, not generated — it's the fixed thesis example the whole app opens
with. Every other equation the user types goes through the Gemini pipeline.

## Setup

### 1. Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env
# edit .env and paste your key from https://aistudio.google.com/apikey

uvicorn app.main:app --reload --port 8000
```

This starts the API at `http://localhost:8000`. SQLite auto-creates itself
at `backend/data/intuition.db` on first request — no setup needed.

Check it's alive: `curl http://localhost:8000/api/health`

### 2. Frontend

No build step — it's plain HTML/CSS/JS.

```bash
cd frontend
python3 -m http.server 5500
```

Open `http://localhost:5500`. If your backend runs somewhere other than
`localhost:8000`, set it before `app.js` loads — either edit the inline
script tag in `index.html`, or open the browser console and run:
```js
window.API_BASE = "https://your-backend-url";
```

### 3. Try it

- Drag the slider on the hero demo — watch the gold "speed arrow" always
  match the height of a cosine wave.
- Type an equation in the search box, or click one of the example chips
  (quadratic formula, F = ma, e^(iπ) = -1, etc).
- Ask the same thing twice — the second time is instant, served from the
  SQLite cache instead of calling Gemini again.

## Extending it

- **New visual types:** add a case in `renderVisual()` in `app.js`, and tell
  Gemini about it in the `visual.type` enum inside
  `gemini_service.py`'s `SYSTEM_INSTRUCTIONS`.
- **Auth / multi-user history:** the `history` table already has a shape
  that's easy to add a `user_id` column to.
- **Swap Gemini models:** change `GEMINI_MODEL` in `.env` — any model that
  supports `response_mime_type: application/json` works.
- **Postgres instead of SQLite:** `database.py` is the only file that talks
  to the DB — the rest of the app doesn't know or care what's underneath.

## Notes

- The Gemini API key is never sent to the frontend — all calls happen
  server-side in `gemini_service.py`.
- If `GEMINI_API_KEY` is missing, `/api/explain` returns a clear 502 with
  instructions rather than failing silently.
- CORS is wide open (`allow_origins=["*"]`) for local development — restrict
  this to your actual frontend origin before deploying anywhere public.
