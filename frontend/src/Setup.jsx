import { useEffect, useState } from "react";
import { api, dollars, exactDollars, hm, TIER_NAMES } from "./api.js";

const STAKES = [500, 1000, 2000, 5000];

// Step two: turn the model's suggestion into a mission the user commits money to.
export default function Setup({ result, onCreated, onBack }) {
  const s = result.suggestion;
  const baseline = s.baseline_hours;
  const [limit, setLimit] = useState(s.limit_hours);
  const [stake, setStake] = useState(s.stake_cents);
  const [days, setDays] = useState(7);
  const [pool, setPool] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    api(`/api/pool?stake_cents=${stake}&hours_cut=${(baseline - limit).toFixed(2)}`)
      .then((p) => live && setPool(p))
      .catch(() => live && setPool(null));
    return () => {
      live = false;
    };
  }, [stake, limit, baseline]);

  const cut = 1 - limit / baseline;
  const step = (delta) => setLimit((l) => Math.min(baseline - 0.25, Math.max(0.5, l + delta)));

  async function lockIn() {
    setError("");
    setBusy(true);
    try {
      const mission = await api("/api/missions", {
        method: "POST",
        body: {
          baseline_hours: baseline,
          limit_hours: limit,
          stake_cents: stake,
          duration_days: days,
          tier: result.recommended_tier,
        },
      });
      onCreated(mission);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="screen">
      <header className="screen-head">
        <button className="back" type="button" onClick={onBack}>
          Your habits
        </button>
        <h1>Your mission</h1>
        <p className="lede">
          Suggested for a {TIER_NAMES[result.recommended_tier].toLowerCase()}. Change anything you
          like.
        </p>
      </header>

      <div className="card">
        <h2 className="card-title">Daily limit</h2>
        <div className="stepper">
          <button type="button" aria-label="15 minutes less" onClick={() => step(-0.25)} disabled={limit <= 0.5}>
            −
          </button>
          <div className="stepper-value">
            <span className="figure big">{hm(limit)}</span>
            <span className="muted">a day, down from {hm(baseline)}</span>
          </div>
          <button type="button" aria-label="15 minutes more" onClick={() => step(0.25)} disabled={limit >= baseline - 0.25}>
            +
          </button>
        </div>
        <p className={cut > 0.4 ? "note warn-text" : "note"}>
          {cut > 0.4
            ? `That's a ${Math.round(cut * 100)}% cut. In our model, cuts above 40% fail far more often. A smaller first step is more likely to pay out.`
            : `A ${Math.round(cut * 100)}% cut. Go over on any day and the mission ends.`}
        </p>
      </div>

      <div className="card">
        <h2 className="card-title">Stake</h2>
        <div className="chips" role="radiogroup" aria-label="Stake">
          {STAKES.map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={stake === v}
              className={stake === v ? "chip on" : "chip"}
              onClick={() => setStake(v)}
            >
              {dollars(v)}
            </button>
          ))}
        </div>
        <h2 className="card-title spaced">Length</h2>
        <div className="segmented" role="radiogroup" aria-label="Mission length">
          {[7, 14].map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={days === d}
              className={days === d ? "on" : ""}
              onClick={() => setDays(d)}
            >
              {d} days
            </button>
          ))}
        </div>
      </div>

      <div className="card pool">
        <h2 className="card-title">This week's pool</h2>
        {pool ? (
          <>
            <div className="pool-stats">
              <div>
                <span className="figure">{pool.participants}</span>
                <span className="muted">people</span>
              </div>
              <div>
                <span className="figure">{dollars(pool.total_staked_cents)}</span>
                <span className="muted">staked</span>
              </div>
              <div>
                <span className="figure gain">+{exactDollars(pool.estimated_bonus_cents)}</span>
                <span className="muted">likely bonus</span>
              </div>
            </div>
            <p className="note">
              Finish and you get your {dollars(stake)} back, plus a share of what others forfeit.
              Your share grows with your stake and with every hour you cut, so cutting{" "}
              {hm(baseline - limit)} a day earns more than cutting less. It depends on how many
              people quit, so it isn't guaranteed.
            </p>
          </>
        ) : (
          <p className="muted">Loading the pool…</p>
        )}
      </div>

      <button className="btn primary block" type="button" onClick={lockIn} disabled={busy}>
        {busy ? "Locking in…" : `Lock in ${dollars(stake)}`}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="fineprint center">Demo: no real money moves.</p>
    </section>
  );
}
