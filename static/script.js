const form = document.getElementById("habit-form");
const errorEl = document.getElementById("error");
const resultEl = document.getElementById("result");
const nameEl = document.getElementById("segment-name");
const summaryEl = document.getElementById("segment-summary");
const actionEl = document.getElementById("segment-action");
const listEl = document.getElementById("segment-list");

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
  resultEl.hidden = true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorEl.hidden = true;

  const body = {
    app_usage_minutes: Number(document.getElementById("app_usage_minutes").value),
    screen_on_hours: Number(document.getElementById("screen_on_hours").value),
    apps_installed: Number(document.getElementById("apps_installed").value),
  };

  try {
    const response = await fetch("/api/classify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      showError(data.error || "Could not classify that habit.");
      return;
    }

    nameEl.textContent = data.segment;
    nameEl.dataset.tier = data.tier;
    summaryEl.textContent = data.summary;
    actionEl.textContent = data.action;
    listEl.replaceChildren();

    for (const segment of data.segments) {
      const card = document.createElement("article");
      card.className = segment.selected ? "segment selected" : "segment";
      card.dataset.tier = segment.tier;
      const title = document.createElement("h3");
      title.textContent = segment.name;
      const detail = document.createElement("p");
      detail.textContent = segment.selected ? "This match" : segment.summary;
      card.append(title, detail);
      listEl.append(card);
    }

    resultEl.hidden = false;
  } catch (error) {
    showError("Could not reach the server.");
  }
});
