"""Locked model v2: the v1 k-means segments, plus confidence and input validation.

v1 (fit_clusters.py): StandardScaler + KMeans(k=3, n_init=10, random_state=42) on a 70/30 split.
v2 keeps that fit unchanged, so the three segments, their centres and the held-out
fit numbers are identical. v2 adds what v1 lacked:

  1. Confidence: each segment is treated as a Gaussian around its centre, with the spread
     measured on the training users. A new user gets a probability for every segment.
  2. Input validation: numbers that no real user produced are flagged instead of being
     silently sorted. Two checks, both learned from the training users:
       - consistency: app minutes above 1.5x screen-on minutes (max seen in training: 1.30x)
       - unusual profile: distance to the nearest centre beyond the 99th training percentile
  3. Validation of the model itself: bootstrap stability of the segments on held-out users.

Writes model/v2_model.json (read by app.py) and model/v2_evaluation.json (the slide numbers).
Run: python model/fit_v2.py
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
FEATURES = ["App_Usage_Time", "Screen_On_Time", "Number_of_Apps_Installed"]
SEED = 42
RATIO_LIMIT = 1.5
CONFIDENCE_FLOOR = 0.60
COST = {"light": 0.20, "moderate": 0.50, "strong": 1.00}

df = pd.read_csv(ROOT / "data" / "locked_screentime_full.csv")
train, test = train_test_split(df, test_size=0.3, random_state=SEED)

# v1 fit, unchanged
scaler = StandardScaler().fit(train[FEATURES])
km = KMeans(n_clusters=3, n_init=10, random_state=SEED).fit(scaler.transform(train[FEATURES]))
centres = km.cluster_centers_

# name segments by screen-on time so the labels never depend on cluster numbering
order = np.argsort(centres[:, 1])
TIERS = {order[0]: "light", order[1]: "moderate", order[2]: "strong"}

X_tr = scaler.transform(train[FEATURES])
X_te = scaler.transform(test[FEATURES])

# per-segment spread from training users (isotropic Gaussian in scaled space)
d2_tr = ((X_tr[:, None, :] - centres[None, :, :]) ** 2).sum(axis=2)
lab_tr = km.labels_
# one shared spread and equal weights: the most likely segment is then always the nearest
# centre, so v2 assigns every user exactly as v1 does and only adds the confidence
sigma2_shared = float(d2_tr[np.arange(len(lab_tr)), lab_tr].mean() / 3)
sigma2 = np.full(3, sigma2_shared)
prior = np.full(3, 1 / 3)
dist_tr = np.sqrt(d2_tr.min(axis=1))
DIST_LIMIT = float(np.quantile(dist_tr, 0.99))


def probabilities(X):
    d2 = ((X[:, None, :] - centres[None, :, :]) ** 2).sum(axis=2)
    logp = np.log(prior) - 1.5 * np.log(sigma2) - d2 / (2 * sigma2)
    logp -= logp.max(axis=1, keepdims=True)
    p = np.exp(logp)
    return p / p.sum(axis=1, keepdims=True), np.sqrt(d2.min(axis=1))


# ---------------- evaluation on the same 210 held-out users ----------------
lab_te = km.predict(X_te)
wcss_base = float((X_te ** 2).sum())  # one group = training mean (the v1 deck baseline)
wcss_k3 = float(((X_te - centres[lab_te]) ** 2).sum())

p_te, dist_te = probabilities(X_te)
conf_te = p_te.max(axis=1)
assert (p_te.argmax(axis=1) == lab_te).all(), "v2 must assign the same segment as v1"


def tier_cost(labels):
    return float(sum(COST[TIERS[k]] for k in labels))


baseline_cost = len(test) * COST["strong"]
v1_cost = tier_cost(lab_te)

# v2 policy: below the confidence floor, recommend the gentler of the two likely segments
rank = {"light": 0, "moderate": 1, "strong": 2}
v2_labels = []
softened = 0
for p in p_te:
    top2 = np.argsort(p)[::-1][:2]
    k = top2[0]
    if p[k] < CONFIDENCE_FLOOR:
        gentler = min(top2, key=lambda c: rank[TIERS[c]])
        if gentler != k:
            softened += 1
        k = gentler
    v2_labels.append(k)
v2_cost = tier_cost(v2_labels)

# bootstrap stability: refit on resampled training users, check held-out assignments agree
rng = np.random.default_rng(SEED)
agree, low_conf_flip, high_conf_flip = [], [], []
for _ in range(200):
    idx = rng.integers(0, len(X_tr), len(X_tr))
    kb = KMeans(3, n_init=10, random_state=int(rng.integers(1e9))).fit(X_tr[idx])
    match = {j: int(np.argmin(((centres - c) ** 2).sum(axis=1))) for j, c in enumerate(kb.cluster_centers_)}
    lb = np.array([match[j] for j in kb.predict(X_te)])
    flip = lb != lab_te
    agree.append(1 - flip.mean())
    low_conf_flip.append(flip[conf_te < 0.9].mean() if (conf_te < 0.9).any() else 0)
    high_conf_flip.append(flip[conf_te >= 0.9].mean())

# stress test: the same 210 users with one realistic entry mistake each
mistakes = []
for i, row in enumerate(test[FEATURES].to_numpy()):
    a, s, n = row
    kind = i % 3
    if kind == 0:
        a = s            # app usage typed in hours instead of minutes
    elif kind == 1:
        n = n * 10       # extra zero on apps installed
    else:
        a = a * 10       # extra zero on app minutes
    mistakes.append((a, s, n, kind))
M = np.array([m[:3] for m in mistakes], dtype=float)
M_scaled = scaler.transform(pd.DataFrame(M, columns=FEATURES))
lab_bad = km.predict(M_scaled)
p_bad, dist_bad = probabilities(M_scaled)
ratio_bad = M[:, 0] / np.maximum(M[:, 1] * 60, 1)
flag_bad = (ratio_bad > RATIO_LIMIT) | (dist_bad > DIST_LIMIT)
wrong_v1 = lab_bad != lab_te
wrong_v2 = wrong_v1 & ~flag_bad
strong = [k for k, t in TIERS.items() if t == "strong"][0]
wrong_stake_v1 = int(((lab_bad == strong) & (lab_te != strong)).sum())
wrong_stake_v2 = int(((lab_bad == strong) & (lab_te != strong) & ~flag_bad).sum())

# false alarms on real, correctly entered users
p_clean_ratio = test["App_Usage_Time"] / (test["Screen_On_Time"] * 60)
false_flags = int(((p_clean_ratio > RATIO_LIMIT).to_numpy() | (dist_te > DIST_LIMIT)).sum())

ev = {
    "split": {"train": len(train), "test": len(test), "random_state": SEED},
    "fit": {"wcss_baseline_k1": round(wcss_base, 2), "wcss_k3": round(wcss_k3, 2),
            "reduction_pct": round(100 * (1 - wcss_k3 / wcss_base), 2),
            "same_assignments_as_v1": True},
    "counts_test": {TIERS[k]: int((lab_te == k).sum()) for k in range(3)},
    "confidence": {"median": round(float(np.median(conf_te)), 3),
                   "share_below_floor": round(float((conf_te < CONFIDENCE_FLOOR).mean()), 3),
                   "share_above_90": round(float((conf_te >= 0.9).mean()), 3)},
    "stability": {"mean_agreement": round(float(np.mean(agree)), 4),
                  "flip_rate_conf_below_90": round(float(np.mean(low_conf_flip)), 4),
                  "flip_rate_conf_90_plus": round(float(np.mean(high_conf_flip)), 4)},
    "cost": {"baseline_uniform_strong": round(baseline_cost, 2), "v1": round(v1_cost, 2),
             "v2": round(v2_cost, 2), "v2_softened_users": softened},
    "stress_test": {"users": len(M), "v1_wrong_segment": int(wrong_v1.sum()),
                    "v2_wrong_segment": int(wrong_v2.sum()), "v2_flagged": int(flag_bad.sum()),
                    "v1_wrong_stake_push": wrong_stake_v1, "v2_wrong_stake_push": wrong_stake_v2},
    "false_flags_on_clean_test_users": false_flags,
    "thresholds": {"ratio_limit": RATIO_LIMIT, "distance_limit_p99": round(DIST_LIMIT, 4),
                   "confidence_floor": CONFIDENCE_FLOOR},
}

model = {
    "version": "v2",
    "features": ["app_usage_minutes", "screen_on_hours", "apps_installed"],
    "scaler_mean": scaler.mean_.tolist(),
    "scaler_scale": scaler.scale_.tolist(),
    "centres": centres.tolist(),
    "tiers": [TIERS[k] for k in range(3)],
    "sigma2": sigma2.tolist(),
    "prior": prior.tolist(),
    "ratio_limit": RATIO_LIMIT,
    "distance_limit": DIST_LIMIT,
    "confidence_floor": CONFIDENCE_FLOOR,
}

(ROOT / "model" / "v2_model.json").write_text(json.dumps(model, indent=2))
(ROOT / "model" / "v2_evaluation.json").write_text(json.dumps(ev, indent=2))
print(json.dumps(ev, indent=2))
