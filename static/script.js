// Fetch a 3-row sample from the backend and show it in a table.
// Expects GET /api/sample to return a list of row objects
// (or { "rows": [...] }), e.g. [{ "user_id": 1, "age_years": 40 }, ...].

const statusEl = document.getElementById("status");
const table = document.getElementById("sample");

async function loadSample() {
  try {
    const response = await fetch("/api/sample");
    if (response.status === 404) {
      statusEl.textContent = "The /api/sample route is not set up on the backend yet.";
      return;
    }
    const data = await response.json().catch(() => ({}));
    const rows = Array.isArray(data) ? data : data.rows;

    if (!response.ok || !Array.isArray(rows)) {
      statusEl.textContent = data.error || "Could not load sample rows.";
      return;
    }
    if (rows.length === 0) {
      statusEl.textContent = "No rows found.";
      return;
    }

    const columns = Object.keys(rows[0]);
    const headRow = table.tHead.insertRow();
    for (const col of columns) {
      const th = document.createElement("th");
      th.textContent = col;
      headRow.appendChild(th);
    }
    for (const row of rows.slice(0, 3)) {
      const tr = table.tBodies[0].insertRow();
      for (const col of columns) {
        tr.insertCell().textContent = row[col] ?? "";
      }
    }

    statusEl.hidden = true;
    table.hidden = false;
  } catch (error) {
    statusEl.textContent = "Could not reach the server.";
  }
}

loadSample();
