// Preview build only: answers /api/* in the browser with the same model and pool maths as the
// Flask backend (ported from model_v2.py and locked_core.py), so the demo runs without a server.
import DATA from "./preview-data.json";

const M = DATA.model;
const PEOPLE = DATA.people;
const SEED = DATA.seed;
const FEE = 0.15;
const POOL = 40;
const RANK = { light: 0, moderate: 1, strong: 2 };
const SUGGEST = {
  light: { cut: 0.1, stake: 500 },
  moderate: { cut: 0.2, stake: 1000 },
  strong: { cut: 0.2, stake: 2000 },
};
const ACTION = {
  light: "Light reminder and basic accountability",
  moderate: "Structured screen-time goal and notification",
  strong: "Stronger commitment intervention with a financial-stake recommendation",
};
const NAME = { light: "Light Users", moderate: "Moderate Users", strong: "Heavy Users" };

const r3 = (x) => Math.round(x * 1000) / 1000;
const r2 = (x) => Math.round(x * 100) / 100;

function unscaled(c) {
  return c.map((v, i) => v * M.scaler_scale[i] + M.scaler_mean[i]);
}

function classify(appMin, screenH, apps) {
  const x = [appMin, screenH, apps].map((v, i) => (v - M.scaler_mean[i]) / M.scaler_scale[i]);
  const d2 = M.centres.map((c) => c.reduce((s, v, i) => s + (x[i] - v) ** 2, 0));
  const logp = M.prior.map((p, i) => Math.log(p) - 1.5 * Math.log(M.sigma2[i]) - d2[i] / (2 * M.sigma2[i]));
  const top = Math.max(...logp);
  const w = logp.map((v) => Math.exp(v - top));
  const sum = w.reduce((a, b) => a + b, 0);
  const probs = w.map((v) => v / sum);
  const k = d2.indexOf(Math.min(...d2));
  const tier = M.tiers[k];
  const order = [0, 1, 2].sort((a, b) => probs[b] - probs[a]);
  const runnerUp = M.tiers[order[1]];
  const confidence = probs[k];
  let recommended = tier;
  if (confidence < M.confidence_floor && RANK[runnerUp] < RANK[tier]) recommended = runnerUp;

  const flags = [];
  if (screenH > 0 && appMin > M.ratio_limit * screenH * 60) {
    flags.push({
      code: "app_time_exceeds_screen_time",
      message: `${Math.round(appMin)} app minutes is more than your screen was on (${Math.round(screenH * 60)} minutes). Check both numbers.`,
    });
  }
  if (Math.sqrt(d2[k]) > M.distance_limit) {
    flags.push({
      code: "unusual_profile",
      message: "This combination doesn't look like any of the 490 real phone users we trained on. Double-check the numbers.",
    });
  }
  const probabilities = {};
  M.tiers.forEach((t, i) => {
    probabilities[t] = r3(probs[i]);
  });
  return {
    model_version: M.version,
    segment: NAME[tier],
    tier,
    action: ACTION[tier],
    confidence: r3(confidence),
    probabilities,
    runner_up: runnerUp,
    borderline: confidence < 0.9,
    recommended_tier: recommended,
    flags,
    needs_confirmation: flags.length > 0,
    segments: ["light", "moderate", "strong"].map((t) => {
      const [a, s, n] = unscaled(M.centres[M.tiers.indexOf(t)]);
      return {
        tier: t,
        name: NAME[t],
        profile: { app_minutes: Math.round(a), screen_hours: Math.round(s * 10) / 10, apps: Math.round(n) },
        selected: t === tier,
      };
    }),
  };
}

function roundQuarter(h) {
  return Math.max(0.5, Math.round(h * 4) / 4);
}

function suggest(tier, baseline) {
  const s = SUGGEST[tier];
  const limit = roundQuarter(baseline * (1 - s.cut));
  return {
    tier,
    baseline_hours: baseline,
    limit_hours: limit,
    cut: r3(1 - limit / baseline),
    stake_cents: s.stake,
    duration_days: 7,
  };
}

const weight = (stake, cut) => (stake / 100) * Math.max(cut, 0);

