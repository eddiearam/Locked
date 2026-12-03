import { useState } from "react";

export default function App() {
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");

    const form = event.currentTarget;
    const body = {
      app_usage_minutes: Number(form.app_usage_minutes.value),
      screen_on_hours: Number(form.screen_on_hours.value),
      apps_installed: Number(form.apps_installed.value),
    };

    try {
      const response = await fetch("/api/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setResult(null);
        setError(data.error || "Could not classify that habit.");
        return;
      }

      setResult(data);
    } catch {
      setResult(null);
      setError("Could not reach the server.");
    }
  }

  return (
    <main className="shell">
      <p className="eyebrow">Locked</p>
      <h1>Where does this habit land?</h1>

      <form id="habit-form" className="card" onSubmit={onSubmit}>
        <label>
          App usage
          <span>minutes per day</span>
          <input
            id="app_usage_minutes"
            name="app_usage_minutes"
            type="number"
            min="0"
            max="1440"
            step="1"
            required
          />
        </label>
        <label>
          Screen-on time
          <span>hours per day</span>
          <input
            id="screen_on_hours"
            name="screen_on_hours"
            type="number"
            min="0"
            max="24"
            step="0.1"
            required
          />
        </label>
        <label>
          Apps installed
          <span>count on the phone</span>
          <input
            id="apps_installed"
            name="apps_installed"
            type="number"
            min="0"
            max="500"
            step="1"
            required
          />
        </label>
        <button type="submit">Classify habit</button>
      </form>

      <p id="error" className="error" hidden={!error}>
        {error}
      </p>

      <section id="result" className="result" hidden={!result} aria-live="polite">
        <p className="result-kicker">Assigned segment</p>
        <h2 id="segment-name" data-tier={result?.tier || ""}>
          {result?.segment}
        </h2>
        <p id="segment-summary" className="summary">
          {result?.summary}
        </p>
        <p id="segment-action" className="action">
          {result?.action}
        </p>
        <div id="segment-list" className="segments">
          {result?.segments?.map((segment) => (
            <article
              key={segment.cluster}
              className={segment.selected ? "segment selected" : "segment"}
              data-tier={segment.tier}
            >
              <h3>{segment.name}</h3>
              <p>{segment.selected ? "This match" : segment.summary}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
