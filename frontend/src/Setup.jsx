import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, dollars, exactDollars, hm } from "./api.js";

const STAKE_MIN = 100;
const STAKE_MAX = 5000;
const STAKE_MARKS = [100, 1000, 2000, 3000, 4000, 5000];
const SNAP_CENTS = 50;

function stakeFromPointer(cents) {
  const raw = Math.min(STAKE_MAX, Math.max(STAKE_MIN, Number(cents)));
  const nearestMark = STAKE_MARKS.reduce((best, mark) =>
    Math.abs(mark - raw) < Math.abs(best - raw) ? mark : best
  );
  if (Math.abs(nearestMark - raw) <= SNAP_CENTS) return nearestMark;
  return Math.min(STAKE_MAX, Math.max(STAKE_MIN, Math.round(raw / 100) * 100));
}

// Step two: turn the model's suggestion into a mission the user commits money to.
export default function Setup({ result, onCreated, onBack }) {
  const s = result.suggestion;
  const baseline = s.baseline_hours;
  const [limit, setLimit] = useState(s.limit_hours);
  const [stake, setStake] = useState(s.stake_cents);
  const [days, setDays] = useState(7);
  const [pool, setPool] = useState(null);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);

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
  const stakeFill = ((stake - STAKE_MIN) / (STAKE_MAX - STAKE_MIN)) * 100;

  async function lockIn() {
    setError("");
    setPaying(true);
    try {
      const [mission] = await Promise.all([
        api("/api/missions", {
          method: "POST",
          body: {
            baseline_hours: baseline,
            limit_hours: limit,
            stake_cents: stake,
            duration_days: days,
            tier: result.recommended_tier,
          },
        }),
        new Promise((r) => setTimeout(r, reduced() ? 300 : 2300)),
      ]);
      onCreated(mission);
    } catch (err) {
      setPaying(false);
      setError(err.message);
    }
  }

  return (
    <section className="screen">
      <header className="screen-head">
        <button className="back" type="button" onClick={onBack}>
          Habits
        </button>
        <h1>Your mission</h1>
      </header>

      <div className="card">
        <span className="label">Daily limit</span>
        <div className="stepper">
          <button type="button" aria-label="15 minutes less" onClick={() => step(-0.25)} disabled={limit <= 0.5}>
            −
          </button>
          <div className="stepper-value">
            <span className="figure huge grad-text">{hm(limit)}</span>
            <span className="muted">down from {hm(baseline)}</span>
          </div>
          <button type="button" aria-label="15 minutes more" onClick={() => step(0.25)} disabled={limit >= baseline - 0.25}>
            +
          </button>
        </div>
        <div className="cut-line">
          {cut > 0.4 ? (
            <span className="chip warn">{Math.round(cut * 100)}% cut. Cuts over 40% usually fail</span>
          ) : (
            <span className="chip good">{Math.round(cut * 100)}% cut</span>
          )}
        </div>
      </div>

      <div className="card">
        <span className="label">Stake</span>
        <div className="stake-readout">
          <span className="figure huge">{dollars(stake)}</span>
        </div>
        <label className="stake-slider">
          <span className="sr-only">Stake</span>
          <input
            type="range"
            min={STAKE_MIN}
            max={STAKE_MAX}
            step="50"
            value={stake}
            aria-valuemin={STAKE_MIN / 100}
            aria-valuemax={STAKE_MAX / 100}
            aria-valuenow={stake / 100}
            aria-valuetext={dollars(stake)}
            style={{
              background: `linear-gradient(to right, #4f46e5 ${stakeFill}%, var(--track) ${stakeFill}%)`,
            }}
            onChange={(event) => setStake(stakeFromPointer(event.target.value))}
          />
        </label>
        <div className="stake-scale" aria-hidden="true">
          {STAKE_MARKS.map((amount) => (
            <span
              key={amount}
              className={amount === stake ? "mark on" : "mark"}
              style={{ "--mark": (amount - STAKE_MIN) / (STAKE_MAX - STAKE_MIN) }}
            >
              {dollars(amount)}
            </span>
          ))}
        </div>
        <div className="segmented" role="radiogroup" aria-label="Mission length" style={{ marginTop: 18 }}>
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

      <div className="outcomes">
        <div className="outcome win">
          <span>Finish</span>
          <span className="figure">
            {dollars(stake)} + {pool ? exactDollars(pool.estimated_bonus_cents) : "…"}
          </span>
          <span>back to you</span>
        </div>
        <div className="outcome lose">
          <span>Go over once</span>
          <span className="figure">−{dollars(stake)}</span>
          <span>to the finishers</span>
        </div>
      </div>
      {pool && (
        <p className="pool-line">
          This week's pool: {pool.participants} people, {dollars(pool.total_staked_cents)} staked
        </p>
      )}

      <SlideToLock label={`Slide to lock ${dollars(stake)}`} onDone={lockIn} disabled={paying} />
      {error && <p className="error center" role="alert">{error}</p>}

      {paying && <PaySheet amount={stake} />}
    </section>
  );
}