function poolSummary(stake, cut) {
  const total = PEOPLE.reduce((s, x) => s + x.stake, 0) + stake;
  const you = weight(stake, cut);
  const expForfeit = PEOPLE.reduce((s, x) => s + x.stake * (1 - x.p), 0);
  const expWeight = PEOPLE.reduce((s, x) => s + x.weight * x.p, 0) + you;
  return {
    participants: POOL,
    total_staked_cents: total,
    estimated_bonus_cents: expWeight ? Math.floor((expForfeit * (1 - FEE) * you) / expWeight) : 0,
    fee_rate: FEE,
  };
}

function settle(stake, won, cut) {
  const winners = PEOPLE.filter((x) => x.roll < x.p);
  const losers = PEOPLE.filter((x) => x.roll >= x.p);
  const forfeited = losers.reduce((s, x) => s + x.stake, 0) + (won ? 0 : stake);
  const fee = Math.round(forfeited * FEE);
  const toShare = forfeited - fee;
  const you = won ? weight(stake, cut) : 0;
  const total = winners.reduce((s, x) => s + x.weight, 0) + you;
  const share = won && total > 0 ? you / total : 0;
  const bonus = won ? Math.floor(toShare * share) : 0;
  return {
    participants: POOL,
    finishers: winners.length + (won ? 1 : 0),
    forfeiters: losers.length + (won ? 0 : 1),
    forfeited_cents: forfeited,
    fee_cents: fee,
    shared_cents: toShare,
    your_hours_cut: won ? r2(cut) : 0,
    your_share: Math.round(share * 10000) / 10000,
    bonus_cents: bonus,
    returned_cents: won ? stake : 0,
    payout_cents: won ? stake + bonus : 0,
  };
}

const quarter = (h) => Math.max(0, Math.round(h * 4) / 4);

function scenarios(baseline, limit, duration) {
  const under = [];
  for (let i = 0; i < duration; i += 1) {
    let h = quarter(limit - 0.25 * (1 + (i % 3)));
    if (h > limit) h = quarter(limit);
    under.push(h);
  }
  const failOn = Math.max(2, Math.floor((duration + 1) / 2));
  let over = Math.min(24, quarter(limit + 1));
  if (over <= limit) over = Math.min(24, quarter(limit + 0.25));
  const missed = [...under.slice(0, failOn - 1), over];
  const track = (hours, won) => {
    const avg = hours.reduce((a, b) => a + b, 0) / hours.length;
    const hoursCut = r2(baseline - avg);
    return {
      status: won ? "won" : "lost",
      days: hours.map((h, i) => ({ day: i + 1, screen_hours: h, passed: h <= limit })),
      hours_cut: hoursCut,
    };
  };
  return { success: track(under, true), failure: track(missed, false) };
}

// ---- storage: missions live in this browser only ----

const KEY = "locked-preview-missions";
let memory = [];
function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return memory;
  }
}
function store(list) {
  memory = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage unavailable: missions last for this visit
  }
}

function missionJson(m) {
  const planned = m.baseline_hours - m.limit_hours;
  const avg = m.days.length ? m.days.reduce((s, d) => s + d.screen_hours, 0) / m.days.length : null;
  const cut = avg === null ? planned : m.baseline_hours - avg;
  const out = {
    ...m,
    days_logged: m.days.length,
    streak: m.days.every((d) => d.passed) ? m.days.length : 0,
    planned_hours_cut: r2(planned),
    hours_cut: r2(cut),
    pool: poolSummary(m.stake_cents, Math.max(cut, planned)),
  };
  if (m.status !== "active") out.settlement = settle(m.stake_cents, m.status === "won", cut);
  return out;
}

const fail = (message, status = 400) => ({ status, body: { error: message } });
const ok = (body, status = 200) => ({ status, body });

