import { useEffect, useState } from "react";
import { api, dollars, exactDollars, hm } from "./api.js";

// Every mission and where the money went.
export default function History({ onReset }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    api("/api/history").then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <section className="screen"><p className="error">{error}</p></section>;
  if (!data) return <section className="screen"><p className="muted">Loading…</p></section>;

  const t = data.totals;
  return (
    <section className="screen">
      <header className="screen-head">
        <h1>History</h1>
      </header>

      <div className="widgets">
        <div className="card widget">
          <span className="label">Missions kept</span>
          <span className="figure big">{t.won}</span>
          <span className="muted">of {t.missions}</span>
        </div>
        <div className="card widget">
          <span className="label">Pool bonuses</span>
          <span className="figure big gain">+{exactDollars(t.bonus_cents)}</span>
          <span className="muted">{exactDollars(t.forfeited_cents)} forfeited</span>
        </div>
      </div>

      {data.missions.length === 0 ? (
        <div className="card">
          <p className="muted">Your missions will show up here once you start one.</p>
        </div>
      ) : (
        <ul className="card history">
          {data.missions.map((m) => (
            <li key={m.id}>
              <div>
                <strong>Under {hm(m.limit_hours)} for {m.duration_days} days</strong>
                <span className="muted">
                  {new Date(m.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  {", "}
                  {dollars(m.stake_cents)} staked
                </span>
              </div>
              <span
                className={`status ${m.status}`}
              >
                {m.status === "won"
                  ? `+${exactDollars(m.bonus_cents)}`
                  : m.status === "lost"
                    ? `−${dollars(m.stake_cents)}`
                    : "In progress"}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="reset">
        {resetting ? (
          <>
            
            <div className="row">
              <button className="btn soft" type="button" onClick={() => setResetting(false)}>
                Keep everything
              </button>
              <button className="btn danger" type="button" onClick={onReset}>
                Reset demo
              </button>
            </div>
          </>
        ) : (
          <button className="link" type="button" onClick={() => setResetting(true)}>
            Reset demo for the next tester
          </button>
        )}
      </div>
    </section>
  );
}
