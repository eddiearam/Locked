import { useEffect, useState } from "react";
import Habits from "./Habits.jsx";
import Setup from "./Setup.jsx";
import Today from "./Today.jsx";
import History from "./History.jsx";
import { api, forgetUser } from "./api.js";

const HABITS_KEY = "locked-habits";
const WELCOMED_KEY = "locked-welcomed";

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable: the app still works for this session
  }
}

export default function App() {
  const [welcomed, setWelcomed] = useState(() => Boolean(load(WELCOMED_KEY)));
  const [habits, setHabits] = useState(() => load(HABITS_KEY));
  const [mission, setMission] = useState(undefined);
  const [tab, setTab] = useState("today");
  const [setupFor, setSetupFor] = useState(null);
  const [error, setError] = useState("");
  const [booting, setBooting] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    if (!booting) return undefined;
    const timer = setTimeout(() => setBooting(false), 2800);
    return () => clearTimeout(timer);
  }, [booting]);

  useEffect(() => {
    api("/api/missions/current")
      .then((m) => {
        setMission(m);
        if (!m) setTab("habits");
      })
      .catch((e) => {
        setMission(null);
        setError(e.message);
      });
  }, []);

  function saveHabits(h) {
    setHabits(h);
    save(HABITS_KEY, h);
  }

  function startMission() {
    setSetupFor(null);
    if (habits?.accepted && habits.result?.suggestion) {
      setSetupFor(habits.result);
    }
    setTab("habits");
  }

  async function resetDemo() {
    try {
      await api("/api/demo", { method: "DELETE" });
    } catch {
      // still clear locally so the next tester starts fresh
    }
    forgetUser();
    try {
      localStorage.removeItem(HABITS_KEY);
      localStorage.removeItem(WELCOMED_KEY);
    } catch {
      // storage unavailable
    }
    window.location.reload();
  }

  if (!welcomed) {
    return (
      <>
        {booting && <Boot />}
        <Welcome
          onStart={() => {
            setWelcomed(true);
            save(WELCOMED_KEY, true);
          }}
        />
      </>
    );
  }

  const active = mission?.status === "active";

  return (
    <div className="app">
      {booting && <Boot />}
      <div className="topbar">
        <img src="/logo-64.png" alt="" width="28" height="28" />
        <span className="wordmark">Locked</span>
      </div>

      <main>
        {error && <p className="error banner" role="alert">{error}</p>}
        {mission === undefined ? (
          <p className="muted loading">Loading…</p>
        ) : tab === "today" ? (
          <Today mission={mission} onUpdated={setMission} onStart={startMission} />
        ) : tab === "habits" ? (
          setupFor ? (
            <Setup
              result={setupFor}
              onBack={() => setSetupFor(null)}
              onCreated={(m) => {
                setMission(m);
                setSetupFor(null);
                setTab("today");
              }}
            />
          ) : (
            <Habits saved={habits} onSaved={saveHabits} onSetUp={setSetupFor} hasActive={active} />
          )
        ) : (
          <History onReset={resetDemo} />
        )}
      </main>

      <nav className="tabbar" aria-label="Main">
        {[
          ["today", "Today", TodayIcon],
          ["habits", "Habits", HabitsIcon],
          ["history", "History", HistoryIcon],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            className={tab === key ? "tab on" : "tab"}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => {
              setTab(key);
              if (key !== "habits") setSetupFor(null);
            }}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function Boot() {
  return (
    <div className="boot" role="status" aria-live="polite" aria-label="Opening Locked">
      <div className="boot-stage">
        <svg className="boot-lock" viewBox="0 0 96 96" aria-hidden="true">
          <defs>
            <linearGradient id="boot-grad" x1="18" y1="12" x2="78" y2="88" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#60a5fa" />
              <stop offset="0.55" stopColor="#4f46e5" />
              <stop offset="1" stopColor="#7c3aed" />
            </linearGradient>
          </defs>
          <g className="boot-shackle">
            <path
              d="M34 44V32a14 14 0 0 1 28 0v12"
              fill="none"
              stroke="url(#boot-grad)"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </g>
          <rect className="boot-body" x="24" y="40" width="48" height="40" rx="12" fill="url(#boot-grad)" />
          <circle className="boot-hole" cx="48" cy="56" r="4.5" fill="#f3f4fa" />
          <rect className="boot-hole" x="46" y="56" width="4" height="8" rx="2" fill="#f3f4fa" />
        </svg>
        <img className="boot-mark" src="/logo-192.png" alt="" width="96" height="96" />
      </div>
      <p className="wordmark">Locked</p>
    </div>
  );
}

function Welcome({ onStart }) {
  return (
    <div className="welcome">
      <img className="welcome-logo" src="/logo-192.png" alt="Locked" width="112" height="112" />
      <h1>Put money on your screen time.</h1>
      <p className="lede">
        Blockers are easy to tap past. Locked gives your daily limit something real at stake.
      </p>
      <ol className="steps">
        <li>
          <strong>Check your habits.</strong>
          <span>Three numbers from Screen Time tell us what kind of user you are.</span>
        </li>
        <li>
          <strong>Stake on a daily limit.</strong>
          <span>We suggest a limit and stake that fit you. You choose.</span>
        </li>
        <li>
          <strong>Stay under, every day.</strong>
          <span>Finish and get your stake back, plus a share of what quitters forfeit. The more you cut, the bigger your share.</span>
        </li>
      </ol>
      <button className="btn primary block" type="button" onClick={onStart}>
        Get started
      </button>
      <p className="fineprint center">Demo version. No real money moves.</p>
    </div>
  );
}

function TodayIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}
function HabitsIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="12" width="4" height="8" rx="1.5" fill="currentColor" />
      <rect x="10" y="7" width="4" height="13" rx="1.5" fill="currentColor" />
      <rect x="16" y="4" width="4" height="16" rx="1.5" fill="currentColor" />
    </svg>
  );
}
function HistoryIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
