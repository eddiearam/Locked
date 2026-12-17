// Talks to the Flask backend. Each browser gets an anonymous demo id (no accounts in the demo).

const KEY = "locked-demo-user";

function makeId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
  );
}

let memoryId = null;
export function userId() {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = makeId();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    memoryId = memoryId || makeId();
    return memoryId;
  }
}

export function forgetUser() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // storage unavailable: nothing to clear
  }
  memoryId = null;
}

export async function api(path, { method = "GET", body } = {}) {
  if (import.meta.env.VITE_PREVIEW) {
    const { previewFetch } = await import("./preview-api.js");
    const r = await previewFetch(path, method, body);
    if (r.status >= 400) throw new Error(r.body.error);
    return r.body;
  }
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json", "X-Locked-User": userId() },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Can't reach Locked right now. Check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data;
}

export const dollars = (cents) =>
  `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;

export const exactDollars = (cents) => `$${(cents / 100).toFixed(2)}`;

export function hm(hours) {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export const TIER_NAMES = { light: "Light user", moderate: "Moderate user", strong: "Heavy user" };
