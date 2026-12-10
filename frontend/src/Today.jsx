import { useState } from "react";
import Ring from "./Ring.jsx";
import { api, dollars, exactDollars, hm } from "./api.js";

// Step three: live mission. Log each day; the last day (or any day over the limit) settles the pool.
export default function Today({ mission, onUpdated, onStart }) {
  if (!mission) {
    return (
      <section className="screen">
        <header className="screen-head">
          <h1>Today</h1>
        </header>
        <div className="card empty">
          <h2>No mission yet</h2>
          <p className="muted">
            Check your habits and Locked will suggest a screen-time limit and a stake that fit you.
          </p>
          <button className="btn primary" type="button" onClick={onStart}>
            Check my habits
          </button>
        </div>
      </section>
    );
  }
  if (mission.status !== "active") return <Settled mission={mission} onStart={onStart} />;
  return <Active mission={mission} onUpdated={onUpdated} />;
}

function Active({ mission, onUpdated }) {
  const limit = mission.limit_hours;
  const day = mission.days_logged + 1;
  const [hours, setHours] = useState(Math.max(0, Math.round((limit - 0.75) * 4) / 4));
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const over = hours > limit;

  async function log() {
    if (over && !confirming) {
      setConfirming(true);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const updated = await api(`/api/missions/${mission.id}/days`, {
        method: "POST",
        body: { screen_hours: hours },
      });
      setConfirming(false);
      onUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="screen">
      <header className="screen-head">
        <h1>Day {day} of {mission.duration_days}</h1>
        <p className="lede">Stay under {hm(limit)} today to keep your {dollars(mission.stake_cents)}.</p>
      </header>

      <div className="card hero">
        <Ring used={hours} limit={limit} />
        <label className="slider">
          <span className="sr-only">Today's screen time</span>
          <input
            type="range"
            min="0"
            max={Math.max(12, Math.ceil(mission.baseline_hours + 2))}
            step="0.25"
            value={hours}
            onChange={(e) => {
              setHours(Number(e.target.value));
              setConfirming(false);
            }}
          />
        </label>
        <button
          className={over ? "btn danger block" : "btn primary block"}
          type="button"
          onClick={log}
          disabled={busy}
        >
          {busy
            ? "Logging…"
            : confirming
              ? `Log it and forfeit ${dollars(mission.stake_cents)}`
              : `Log day ${day}`}
        </button>
        {confirming && (
          <p className="note warn-text" role="alert">
            {hm(hours)} is over your {hm(limit)} limit. Logging it ends the mission.
          </p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <p className="fineprint center">
          Demo: drag to set today's screen time. In the iPhone app, Screen Time reports it for you.
        </p>
      </div>

      <div className="widgets">
        <div className="card widget">
          <h2 className="card-title">Streak</h2>
          <span className="figure big">{mission.streak}</span>
          <span className="muted">of {mission.duration_days} days</span>
          <div className="days" aria-label={`${mission.streak} days kept so far`}>
            {Array.from({ length: mission.duration_days }, (_, i) => (
              <span
                key={i}
                className={i < mission.days_logged ? "pip done" : i === mission.days_logged ? "pip now" : "pip"}
              />
            ))}
          </div>
        </div>

        <div className="card widget">
          <h2 className="card-title">Your stake</h2>
          <span className="figure big">{dollars(mission.stake_cents)}</span>
          <span className="muted">locked until day {mission.duration_days}</span>
          <span className="lock-line">
            <LockGlyph /> Held, not spent
          </span>
        </div>

        <div className="card widget wide">
          <h2 className="card-title">This week's pool</h2>
          <div className="pool-stats">
            <div>
              <span className="figure">{mission.pool.participants}</span>
              <span className="muted">people</span>
            </div>
            <div>
              <span className="figure">{dollars(mission.pool.total_staked_cents)}</span>
              <span className="muted">staked</span>
            </div>
            <div>
              <span className="figure gain">+{exactDollars(mission.pool.estimated_bonus_cents)}</span>
              <span className="muted">likely bonus</span>
            </div>
          </div>
        </div>
      </div>

      {mission.days.length > 0 && (
        <div className="card">
          <h2 className="card-title">Logged so far</h2>
          <ul className="log">
            {mission.days.map((d) => (
              <li key={d.day}>
                <span>Day {d.day}</span>
                <span className="figure">{hm(d.screen_hours)}</span>
                <span className="good">Under by {hm(limit - d.screen_hours)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Settled({ mission, onStart }) {
  const s = mission.settlement;
  const won = mission.status === "won";
  const lastDay = mission.days[mission.days.length - 1];

  return (
    <section className="screen">
      <header className="screen-head">
        <h1>{won ? "Mission complete" : "Mission over"}</h1>
        <p className="lede">
          {won
            ? `You stayed under ${hm(mission.limit_hours)} all ${mission.duration_days} days.`
            : `Day ${lastDay.day}: ${hm(lastDay.screen_hours)}, over your ${hm(mission.limit_hours)} limit.`}
        </p>
      </header>

      <div className="card payout">
        <span className={won ? "figure huge gain" : "figure huge loss"}>
          {won ? exactDollars(s.payout_cents) : `−${dollars(mission.stake_cents)}`}
        </span>
        <span className="muted">
          {won ? "back to you" : "goes to this week's finishers"}
        </span>
        {won && (
          <dl className="breakdown">
            <div>
              <dt>Screen time cut</dt>
              <dd className="figure">{hm(s.your_hours_cut)} a day</dd>
            </div>
            <div>
              <dt>Your stake, returned</dt>
              <dd className="figure">{exactDollars(s.returned_cents)}</dd>
            </div>
            <div>
              <dt>Your share of the pool</dt>
              <dd className="figure gain">+{exactDollars(s.bonus_cents)}</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">How the pool split</h2>
        <ol className="split">
          <li>
            {s.forfeiters} of {s.participants} people went over their limit and forfeited{" "}
            <strong>{exactDollars(s.forfeited_cents)}</strong>.
          </li>
          <li>
            Locked kept 15% of the forfeits, <strong>{exactDollars(s.fee_cents)}</strong>. Returned
            stakes are never charged.
          </li>
          <li>
            The other <strong>{exactDollars(s.shared_cents)}</strong> was shared between the{" "}
            {s.finishers} finishers by stake times hours cut, so bigger stakes and bigger cuts
            earn more.
          </li>
          {won && (
            <li>
              You staked {dollars(mission.stake_cents)} and cut{" "}
              <strong>{hm(s.your_hours_cut)} a day</strong> on average. That was{" "}
              {(s.your_share * 100).toFixed(1)}% of the finishers' total, so you got{" "}
              <strong>{exactDollars(s.bonus_cents)}</strong>.
            </li>
          )}
        </ol>
        <p className="fineprint">The other people in demo pools are simulated.</p>
      </div>

      <button className="btn primary block" type="button" onClick={onStart}>
        Start a new mission
      </button>
    </section>
  );
}

function LockGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="10" width="16" height="11" rx="3" fill="currentColor" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}