// The demo keeps the same pacing on every device, including phones with Reduce Motion on.
function reduced() {
  return false;
}

function LockGlyph({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="10" width="16" height="11" rx="3" fill="currentColor" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}

// Drag the thumb to the end to commit. Enter or Space on the thumb does the same.
function SlideToLock({ label, onDone, disabled }) {
  const track = useRef(null);
  const start = useRef(null);
  const [x, setX] = useState(0);
  const [snap, setSnap] = useState(false);

  function max() {
    const el = track.current;
    return el ? el.clientWidth - 52 - 14 : 0;
  }

  function down(e) {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = e.clientX - x;
    setSnap(false);
  }
  function move(e) {
    if (start.current === null) return;
    setX(Math.min(max(), Math.max(0, e.clientX - start.current)));
  }
  function up() {
    if (start.current === null) return;
    start.current = null;
    setSnap(true);
    if (x > max() * 0.82) {
      setX(max());
      onDone();
    } else {
      setX(0);
    }
  }

  useEffect(() => {
    if (!disabled) setX(0);
  }, [disabled]);

  const progress = max() ? x / max() : 0;

  return (
    <div className="slide" ref={track}>
      <span className="slide-fill" style={{ transform: `scaleX(${progress})` }} />
      <span className="slide-label" style={{ opacity: 1 - progress * 1.4 }}>
        <span>{label}</span>
      </span>
      <button
        type="button"
        className={snap ? "slide-thumb snap" : "slide-thumb"}
        style={{ transform: `translateX(${x}px)` }}
        aria-label={label}
        disabled={disabled}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSnap(true);
            setX(max());
            onDone();
          }
        }}
      >
        <LockGlyph />
      </button>
    </div>
  );
}

// A picture of the Apple Pay sheet for the demo. Nothing is charged or linked.
function PaySheet({ amount }) {
  const [stage, setStage] = useState("scan");
  useEffect(() => {
    const t = setTimeout(() => setStage("done"), reduced() ? 0 : 1200);
    return () => clearTimeout(t);
  }, []);

  return createPortal(
    <div className="sheet-scrim" role="dialog" aria-modal="true" aria-label="Confirm payment">
      <div className="sheet">
        <div className="sheet-head">
          <span className="pay-mark">Apple Pay</span>
          <span className="sheet-demo">Demo, no charge</span>
        </div>
        <div className="sheet-row">
          <span className="mini-card" aria-hidden="true" />
          <span className="v">Demo Card •••• 4242</span>
        </div>
        <div className="sheet-row">
          <span className="k">Pay</span>
          <span className="v">Locked</span>
        </div>
        <div className="sheet-total">
          <span className="muted small">Held until the mission ends</span>
          <span className="figure">{exactDollars(amount)}</span>
        </div>
        <div className="faceid" aria-live="polite">
          {stage === "scan" ? (
            <>
              <svg viewBox="0 0 60 60" aria-hidden="true">
                <g className="scan" fill="none" stroke="#4f46e5" strokeWidth="3" strokeLinecap="round">
                  <path d="M6 18V12a6 6 0 0 1 6-6h6M42 6h6a6 6 0 0 1 6 6v6M54 42v6a6 6 0 0 1-6 6h-6M18 54h-6a6 6 0 0 1-6-6v-6" />
                  <path d="M21 23v4M39 23v4M30 24v10h-3M23 40c4 4 10 4 14 0" />
                </g>
              </svg>
              Confirm with Face ID
            </>
          ) : (
            <>
              <svg viewBox="0 0 60 60" aria-hidden="true">
                <circle className="tick-ring" cx="30" cy="30" r="25" fill="none" stroke="#16a34a" strokeWidth="3.5" />
                <path className="tick" d="M19 31l7 7 15-16" fill="none" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Done
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
