# Locked

The page reads three rows from the Postgres database and shows them in a table.

**browser → Flask → PostgreSQL → JSON → table**

Open the page. It requests `GET /api/sample`. Flask reads `DATABASE_URL` and returns `user_id`, `os_id`, and `age_years` for the first three rows in `app_user`. The page never sees `DATABASE_URL`.

## Environment

Required:

```
DATABASE_URL
```

Locally, put Railway’s public URL (`*.proxy.rlwy.net`) in `.env`. Never commit `.env`. Never paste the URL into frontend JavaScript or into the Dockerfile.

On Railway, set the same variable name to the private address. In the app service (same project as Postgres):

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
```

If that reference stays as literal text, the app service is in a different project than Postgres.

## Run locally

Terminal 1 — backend:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Flask listens on http://127.0.0.1:8080.

Terminal 2 — frontend:

```bash
cd frontend && npm install && npm run dev
```

Then open http://127.0.0.1:5173. The Vite dev server proxies `/api` to Flask.

If the database is empty, load the CSV first:

```bash
python3 load_screentime.py
```

Checks:

- http://127.0.0.1:8080/health → `{"status":"ok"}`
- http://127.0.0.1:8080/api/sample → three `app_user` rows
- http://127.0.0.1:5173 shows the habit form; classifying a habit calls `/api/classify`

## Deploy (Railway)

`Dockerfile` installs `requirements.txt` and starts:

```
gunicorn app:app --bind 0.0.0.0:${PORT:-5000}
```

That listens on `0.0.0.0` and Railway’s `PORT`.

1. Confirm `git status` does not list `.env`.
2. In the existing Postgres project, add this repo as a service so Railway builds the Dockerfile. Do not create a separate project.
3. On that service, set `DATABASE_URL` to `${{Postgres.DATABASE_URL}}`.
4. Generate a domain under Settings → Networking.
