// Locked frontend: send the three usage inputs to the backend model, show its segment + action.
// Backend contract:
//   POST /api/predict
//   body: { app_usage_time, screen_on_time, number_of_apps_installed }
//   200:  { success: true, cluster, segment, tier, action }
//   4xx/5xx: { success: false, error }

const form = document.getElementById("predict-form");
const button = document.getElementById("submit-btn");
const resultEl = document.getElementById("result");
const tierEl = document.getElementById("result-tier");
const segmentEl = document.getElementById("result-segment");
const actionEl = document.getElementById("result-action");
const errorEl = document.getElementById("error");

const FIELDS = ["app_usage_time", "screen_on_time", "number_of_apps_installed"];

function showError(message) {
  resultEl.hidden = true;
  errorEl.textContent = message;
  errorEl.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorEl.hidden = true;

  const body = {};
  for (const id of FIELDS) {
    const raw = document.getElementById(id).value.trim();
    const value = Number(raw);
    if (raw === "" || !Number.isFinite(value) || value < 0) {
      showError("Please fill in all three fields with numbers 0 or greater.");
      return;
    }
    body[id] = value;
  }

  button.disabled = true;
  button.textContent = "Checking…";

  try {
    const response = await fetch("/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.success === false) {
      showError(data.error || "Something went wrong. Please try again.");
      return;
    }

    const tier = String(data.tier || "").toLowerCase();
    tierEl.textContent = tier ? `${tier} intervention` : `Cluster ${data.cluster}`;
    tierEl.className = `pill ${tier}`;
    segmentEl.textContent = data.segment;
    actionEl.textContent = data.action;

    // Replay the reveal animation each time.
    resultEl.hidden = true;
    void resultEl.offsetWidth;
    resultEl.hidden = false;
  } catch (error) {
    showError("Could not reach the server.");
  } finally {
    button.disabled = false;
    button.textContent = "Get Recommendation";
  }
});
