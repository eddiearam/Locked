# Locked

Put money on your screen time. Locked suggests a daily screen-time limit and a stake that fit how you use your phone. Stay under the limit every day and you get your stake back, plus a share of what quitters forfeit. The more you stake and the more hours you cut, the bigger your share. Go over on any day and your stake goes to the finishers.

This is the V2 demo: no real money moves, and daily screen time is entered with a slider. In the iOS app it comes from Apple's Screen Time frameworks.

## What a tester can do

1. **Check your habits.** Three numbers (screen time, app minutes, apps installed) go to model v2 at `POST /api/classify`. It sorts you into Light, Moderate or Heavy, shows how confident it is, and flags numbers that don't make sense instead of silently mis-sorting them.
2. **Set up a mission.** Locked suggests a limit and stake for your group. Change the limit (15-minute steps), stake ($5, $10, $20, $50) and length (7 or 14 days). You see this week's pool and a likely bonus before you commit. Cuts above 40% get a warning, because the model shows they mostly fail.
3. **Live the mission.** The Today ring fills as you drag today's screen time and turns red past your limit. Logging an over-limit day asks for confirmation, because it ends the mission.
4. **Settle.** Finish and see your payout: stake returned plus your pool share, with every step of the split shown. Fail and see where your stake went.
5. **History.** Every mission, bonuses earned and stakes forfeited. "Reset demo for the next tester" clears your data.

## Money rules (`locked_core.py`)

- Locked keeps 15% of forfeited stakes. Returned stakes are never charged.
- The rest is split between finishers by **stake x hours cut per day** (usual screen time minus average logged screen time). Stake more, or cut more, and your share grows proportionally.
- If nobody forfeits there is no bonus; everyone just gets their stake back.
- Everyone who joins in the same week shares one pool of 40. The 39 other people are simulated: real phone profiles from the dataset, with stakes and outcomes drawn from success rates anchored to stickK's 125,000 commitment contracts.

## Model v2 (`model_v2.py`, `model/fit_v2.py`)

Same k-means segments as v1 (same features, 70/30 split, `random_state=42`, k=3, identical centres), so every user lands in the same group v1 would put them in. v2 adds:

- **Confidence** for each group, from a shared-spread Gaussian around each centre.
- **Input checks** learned from the 490 training users: app minutes above 1.5x screen-on minutes (the training maximum is 1.30x), and profiles further from every centre than 99% of training users.
- **A gentler plan when unsure:** below 60% confidence, Locked recommends the gentler of the two likely groups.

Refit and regenerate the evaluation numbers with `python model/fit_v2.py`.

## Data

Postgres on Railway. The app creates its own tables on first use (`locked_user`, `mission`, `mission_day`) and never touches the V1 dataset tables loaded by `load_screentime.py`.

## Environment

```
DATABASE_URL
```

Locally, put Railway's public URL (`*.proxy.rlwy.net`) in `.env`. Never commit `.env`. On Railway, the app service uses `DATABASE_URL=${{Postgres.DATABASE_URL}}`.

## Run locally

Terminal 1, backend:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Terminal 2, frontend:

```bash
cd frontend && npm install && npm run dev
```

Open http://127.0.0.1:5173. Vite proxies `/api` to Flask on port 8080.

Checks: `/health` returns `{"status":"ok","model":"v2"}`, and `/api/model` returns the v2 evaluation.

## Deploy

Every push to `main` deploys to Railway. The Dockerfile builds the React app with Node, then serves it from Flask with gunicorn.
