"""Locked: the page loads three sample rows from Postgres."""

import os
from pathlib import Path

import psycopg2
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template
from psycopg2.extras import RealDictCursor

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

app = Flask(__name__)


def database_url() -> str:
    url = (os.environ.get("DATABASE_URL") or "").strip().strip("'").strip('"')
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return url


def get_connection():
    return psycopg2.connect(database_url())


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/health")
def health():
    return jsonify({"status": "ok"})


@app.get("/api/sample")
def sample():
    """Three rows the page renders: user id, operating system, and age."""
    try:
        conn = get_connection()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    SELECT user_id, os_id, age_years
                    FROM app_user
                    ORDER BY user_id
                    LIMIT 3
                    """
                )
                rows = cur.fetchall()
        finally:
            conn.close()
    except Exception:
        return jsonify({"error": "database error"}), 500

    return jsonify(rows)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
