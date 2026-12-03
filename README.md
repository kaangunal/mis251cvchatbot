# Kaan Günal: CV with an AI résumé assistant

Homework project for MIS 251 (Information Technology Infrastructures). The page shows the CV on the left and a chat assistant on the right. The assistant answers questions about the CV through the Google Gemini API.

```
Browser (CV + chat UI)  ->  Python web service on Render  ->  Google Gemini API
                            (GEMINI_API_KEY is an environment variable here)
```

## Files

| Path | What it is |
| --- | --- |
| `main.py` | The web service (Starlette + Uvicorn): the page, `/api/cv`, `/api/chat`, `/healthz` |
| `data/cv.json` | All CV content, plus the assistant's greeting and suggested questions |
| `static/` | The page itself: `index.html`, `styles.css`, `app.js` |
| `render.yaml` | Render Blueprint: one free Python web service |
| `requirements.txt` | Python dependencies |
| `.env.example` | Template for a local `.env` file |

## Deploy to Render

1. Put these files in a GitHub repository. `main.py` must sit at the top level of the repository.
2. In the Render dashboard choose **New > Blueprint**, connect the repository, and paste your Gemini API key when asked for `GEMINI_API_KEY`.
3. Deploy, then open the `onrender.com` URL. `/healthz` should show `"assistant_configured": true`.

Without the Blueprint: **New > Web Service**, language Python 3, build command `pip install -r requirements.txt`, start command `uvicorn main:app --host 0.0.0.0 --port $PORT`, instance type Free, and an environment variable named `GEMINI_API_KEY`.

Free instances sleep when idle, so the first visit after a pause can take up to a minute.

## Run locally

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then put your Gemini key in .env
python main.py                   # http://localhost:8000
```

## Change the CV

Edit `data/cv.json`, commit and push. Render redeploys when the main branch changes.

- `phone` and `links` (for example `[{"label": "LinkedIn", "url": "https://..."}]`) appear next to the email once filled in.
- `projects` (for example `[{"name": "...", "description": "...", "year": "2026", "url": "https://..."}]`) adds a Projects section.
- `categories`, together with each role's `category`, sets the highlighter colours in the Experience section.
- `assistant` holds the chat greeting and the suggested questions.

The assistant reads the same file, so its answers follow the CV automatically.

## Settings

| Environment variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | yes | API key from Google AI Studio |
| `GEMINI_MODEL` | no | A Gemini model to try before the built-in list, for example `gemini-3.8-flash` |

## How the assistant works

- `/api/chat` sends the visitor's question, the recent conversation and the whole CV to Gemini, with instructions to answer only from the CV and to reply in the visitor's language.
- Models are tried in order, Flash-Lite first because the free tier gives it the largest daily quota. A model that is retired or out of quota is skipped for a while. If no known model name works, the service asks the API which models it offers.
- To protect the free quota: 800 characters per question, 20 questions per 10 minutes per visitor, 400 questions per day for the whole site.

## Security notes

- The API key exists only on the server. It is never sent to the browser and never written to the logs.
- `.env` is listed in `.gitignore`. Check that it is not in the GitHub repository.
- Answers from the model are shown as text, so they cannot inject HTML into the page.
- Revoke or rotate the API keys when the course is over.
