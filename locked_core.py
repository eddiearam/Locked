"""Locked's money and mission rules. Pure functions, no database, so the maths is testable.

Rules (all amounts in cents):
  - A mission is a daily screen-time limit held for 7 or 14 days, backed by a stake.
  - Stay under the limit every day: you get your stake back plus a share of the pool.
  - Go over on any day: your stake is forfeited into the pool.
  - The pool is the forfeited stakes. Locked keeps a 15% fee on forfeits only, never on returned stakes.
  - What's left is split between finishers by weight = stake x hours cut per day.
    Hours cut = your usual daily screen time minus your average logged screen time during
    the mission. Stake more, or cut more, and your share of the pool grows proportionally.
  - If nobody forfeits, there is no bonus: everyone just gets their stake back.

The other participants in a demo pool are simulated. Their phone profiles are real users from
the dataset; their stakes and outcomes are drawn using success rates anchored to stickK's
125,000 commitment contracts (~72-80% success with money on the line).
"""

import csv
import random
from pathlib import Path

import model_v2

FEE_RATE = 0.15
POOL_SIZE = 40  # you plus 39 others
STAKES = [500, 1000, 2000, 5000]
STAKE_WEIGHTS = [0.35, 0.35, 0.20, 0.10]
BASE_SUCCESS = {"light": 0.88, "moderate": 0.77, "strong": 0.60}
STAKE_ADJ = {500: -0.07, 1000: 0.0, 2000: 0.07, 5000: 0.10}
SUGGESTIONS = {
    "light": {"cut": 0.10, "stake": 500},
    "moderate": {"cut": 0.20, "stake": 1000},
    "strong": {"cut": 0.20, "stake": 2000},
}
BIG_CUT = 0.40

_CSV = Path(__file__).resolve().parent / "data" / "locked_screentime_full.csv"
with _CSV.open(newline="") as f:
    PROFILES = [
        (float(r["App_Usage_Time"]), float(r["Screen_On_Time"]), float(r["Number_of_Apps_Installed"]))
        for r in csv.DictReader(f)
    ]
PROFILE_TIERS = [model_v2.classify(*p)["tier"] for p in PROFILES]


def round_quarter(hours):
    return max(0.5, round(hours * 4) / 4)


def suggest(tier, baseline_hours):
    s = SUGGESTIONS[tier]
    limit = round_quarter(baseline_hours * (1 - s["cut"]))
    return {
        "tier": tier,
        "baseline_hours": baseline_hours,
        "limit_hours": limit,
        "cut": round(1 - limit / baseline_hours, 3) if baseline_hours else 0,
        "stake_cents": s["stake"],
        "duration_days": 7,
    }


def cut_warning(baseline_hours, limit_hours):
    if baseline_hours <= 0:
        return None
    cut = 1 - limit_hours / baseline_hours
    if cut > BIG_CUT:
        return (f"That's a {cut:.0%} cut. In our model, cuts above 40% fail far more often, "
                "especially for heavy users. A smaller first step is more likely to pay out.")
    return None


def weight(stake_cents, hours_cut):
    """Pool share weight: dollars staked x hours cut per day."""
    return (stake_cents / 100) * max(hours_cut, 0.0)


def cohort(seed):
    """The 39 other participants: real profiles, simulated stakes, cuts and chances."""
    rng = random.Random(seed)
    people = []
    for _ in range(POOL_SIZE - 1):
        i = rng.randrange(len(PROFILES))
        tier = PROFILE_TIERS[i]
        baseline = PROFILES[i][1]
        stake = rng.choices(STAKES, STAKE_WEIGHTS)[0]
        p = min(0.97, max(0.2, BASE_SUCCESS[tier] + STAKE_ADJ[stake]))
        target_cut = rng.triangular(0.05, 0.45, 0.20)
        beat_by = rng.uniform(0.0, 0.08)  # finishers usually come in a little under their limit
        hours_cut = round(baseline * min(target_cut + beat_by, 0.9), 2)
        people.append({"tier": tier, "stake": stake, "p": p, "roll": rng.random(),
                       "hours_cut": hours_cut, "weight": weight(stake, hours_cut)})
    return people


def pool_summary(seed, your_stake, your_hours_cut):
    """Pool preview. The estimate uses your planned cut, the least you'll cut if you finish."""
    people = cohort(seed)
    total = sum(x["stake"] for x in people) + your_stake
    you = weight(your_stake, your_hours_cut)
    exp_forfeit = sum(x["stake"] * (1 - x["p"]) for x in people)
    exp_winning_weight = sum(x["weight"] * x["p"] for x in people) + you
    est_bonus = int(exp_forfeit * (1 - FEE_RATE) * you / exp_winning_weight) if exp_winning_weight else 0
    return {
        "participants": POOL_SIZE,
        "total_staked_cents": total,
        "estimated_bonus_cents": est_bonus,
        "fee_rate": FEE_RATE,
        "mix": {t: sum(1 for x in people if x["tier"] == t) for t in ("light", "moderate", "strong")},
    }


def settle(seed, your_stake, you_won, your_hours_cut=0.0):
    """Split the pool by stake x hours cut. Others' outcomes come from their seeded rolls."""
    people = cohort(seed)
    others_won = [x for x in people if x["roll"] < x["p"]]
    others_lost = [x for x in people if x["roll"] >= x["p"]]

    forfeited = sum(x["stake"] for x in others_lost) + (0 if you_won else your_stake)
    fee = int(round(forfeited * FEE_RATE))
    to_share = forfeited - fee
    winning_stakes = sum(x["stake"] for x in others_won) + (your_stake if you_won else 0)
    you = weight(your_stake, your_hours_cut) if you_won else 0.0
    winning_weight = sum(x["weight"] for x in others_won) + you

    if you_won and winning_weight > 0:
        share = you / winning_weight
        bonus = int(to_share * share)
    else:
        share = 0.0
        bonus = 0

    return {
        "participants": POOL_SIZE,
        "finishers": len(others_won) + (1 if you_won else 0),
        "forfeiters": len(others_lost) + (0 if you_won else 1),
        "forfeited_cents": forfeited,
        "fee_cents": fee,
        "shared_cents": to_share,
        "winning_stakes_cents": winning_stakes,
        "winning_weight": round(winning_weight, 2),
        "your_weight": round(you, 2),
        "your_hours_cut": round(your_hours_cut, 2) if you_won else 0,
        "your_share": round(share, 4),
        "bonus_cents": bonus,
        "returned_cents": your_stake if you_won else 0,
        "payout_cents": (your_stake + bonus) if you_won else 0,
    }
