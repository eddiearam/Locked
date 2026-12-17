import { useState } from "react";
import { api, hm, TIER_NAMES } from "./api.js";

// Fitted on the same 490 training users as model v2 (70/30 split, random_state 42).
// App minutes ≈ -44.66 + 25.90 × screen-on hours + 3.53 × apps installed.
const APP_MINUTES_INTERCEPT = -44.65836095056305;
const APP_MINUTES_PER_HOUR = 25.896624472806582;
const APP_MINUTES_PER_APP = 3.527737958205987;

function appMinutesFromHabits(screenHours, appsInstalled) {
  if (!(screenHours > 0)) return 0;
  const raw =
    APP_MINUTES_INTERCEPT +
    APP_MINUTES_PER_HOUR * screenHours +
    APP_MINUTES_PER_APP * appsInstalled;
  // Training users never exceeded about 1.3× their screen-on minutes.
  const cap = Math.min(1440, screenHours * 60 * 1.3);
  return Math.round(Math.min(cap, Math.max(0, raw)));
}

// Step one: sort the user with model v2, behind the same /api/classify endpoint v1 used.
export default function Habits({ saved, onSaved, onSetUp, hasActive }) {
  const [form, setForm] = useState(
    saved?.inputs || { screen_on_hours: "", apps_installed: "" }
  );
  const [result, setResult] = useState(saved?.result || null);
  const [accepted, setAccepted] = useState(Boolean(saved?.accepted));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const screenHours = Number(form.screen_on_hours);
      const appsInstalled = Number(form.apps_installed);
      const inputs = {
        ...form,
        app_usage_minutes: appMinutesFromHabits(screenHours, appsInstalled),
      };
      const body = {
        app_usage_minutes: inputs.app_usage_minutes,
        screen_on_hours: screenHours,
        apps_installed: appsInstalled,
      };
      const data = await api("/api/classify", { method: "POST", body });
      setForm(inputs);
      setResult(data);
      const ok = !data.needs_confirmation;
      setAccepted(ok);
      onSaved({ inputs, result: data, accepted: ok });
    } catch (err) {
      setResult(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function useAnyway() {
    setAccepted(true);
    onSaved({ inputs: form, result, accepted: true });
  }

  const showResult = result && (accepted || !result.needs_confirmation);
  const gentler = result && result.recommended_tier !== result.tier;
  const s = result?.suggestion;
  const yearDays = s ? Math.round((s.baseline_hours * 365) / 24) : 0;
  const backDays = s ? Math.round(((s.baseline_hours - s.limit_hours) * 365) / 24) : 0;
  const keptShare = s ? (s.limit_hours / s.baseline_hours) * 100 : 0;
  const confidence = result ? Math.round(result.confidence * 100) : 0;

  return (
    <section className="screen">
      <header className="screen-head">
        <h1>Your phone habits</h1>
        <p className="lede">From Settings, then Screen Time.</p>
      </header>

      <form className="card form" onSubmit={submit}>
        <label className="field">
          <span>
            <span className="field-name">Screen time</span>
            <span className="field-hint">Daily average, hours</span>
          </span>
          <input
            inputMode="decimal"
            type="number"
            min="0"
            max="24"
            step="0.1"
            placeholder="6.5"
            value={form.screen_on_hours}
            onChange={set("screen_on_hours")}
            required
          />
        </label>
        <label className="field">
          <span>
            <span className="field-name">Apps installed</span>
            <span className="field-hint">Rough count</span>
          </span>
          <input
            inputMode="numeric"
            type="number"
            min="0"
            max="500"
            step="1"
            placeholder="60"
            value={form.apps_installed}
            onChange={set("apps_installed")}
            required
          />
        </label>
        {!showResult && (
          <button className="btn primary block" type="submit" disabled={busy}>
            {busy ? "Checking…" : "Check my habits"}
          </button>
        )}
        {showResult && (
          <button className="link" type="submit" disabled={busy}>
            {busy ? "Checking…" : "Check again"}
          </button>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </form>

      {result?.needs_confirmation && !accepted && (
        <div className="card warn" role="alert">
          <h2>These numbers look off</h2>
          {result.flags.map((f) => (
            <p key={f.code}>{f.message}</p>
          ))}
          <div className="row">
            <button className="btn soft" type="button" onClick={() => document.querySelector(".form input")?.focus()}>
              Edit
            </button>
            <button className="btn primary" type="button" onClick={useAnyway}>
              They're right
            </button>
          </div>
        </div>
      )}

      {showResult && (
        <>
          <div className="card" aria-live="polite">
            <div className="result-top">
              <div>
                <span className="muted small">You're a</span>
                <h2 className={`tier-name tier-${result.tier}`}>{TIER_NAMES[result.tier]}</h2>
              </div>
              <div className="confidence">
                {confidence >= 95 ? (
                  <>
                    <span className="figure">Strong</span>
                    <span className="muted">match</span>
                  </>
                ) : (
                  <>
                    <span className="figure">{confidence}%</span>
                    <span className="muted">match</span>
                  </>
                )}
              </div>
            </div>
            <div className="meter" aria-hidden="true">
              {["light", "moderate", "strong"].map((t) => (
                <span
                  key={t}
                  className={`meter-seg tier-bg-${t}${t === result.tier ? " on" : ""}`}
                  style={{ flexGrow: Math.max(result.probabilities[t], 0.04) }}
                />
              ))}
            </div>
            <div className="meter-labels" aria-hidden="true">
              {["light", "moderate", "strong"].map((t) => (
                <span key={t} className={t === result.tier ? "on" : ""}>
                  {TIER_NAMES[t].replace(" user", "")}
                </span>
              ))}
            </div>
            {result.borderline && (
              <p className="note">
                Close to {TIER_NAMES[result.runner_up].toLowerCase()}s too.
                {gentler && " Starting you on the gentler plan."}
              </p>
            )}
            <p className="fineprint">Model v2, trained on 490 real phone users.</p>
          </div>

          {s && (
            <>
              <div className="cost">
                <p className="cost-pre">At {hm(s.baseline_hours)} a day, you'll spend</p>
                <p className="cost-days">{yearDays} days</p>
                <p className="cost-post">on your phone this year.</p>
              </div>

              <div className="card win-back">
                <div className="win-back-top">
                  <span className="muted">Cut to {hm(s.limit_hours)} a day</span>
                  <span className="figure gain">+{backDays} days</span>
                </div>
                <div className="bar" aria-hidden="true">
                  <span style={{ width: `${keptShare}%` }} />
                  <span style={{ width: `${100 - keptShare}%` }} />
                </div>
              </div>

              {hasActive ? (
                <p className="muted small center">You have a mission running. Finish it first.</p>
              ) : (
                <button className="btn primary block" type="button" onClick={() => onSetUp(result)}>
                  Win back {backDays} days
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
