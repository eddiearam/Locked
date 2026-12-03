"""Locked: a screen-time form classified by the trained k-means model."""

import os
from pathlib import Path

import psycopg2
from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from psycopg2.extras import RealDictCursor

# Training StandardScaler and k=3 centers from fit_clusters.py
# (70/30 split, random_state=42, features in this order).
# Cluster 0 is Light, 1 is Heavy, 2 is Moderate.
SCALER_MEAN = (274.13673469387754, 5.3297959183673465, 51.24285714285714)
SCALER_SCALE = (180.58995067061545, 3.108049122215701, 27.41249901123238)
CLUSTER_CENTERS = (
    (-0.9738950052144438, -0.9594483709478726, -1.0074689421053535),
    (1.4710959890737862, 1.5114183809456139, 1.3973301979060087),
    (0.23074315589342972, 0.19092635868609453, 0.3115977583941982),
)
SEGMENTS = (
    {
        "cluster": 0,
        "name": "Light Users",
        "tier": "light",
        "action": "Light reminder and basic accountability",
        "summary": "About 98 app minutes, 2.3 screen hours, and 24 apps a day.",
    },
    {
        "cluster": 2,
        "name": "Moderate Users",
        "tier": "moderate",
        "action": "Structured screen-time goal and notification",
        "summary": "About 316 app minutes, 5.9 screen hours, and 60 apps a day.",
    },
    {
        "cluster": 1,
        "name": "Heavy Users",
        "tier": "strong",
        "action": "Stronger commitment intervention with a financial-stake recommendation",
        "summary": "About 540 app minutes, 10.0 screen hours, and 90 apps a day.",
    },
)

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "frontend" / "dist"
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
    return send_from_directory(DIST, "index.html")


@app.get("/assets/<path:filename>")
def frontend_assets(filename):
    return send_from_directory(DIST / "assets", filename)


@app.get("/health")
def health():
    return jsonify({"status": "ok"})


def classify_usage(app_minutes: float, screen_hours: float, apps_installed: float) -> dict:
    """Assign the nearest training center, the same rule as KMeans.predict."""
    values = (app_minutes, screen_hours, apps_installed)
    scaled = tuple((value - mean) / scale for value, mean, scale in zip(values, SCALER_MEAN, SCALER_SCALE))
    distances = [
        sum((point - center) ** 2 for point, center in zip(scaled, cluster))
        for cluster in CLUSTER_CENTERS
    ]
    cluster = min(range(len(distances)), key=distances.__getitem__)
    chosen = next(segment for segment in SEGMENTS if segment["cluster"] == cluster)
    return {
        "segment": chosen["name"],
        "tier": chosen["tier"],
        "action": chosen["action"],
        "summary": chosen["summary"],
        "cluster": cluster,
        "segments": [
            {**segment, "selected": segment["cluster"] == cluster}
            for segment in SEGMENTS
        ],
    }


@app.post("/api/classify")
def classify():
    payload = request.get_json(silent=True) or {}
    try:
        app_minutes = float(payload.get("app_usage_minutes"))
        screen_hours = float(payload.get("screen_on_hours"))
        apps_installed = float(payload.get("apps_installed"))
    except (TypeError, ValueError):
        return jsonify({"error": "Enter a number for each habit."}), 400

    if app_minutes < 0 or app_minutes > 1440:
        return jsonify({"error": "App usage must be between 0 and 1440 minutes."}), 400
    if screen_hours < 0 or screen_hours > 24:
        return jsonify({"error": "Screen-on time must be between 0 and 24 hours."}), 400
    if apps_installed < 0 or apps_installed > 500:
        return jsonify({"error": "Apps installed must be between 0 and 500."}), 400

    return jsonify(classify_usage(app_minutes, screen_hours, apps_installed))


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
    # 5000 is taken by macOS AirPlay, so the local debugger uses 8080.
    # Railway still injects PORT, which overrides this default.
    port = int(os.environ.get("PORT", 8080))
    app.run(host="0.0.0.0", port=port, debug=False)
