import { useEffect, useRef, useState } from "react";
import Ring from "./Ring.jsx";
import Confetti from "./Confetti.jsx";
import { api, dollars, exactDollars, hm } from "./api.js";

const DAY_MS = 1250;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let justSettled = null;
// The demo keeps the same pacing on every device, including phones with Reduce Motion on.
const reduced = () => false;

// Step three: the live mission. In the demo one tap plays the week; the last day settles the pool.
export default function Today({ mission, onUpdated, onStart }) {
  if (!mission) {
    return (
      <section className="screen">
        <header className="screen-head">
          <h1>Today</h1>
        </header>
        <div className="card">
          <h2>No mission yet</h2>
          <p className="muted" style={{ margin: "0 0 16px" }}>
            Check your habits to get a limit and stake that fit you.
          </p>
          <button className="btn primary block" type="button" onClick={onStart}>
            Check my habits
          </button>
        </div>
      </section>
    );
  }
  if (mission.status !== "active") return <Settled mission={mission} onStart={onStart} />;
  return <Active key={mission.id} mission={mission} onUpdated={onUpdated} onStart={onStart} />;
}

function Active({ mission, onUpdated, onStart }) {
  const limit = mission.limit_hours;
  const [tracks, setTracks] = useState(null);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(null);
  const [shown, setShown] = useState({ day: mission.days_logged + 1, hours: 0 });
  const [days, setDays] = useState(mission.days);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    api(`/api/missions/${mission.id}/scenarios`)
      .then((data) => alive.current && setTracks(data))
      .catch((err) => alive.current && setError(err.message));
    return () => {
      alive.current = false;
    };
  }, [mission.id]);

  async function play(name) {
    setPlaying(name);
    window.scrollTo({ top: 0, behavior: "smooth" });
    setError("");
    const track = tracks[name].days;
    const pace = reduced() ? 150 : DAY_MS;
    let latest = mission;
    try {
      for (let i = mission.days_logged; i < track.length; i += 1) {
        const report = track[i];
        setShown({ day: report.day, hours: 0 });
        await wait(80);
        setShown({ day: report.day, hours: report.screen_hours });
        await wait(pace);
        if (!alive.current) return;
        latest = await api(`/api/missions/${mission.id}/days`, {
          method: "POST",
          body: { screen_hours: report.screen_hours },
        });
        setDays(latest.days);
        if (latest.status !== "active") break;
      }
      await wait(reduced() ? 0 : 450);
      justSettled = latest.id;
      if (alive.current) onUpdated(latest);
    } catch (err) {
      setError(err.message);
      setPlaying(null);
    }
  }

  async function changeGoal() {
    setBusy(true);
    try {
      await api(`/api/missions/${mission.id}`, { method: "DELETE" });
      onUpdated(null);
      onStart();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const over = shown.hours > limit;
  const failDay = tracks?.failure.days.length;

  return (
    <section className="screen">
      <header className="screen-head">
        <h1>
          Day {shown.day} <span className="muted">of {mission.duration_days}</span>
        </h1>
        <p className="lede">
          Stay under {hm(limit)} to keep your {dollars(mission.stake_cents)}.
        </p>
      </header>

      <div className="card hero">
        <Ring used={shown.hours} limit={limit} />
        <div className="play">
          {playing ? (
            <div className="playing" role="status">
              <span className="pulse" aria-hidden="true" />
              {over ? `Over on day ${shown.day}` : `Day ${shown.day}: under your limit`}
            </div>
          ) : (
            <>
              <div className="play-label">
                <span>Demo: play the week</span>
                <button className="link" type="button" onClick={changeGoal} disabled={busy}>
                  Change goal
                </button>
              </div>
              <div className="row">
                <button
                  className="btn primary"
                  type="button"
                  disabled={!tracks}
                  onClick={() => play("success")}
                >
                  Good week
                </button>
                <button
                  className="btn soft red"
                  type="button"
                  disabled={!tracks}
                  onClick={() => play("failure")}
                  aria-label={failDay ? `Slip-up on day ${failDay}` : "Slip-up"}
                >
                  Slip-up
                </button>
              </div>
            </>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      </div>

      <div className="widgets">
        <div className="card widget">
          <span className="label">Streak</span>
          <span className="figure big">{days.filter((d) => d.passed).length}</span>
          <span className="muted small">of {mission.duration_days} days</span>
          <div className="days" aria-hidden="true">
            {Array.from({ length: mission.duration_days }, (_, i) => {
              const d = days[i];
              const cls = d ? (d.passed ? "pip done" : "pip miss") : i === days.length ? "pip now" : "pip";
              return <span key={i} className={cls} />;
            })}
          </div>
        </div>

        <div className="card widget">
          <span className="label">Your stake</span>
          <span className="figure big">{dollars(mission.stake_cents)}</span>
          <span className="muted small">until day {mission.duration_days}</span>
          <span className="lock-line">
            <LockGlyph /> Held, not spent
          </span>
        </div>

        <div className="card navy widget wide">
          <span className="label">This week's pool</span>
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

      {days.length > 0 && (
        <div className="card">
          <span className="label">Logged</span>
          <ul className="log">
            {days.map((d) => (
              <li key={d.day}>
                <span>Day {d.day}</span>
                <span className="figure">{hm(d.screen_hours)}</span>
                {d.passed ? (
                  <span className="good">Under {hm(limit - d.screen_hours)}</span>
                ) : (
                  <span className="bad">Over {hm(d.screen_hours - limit)}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function useCountUp(target, run) {
  const [value, setValue] = useState(run ? 0 : target);
  useEffect(() => {
    if (!run || reduced()) {
      setValue(target);
      return undefined;
    }
    let frame;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 1100);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, run]);
  return value;
}

function Settled({ mission, onStart }) {
  const s = mission.settlement;
  const won = mission.status === "won";
  const lastDay = mission.days[mission.days.length - 1];
  const fresh = useRef(justSettled === mission.id);
  useEffect(() => {
    justSettled = null;
  }, []);
  const shown = useCountUp(won ? s.payout_cents : mission.stake_cents, fresh.current);

  return (
    <section className="screen">
      {won && fresh.current && <Confetti />}
      <header className="screen-head">
        <h1>{won ? "Mission complete" : "Mission over"}</h1>
        <p className="lede">
          {won
            ? `Under ${hm(mission.limit_hours)} all ${mission.duration_days} days.`
            : `Day ${lastDay.day}: ${hm(lastDay.screen_hours)}, over your ${hm(mission.limit_hours)} limit.`}
        </p>
      </header>

      <div className={won ? "card payout won" : "card payout lost"}>
        <span className={won ? "figure huge gain" : "figure huge loss"}>
          {won ? exactDollars(shown) : `−${dollars(shown)}`}
        </span>
        <span className="muted">{won ? "back to you" : `to this week's ${s.finishers} finishers`}</span>
        {won && (
          <dl className="breakdown">
            <div>
              <dt>Stake returned</dt>
              <dd>{exactDollars(s.returned_cents)}</dd>
            </div>
            <div>
              <dt>Pool share</dt>
              <dd className="gain">+{exactDollars(s.bonus_cents)}</dd>
            </div>
            <div>
              <dt>Screen time cut</dt>
              <dd>{hm(s.your_hours_cut)} a day</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="card">
        <span className="label">How the pool split</span>
        <div className="split">
          <div>
            <span className="figure loss">{exactDollars(s.forfeited_cents)}</span>
            <span className="muted">from {s.forfeiters} who went over</span>
          </div>
          <div>
            <span className="figure">{exactDollars(s.fee_cents)}</span>
            <span className="muted">Locked's 15%</span>
          </div>
          <div>
            <span className="figure gain">{exactDollars(s.shared_cents)}</span>
            <span className="muted">shared by {s.finishers} finishers</span>
          </div>
        </div>
        {won && (
          <p className="share-line">
            Your share: <strong>{(s.your_share * 100).toFixed(1)}%</strong>, set by your stake × hours cut.
          </p>
        )}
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
