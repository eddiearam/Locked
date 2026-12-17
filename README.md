# Locked

Stake on less screen time. Earn it back, plus more. Locked puts money behind a daily screen-time limit: stake $1 to $50 for 7 or 14 days, stay under every day and get your stake back plus a share of what quitters forfeit. A k-means model trained on 700 real phone users places each person in a usage group and suggests a limit they can actually hit.

**Live app: [locked-production-f40d22e0.up.railway.app](https://locked-production-f40d22e0.up.railway.app/)**

![Locked](docs/screenshots/hero.png)

## Problem

People want their phone time back, and most fail to get it. The average US adult spends over five hours a day on their phone, 70% of under-30s say it's too much, and of the 45% of adults who tried to cut back last year, about one in four say it really worked. People already pay for help (Opal, an app blocker, makes over $5M a year), but a blocker can be tapped past, so the limit stays optional.

Commitment contracts fix the motivation problem: on stickK, goals with money at stake and a referee succeed 61% of the time, against 15% with neither. Locked applies that to screen time, with the referee automated.

| | Money at stake | Checked automatically | Built for screen time | Pays you for finishing |
|---|---|---|---|---|
| App blockers (Opal, one sec, Screen Time) | No | Yes | Yes | No |
| Commitment contracts (stickK, Beeminder) | Yes | Self-reported | No | No |
| Fitness bets (StepBet, DietBet) | Yes | Yes | No | Yes |
| **Locked** | **Yes** | **Yes** | **Yes** | **Yes** |

Sources: Harmony Healthcare IT (2025) for daily phone time; Pew Research Center, survey of 9,750 US adults (2026), for wanting to cut back; RevenueCat Sub Club interview with Opal's CEO (2026) for Opal's revenue; stickK commitment-contract data for success with and without stakes and referees.

## How it works

1. **Check your habits.** Two numbers from Settings › Screen Time: daily screen-on hours and apps installed. Model v2 places you in a Light, Moderate or Heavy group, shows its confidence, and flags numbers no real user produced instead of silently mis-sorting them. The app then shows what the habit costs: days a year on your phone, and the days a suggested limit wins back.
2. **Lock a stake.** Adjust the suggested limit in 15-minute steps, set a stake from $1 to $50 and a length of 7 or 14 days. Before you commit you see both outcomes: your stake back plus an estimated pool bonus, or the stake lost to the finishers. Cuts above 40% get a warning. Slide to lock, then confirm on an Apple Pay sheet (visual only in the demo).
3. **Stay under.** The Today ring shows screen time against your limit, with a streak and the live pool. In the demo, one tap plays a full good week or a slip-up, day by day.
4. **Settle.** Finish and the pool pays out by stake × hours cut, with green confetti and the full split shown. Go over once and the stake goes to that week's finishers.

| Welcome | Habit check | Mission | Apple Pay |
|---|---|---|---|
| ![](docs/screenshots/01-welcome.png) | ![](docs/screenshots/02-habits.png) | ![](docs/screenshots/03-mission.png) | ![](docs/screenshots/04-apple-pay.png) |
| **Today** | **Payout** | **Slip-up** | **History** |
| ![](docs/screenshots/05-today.png) | ![](docs/screenshots/06-payout.png) | ![](docs/screenshots/07-slip-up.png) | ![](docs/screenshots/08-history.png) |

## Data

| Source | Use | Size |
|---|---|---|
| [Mobile Device Usage and User Behavior Dataset](https://www.kaggle.com/datasets/valakhorasani/mobile-device-usage-and-user-behavior-dataset) (Kaggle) | Model features, simulated pool members | 700 users, one row each |
| App tables in PostgreSQL | Users, missions and logged days | Grows with use |

- Features used: `App_Usage_Time` (minutes/day), `Screen_On_Time` (hours/day), `Number_of_Apps_Installed`.
- `load_screentime.py` loads the CSV into a normalised schema (`operating_system`, `behavior_class`, `app_user`, `usage_observation`); `schema.sql` holds the agreed DDL. The app never writes to these tables.
- Split: 490 training users, 210 held out (`train_test_split`, `test_size=0.3`, `random_state=42`).

## Model

`model/fit_v2.py` fits the model and writes `model/v2_model.json` (read at serving time) and `model/v2_evaluation.json` (every number below). `model_v2.py` serves it.

**Segmentation.** `StandardScaler` then `KMeans(k=3, n_init=10, random_state=42)` on the three features. Segments are named by the centre's screen-on time, so labels never depend on cluster numbering: Light (2.3 h, 98 app min, 24 apps), Moderate (5.9 h, 316 min, 60 apps), Heavy (10.0 h, 540 min, 90 apps).

**Confidence.** Each segment is treated as an isotropic Gaussian in scaled space with one shared variance σ² (mean squared distance to the assigned centre ÷ 3) and equal priors. For a user at scaled position x with squared distance d²ₖ to centre k:

$$\log p_k = \log \pi_k - \tfrac{3}{2}\log\sigma^2 - \frac{d_k^2}{2\sigma^2}, \qquad P(k \mid x) = \frac{e^{\log p_k}}{\sum_j e^{\log p_j}}$$

With a shared σ² and equal priors the most probable segment is always the nearest centre, so v2 assigns every user exactly as v1 did and only adds the probability. The app shows "Strong match" at 95% and above.

**Input checks**, both learned from the training users:

- *Consistency:* app minutes above 1.5 × screen-on minutes (the training maximum is 1.30 ×).
- *Unusual profile:* distance to the nearest centre beyond the 99th training percentile (1.042 in scaled units).

**Gentler plan when unsure.** Below 60% confidence, Locked recommends the gentler of the two most likely segments.

**App minutes.** The habit check asks for only two numbers. App minutes are estimated by a linear fit on the same 490 training users, `-44.66 + 25.90 × screen hours + 3.53 × apps`, capped at 1.3 × screen-on minutes (`frontend/src/Habits.jsx`).

**Suggested plan** (`locked_core.suggest`): Light cut 10% with a $5 stake, Moderate 20% with $10, Heavy 20% with $20, limit rounded to 15 minutes, 7 days by default.

## Results

All on the 210 held-out users.

| Check | Result |
|---|---|
| Within-cluster sum of squares, one group → k = 3 | 560.36 → 83.64 (−85.1%) |
| Held-out group sizes | Light 82, Moderate 94, Heavy 34 |
| Users with confidence ≥ 90% | 97.1% (1.4% below the 60% floor) |
| Bootstrap stability (200 refits on resampled training users) | 99.24% mean agreement |
| Flip rate, confidence < 90% vs ≥ 90% | 21.1% vs 0.16% |
| Plan cost (Light 0.2, Moderate 0.5, Heavy 1.0): everyone Heavy / v1 / v2 | 210.0 / 97.4 / 97.1 |
| Stress test, one realistic typo per user: wrong segment v1 → v2 | 144 → 0 (186 flagged) |
| Stress test: pushed into the Heavy stake by a typo, v1 → v2 | 86 → 0 |
| False flags on correctly entered users | 4 of 210 |

The confidence check is what the stability numbers support: when the model says 90% or more, a refit on different data almost never changes the answer.

## Pool maths

`locked_core.py` holds the money rules as pure functions with no database access.

- A pool is everyone who joins in the same ISO week: 40 people, seeded by `year × 100 + week`.
- Weight per finisher: **w = stake in dollars × hours cut per day**, where hours cut = usual screen time − mean logged screen time.
- Forfeits F are the stakes of everyone who went over. Locked keeps a 15% fee on forfeits only, never on returned stakes.
- Each finisher receives their stake plus `floor((F − 0.15F) × w / Σ w_finishers)`.
- If nobody forfeits there is no bonus and everyone gets their stake back. Locked never pays out of its own pocket.

The estimated bonus shown before you lock uses expected values over the simulated pool, with your planned cut as the least you'll cut if you finish:

$$\hat{B} = \frac{0.85 \sum_j s_j (1 - p_j) \cdot w_{you}}{\sum_j w_j\, p_j + w_{you}}$$

The other 39 pool members are simulated: real phone profiles from the dataset, stakes drawn from {$5, $10, $20, $50} with weights 0.35/0.35/0.20/0.10, success probability by segment (0.88 / 0.77 / 0.60) adjusted by stake (−0.07 to +0.10, clipped to 0.2-0.97) and anchored to stickK's 125,000 commitment contracts, and target cuts from a triangular distribution (5-45%, mode 20%).

## Architecture

```mermaid
flowchart LR
  CSV[Kaggle CSV<br/>700 users] --> FIT[fit_v2.py<br/>scaler + k-means + confidence]
  FIT --> JSON[v2_model.json<br/>frozen]
  JSON --> API[Flask API<br/>app.py]
  CORE[locked_core.py<br/>pool and payout rules] --> API
  API <--> PG[(PostgreSQL<br/>Railway)]
  API --> SPA[React app<br/>Vite build]
  SPA --> USER((Phone browser))
```

The model is frozen in production: `fit_v2.py` runs offline, and the API only reads `v2_model.json`, so serving is deterministic and costs microseconds per request. Retraining means re-running the fit and redeploying.

One Docker image builds the React app with Node 22, then serves it and the API from Python 3.12 under Gunicorn. Every push to `main` deploys to Railway.

### API

Each browser gets an anonymous UUID, sent as `X-Locked-User`. There are no accounts in the demo.

| Method | Path | Does |
|---|---|---|
| `POST` | `/api/classify` | Runs model v2 and returns the segment, probabilities, flags and suggested plan |
| `GET` | `/api/pool?stake_cents&hours_cut` | Pool preview and estimated bonus |
| `POST` | `/api/missions` | Creates a mission; at most one active per user |
| `GET` | `/api/missions/current` | The latest mission, with the pool and any settlement |
| `GET` | `/api/missions/:id/scenarios` | Demo tracks for this goal: a good week and a slip-up |
| `POST` | `/api/missions/:id/days` | Logs a day; settles the pool on the last day or the first day over |
| `DELETE` | `/api/missions/:id` | Drops an active demo mission |
| `GET` | `/api/history` | Every mission and the totals |
| `DELETE` | `/api/demo` | Clears this user's data for the next tester |
| `GET` | `/api/model`, `/health` | Evaluation numbers and health check |

### Database

The app creates its own tables on first use and never touches the dataset tables.

| Table | Key columns | Constraints |
|---|---|---|
| `locked_user` | `user_id` UUID, last habit check, segment, confidence | |
| `mission` | limit, baseline, `stake_cents`, `duration_days`, `pool_seed`, status, settlement figures | stake $1-$50 in whole dollars; 7 or 14 days; one active mission per user (partial unique index) |
| `mission_day` | `(mission_id, day_no)`, `screen_hours`, `passed` | 0-24 hours; cascades with its mission |

### Frontend

React 19 and Vite, with no UI library. Plus Jakarta Sans and Inter are bundled through Fontsource. The look follows the pitch deck: white rounded cards, the logo's blue-to-violet gradient, green for wins and red for losses.

- **Slide to lock** is a pointer-captured drag with keyboard support (Enter or Space).
- **The Apple Pay sheet** is a portal-rendered visual. No payment is requested or linked.
- **The demo week** plays the scenario day by day (about 1.3 s each), posting each day to the API so the real settlement runs.
- **The win** fires a canvas confetti burst and a count-up of the payout. Both respect `prefers-reduced-motion`.
- **A preview build** (`VITE_PREVIEW=1`) swaps the network for an in-browser port of the model and pool maths, so the demo runs as a static page. It matches the Python results to the cent and is tree-shaken out of the production build.

## Limitations

- **Screen time is simulated in the demo.** The web app plays scripted weeks. Automatic verification needs the iOS build with Apple's Screen Time (DeviceActivity) frameworks.
- **No real money moves.** Stakes, holds and payouts are simulated, and the Apple Pay sheet is a picture of the flow.
- **Pool members are simulated.** Their profiles are real, but their stakes and outcomes are drawn from success rates anchored to stickK, not observed Locked users.
- **The model segments, it does not predict success.** Suggested cuts per segment are policy choices, not fitted outcomes.
- **Confidence saturates.** The three segments are well separated, so most users score near 100%. The probability is most useful at the boundaries, where the gentler-plan rule applies.
- **The dataset is small and public.** 700 users from Kaggle, not checked against real Screen Time exports.

## How to run

Requirements: Python 3.12, Node 22 and PostgreSQL.

```bash
# backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
echo "DATABASE_URL=postgresql://..." > .env      # never commit .env
python app.py                                    # http://localhost:8080

# frontend (second terminal)
cd frontend && npm install && npm run dev        # proxies /api to the backend

# production build, as Railway runs it
docker build -t locked . && docker run -p 5000:5000 -e DATABASE_URL=... locked

# static preview with the in-browser model (no server needed)
cd frontend && VITE_PREVIEW=1 npx vite build --base ./ --outDir ../preview

# refit the model and regenerate the evaluation numbers
pip install pandas scikit-learn && python model/fit_v2.py

# load the dataset into the normalised schema
python load_screentime.py
```

On Railway, the app service uses `DATABASE_URL=${{Postgres.DATABASE_URL}}`.

## Repository map

| Path | Contents |
|---|---|
| `app.py` | Flask API, table setup, mission lifecycle, settlement |
| `locked_core.py` | Pool, payout, suggestion and demo-week rules (pure functions) |
| `model_v2.py` | Serving: segment, confidence, input checks |
| `model/fit_v2.py` | Training and evaluation; writes `v2_model.json` and `v2_evaluation.json` |
| `model/slide/` | Model summary for the presentation |
| `data/locked_screentime_full.csv` | The 700-user dataset |
| `load_screentime.py`, `schema.sql` | Dataset schema and loader |
| `frontend/src/` | React app: `Habits`, `Setup` (slide to lock, Apple Pay sheet), `Today` (ring, demo week, payout), `History`, `Confetti`, `preview-api.js` |
| `docs/screenshots/` | The screenshots in this README |
| `Dockerfile` | Two-stage build: Vite, then Gunicorn |

## Team

Eddie Aram, Roxane Framroze, Hyeyun Kwon and Zainab Aamer.
