"""Locked model v2 at serving time.

Same k-means segments as v1 (identical scaler and centres, fitted by model/fit_v2.py),
plus a confidence for each segment and checks that catch impossible or unusual inputs.
"""

import json
import math
from pathlib import Path

MODEL = json.loads((Path(__file__).resolve().parent / "model" / "v2_model.json").read_text())

MEAN = MODEL["scaler_mean"]
SCALE = MODEL["scaler_scale"]
CENTRES = MODEL["centres"]
TIERS = MODEL["tiers"]
SIGMA2 = MODEL["sigma2"]
PRIOR = MODEL["prior"]
RATIO_LIMIT = MODEL["ratio_limit"]
DIST_LIMIT = MODEL["distance_limit"]
CONF_FLOOR = MODEL["confidence_floor"]
RANK = {"light": 0, "moderate": 1, "strong": 2}

SEGMENT_TEXT = {
    "light": {
        "name": "Light Users",
        "action": "Light reminder and basic accountability",
    },
    "moderate": {
        "name": "Moderate Users",
        "action": "Structured screen-time goal and notification",
    },
    "strong": {
        "name": "Heavy Users",
        "action": "Stronger commitment intervention with a financial-stake recommendation",
    },
}


def _unscaled(centre):
    return [c * s + m for c, s, m in zip(centre, SCALE, MEAN)]


def _summary(tier):
    centre = CENTRES[TIERS.index(tier)]
    app_min, screen_h, apps = _unscaled(centre)
    return f"About {app_min:.0f} app minutes and {screen_h:.1f} screen-on hours a day, with {apps:.0f} apps installed."


def segment_profile(tier):
    app_min, screen_h, apps = _unscaled(CENTRES[TIERS.index(tier)])
    return {"app_minutes": round(app_min), "screen_hours": round(screen_h, 1), "apps": round(apps)}


def classify(app_minutes, screen_hours, apps_installed):
    x = [(v - m) / s for v, m, s in zip((app_minutes, screen_hours, apps_installed), MEAN, SCALE)]
    d2 = [sum((a - b) ** 2 for a, b in zip(x, c)) for c in CENTRES]
    logp = [math.log(p) - 1.5 * math.log(s2) - d / (2 * s2) for p, s2, d in zip(PRIOR, SIGMA2, d2)]
    top = max(logp)
    w = [math.exp(v - top) for v in logp]
    probs = [v / sum(w) for v in w]

    k = min(range(3), key=d2.__getitem__)  # nearest centre: the v1 rule
    tier = TIERS[k]
    order = sorted(range(3), key=lambda i: -probs[i])
    runner_up = TIERS[order[1]]
    confidence = probs[k]

    # below the floor, recommend the gentler of the two likely segments
    recommended = tier
    if confidence < CONF_FLOOR and RANK[runner_up] < RANK[tier]:
        recommended = runner_up

    flags = []
    if screen_hours > 0 and app_minutes > RATIO_LIMIT * screen_hours * 60:
        flags.append({
            "code": "app_time_exceeds_screen_time",
            "message": f"{app_minutes:.0f} app minutes is more than your screen was on ({screen_hours * 60:.0f} minutes). Check both numbers.",
        })
    if screen_hours == 0 and app_minutes > 0:
        flags.append({
            "code": "app_time_without_screen_time",
            "message": "App time without any screen-on time isn't possible. Check both numbers.",
        })
    if math.sqrt(d2[k]) > DIST_LIMIT:
        flags.append({
            "code": "unusual_profile",
            "message": "This combination doesn't look like any of the 490 real phone users we trained on. Double-check the numbers.",
        })

    text = SEGMENT_TEXT[tier]
    return {
        "model_version": MODEL["version"],
        "segment": text["name"],
        "tier": tier,
        "action": text["action"],
        "summary": _summary(tier),
        "cluster": k,
        "confidence": round(confidence, 3),
        "probabilities": {TIERS[i]: round(probs[i], 3) for i in range(3)},
        "runner_up": runner_up,
        "borderline": confidence < 0.9,
        "recommended_tier": recommended,
        "flags": flags,
        "needs_confirmation": bool(flags),
        "segments": [
            {
                "cluster": TIERS.index(t),
                "name": SEGMENT_TEXT[t]["name"],
                "tier": t,
                "action": SEGMENT_TEXT[t]["action"],
                "summary": _summary(t),
                "profile": segment_profile(t),
                "selected": t == tier,
            }
            for t in ("light", "moderate", "strong")
        ],
    }