function route(method, path, body) {
  const url = new URL(path, "http://x");
  const p = url.pathname;
  const list = load();

  if (method === "POST" && p === "/api/classify") {
    const a = Number(body.app_usage_minutes);
    const s = Number(body.screen_on_hours);
    const n = Number(body.apps_installed);
    if ([a, s, n].some((v) => Number.isNaN(v))) return fail("Enter a number for each habit.");
    if (s < 0 || s > 24) return fail("Screen-on time must be between 0 and 24 hours.");
    if (n < 0 || n > 500) return fail("Apps installed must be between 0 and 500.");
    const r = classify(a, s, n);
    r.suggestion = s > 0 ? suggest(r.recommended_tier, s) : null;
    return ok(r);
  }
  if (method === "GET" && p === "/api/pool") {
    return ok(poolSummary(Number(url.searchParams.get("stake_cents")), Number(url.searchParams.get("hours_cut"))));
  }
  if (method === "POST" && p === "/api/missions") {
    if (list.some((m) => m.status === "active")) return fail("You already have a mission running. Finish it first.", 409);
    const m = {
      id: (list.reduce((x, y) => Math.max(x, y.id), 0) || 0) + 1,
      created_at: new Date().toISOString(),
      tier: body.tier,
      baseline_hours: Number(body.baseline_hours),
      limit_hours: Number(body.limit_hours),
      stake_cents: Number(body.stake_cents),
      duration_days: Number(body.duration_days),
      status: "active",
      days: [],
    };
    store([...list, m]);
    return ok(missionJson(m), 201);
  }
  if (method === "GET" && p === "/api/missions/current") {
    const m = list[list.length - 1];
    return ok(m ? missionJson(m) : null);
  }
  let match = p.match(/^\/api\/missions\/(\d+)\/scenarios$/);
  if (method === "GET" && match) {
    const m = list.find((x) => x.id === Number(match[1]));
    if (!m) return fail("Mission not found.", 404);
    const t = scenarios(m.baseline_hours, m.limit_hours, m.duration_days);
    return ok(t);
  }
  match = p.match(/^\/api\/missions\/(\d+)\/days$/);
  if (method === "POST" && match) {
    const m = list.find((x) => x.id === Number(match[1]));
    if (!m) return fail("Mission not found.", 404);
    if (m.status !== "active") return fail("This mission has already ended.", 409);
    const h = Number(body.screen_hours);
    const passed = h <= m.limit_hours;
    m.days.push({ day: m.days.length + 1, screen_hours: h, passed });
    if (!passed) m.status = "lost";
    else if (m.days.length >= m.duration_days) m.status = "won";
    store(list);
    return ok(missionJson(m));
  }
  match = p.match(/^\/api\/missions\/(\d+)$/);
  if (method === "DELETE" && match) {
    store(list.filter((x) => !(x.id === Number(match[1]) && x.status === "active")));
    return ok({ deleted: true });
  }
  if (method === "GET" && p === "/api/history") {
    const rows = [...list].reverse();
    const settled = rows.map((m) => ({ m, s: m.status !== "active" ? missionJson(m).settlement : null }));
    return ok({
      missions: settled.map(({ m, s }) => ({
        id: m.id,
        created_at: m.created_at,
        status: m.status,
        stake_cents: m.stake_cents,
        payout_cents: s ? s.payout_cents : null,
        bonus_cents: s ? s.bonus_cents : null,
        limit_hours: m.limit_hours,
        baseline_hours: m.baseline_hours,
        duration_days: m.duration_days,
      })),
      totals: {
        missions: rows.length,
        won: rows.filter((m) => m.status === "won").length,
        lost: rows.filter((m) => m.status === "lost").length,
        bonus_cents: settled.reduce((t, x) => t + (x.s ? x.s.bonus_cents : 0), 0),
        forfeited_cents: rows.filter((m) => m.status === "lost").reduce((t, m) => t + m.stake_cents, 0),
      },
    });
  }
  if (method === "DELETE" && p === "/api/demo") {
    store([]);
    return ok({ reset: true });
  }
  return fail("Not available in the preview.", 404);
}

export async function previewFetch(path, method, body) {
  await new Promise((r) => setTimeout(r, 120));
  return route(method, path, body || {});
}

// exposed for checking the port against the Python numbers
export const _check = { classify, poolSummary, settle, scenarios };
