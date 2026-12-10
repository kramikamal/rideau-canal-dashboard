(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const escape = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  // Show a UTC time from Cosmos DB in local time (example: 11:35 AM)
  const time = (iso) =>
    iso
      ? new Date(iso).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";
  const names = {
    "dows-lake": "Dow's Lake",
    "fifth-avenue": "Fifth Avenue",
    nac: "NAC",
  };
  // Chart colours taken from the dashboard palette (mint, gold, purple)
  const colors = {
    "dows-lake": "#a0d5bc",
    "fifth-avenue": "#ecc887",
    nac: "#b9b9ed",
  };
  let timer,
    requestNumber = 0,
    iceChart = null,
    tempChart = null;

  function statusPill(status) {
    const value = String(status || "").toLowerCase();
    const known = ["safe", "caution", "unsafe"].includes(value);
    return `<span class="pill ${known ? value : "inactive"}">${escape(known ? status.toUpperCase() : "NO DATA")}</span>`;
  }
  // Top-right badge and the message under the title
  function renderSystem(data) {
    const latest = data.locations.filter((loc) => loc.data);
    const badge = $("system-badge");
    if (latest.length === 0) {
      badge.className = "consumer-badge";
      $("system-label").textContent = "WAITING FOR DATA";
      $("system-message").textContent =
        "No 5-minute window in Cosmos DB yet. Start the simulator and the Stream Analytics job.";
      return;
    }
    const newest = latest.map((loc) => loc.data.windowEnd).sort().pop();
    badge.className = "consumer-badge receiving";
    $("system-label").textContent = "DATA RECEIVED";
    $("system-message").textContent =
      `Results read from Azure Cosmos DB. Latest 5-minute window ended at ${time(newest)}.`;
  }
  function renderKPIs(data) {
    const statuses = data.locations
      .filter((loc) => loc.data)
      .map((loc) => loc.data.safetyStatus);
    const count = (status) => statuses.filter((s) => s === status).length;
    const readings = data.locations.reduce(
      (sum, loc) => sum + (loc.data ? loc.data.readingCount : 0),
      0,
    );
    const newest = data.locations
      .filter((loc) => loc.data)
      .map((loc) => loc.data.windowEnd)
      .sort()
      .pop();
    for (const [id, value] of Object.entries({
      "kpi-overall": data.overallStatus,
      "kpi-safe": count("Safe"),
      "kpi-caution": count("Caution"),
      "kpi-unsafe": count("Unsafe"),
      "kpi-readings": readings,
      "kpi-window": time(newest),
    }))
      $(id).textContent = value ?? 0;
    // The overall card takes the colour of the overall status
    const overall = String(data.overallStatus || "").toLowerCase();
    $("kpi-overall-card").className =
      `kpi ${["safe", "caution", "unsafe"].includes(overall) ? overall : ""}`;
  }
  // One panel per location: status pill + table of the 5-minute values
  function renderLocations(locations) {
    $("location-cards").innerHTML = locations
      .map((loc) => {
        const d = loc.data;
        if (!d)
          return `<section class="panel"><div class="panel-heading"><h2>${escape(loc.name)}</h2>${statusPill("")}</div><p class="empty">Waiting for the first 5-minute window…</p></section>`;
        return `<section class="panel"><div class="panel-heading"><div><p class="eyebrow">LOCATION</p><h2>${escape(loc.name)}</h2></div>${statusPill(d.safetyStatus)}</div><p class="panel-note">Window ending at ${escape(time(d.windowEnd))} · ${escape(d.readingCount)} readings</p><table><thead><tr><th>Measure</th><th>Avg</th><th>Min</th><th>Max</th></tr></thead><tbody><tr><td>Ice thickness (cm)</td><td>${escape(d.avgIceThickness)}</td><td>${escape(d.minIceThickness)}</td><td>${escape(d.maxIceThickness)}</td></tr><tr><td>Surface temp (°C)</td><td>${escape(d.avgSurfaceTemperature)}</td><td>${escape(d.minSurfaceTemperature)}</td><td>${escape(d.maxSurfaceTemperature)}</td></tr><tr><td>Snow (cm)</td><td>—</td><td>—</td><td>${escape(d.maxSnowAccumulation)}</td></tr><tr><td>External temp (°C)</td><td>${escape(d.avgExternalTemperature)}</td><td>—</td><td>—</td></tr></tbody></table></section>`;
      })
      .join("");
  }
  function renderHistory(items) {
    // Newest first (the table scrolls inside its panel)
    const rows = [...items].reverse();
    $("history-count").textContent = `${rows.length} ROWS · LAST HOUR`;
    $("history-rows").innerHTML = rows.length
      ? rows
          .map(
            (d) =>
              `<tr><td>${escape(time(d.windowEnd))}</td><td>${escape(names[d.location] || d.location)}</td><td>${escape(d.avgIceThickness)}</td><td>${escape(d.avgSurfaceTemperature)}</td><td>${escape(d.maxSnowAccumulation)}</td><td>${escape(d.avgExternalTemperature)}</td><td>${escape(d.readingCount)}</td><td>${statusPill(d.safetyStatus)}</td></tr>`,
          )
          .join("")
      : '<tr><td colspan="8" class="empty">No 5-minute window in the last hour.</td></tr>';
  }
  // Line chart (one line per location), created once and then updated
  function renderChart(chart, canvasId, items, field) {
    const times = [...new Set(items.map((i) => i.windowEnd))].sort();
    const datasets = Object.keys(names).map((loc) => ({
      label: names[loc],
      data: times.map((t) => {
        const item = items.find((i) => i.location === loc && i.windowEnd === t);
        return item ? item[field] : null;
      }),
      borderColor: colors[loc],
      backgroundColor: colors[loc],
      borderWidth: 2,
      pointRadius: 2,
      tension: 0.3,
      spanGaps: true,
    }));
    const labels = times.map(time);
    if (chart) {
      chart.data.labels = labels;
      chart.data.datasets = datasets;
      chart.update();
      return chart;
    }
    return new Chart($(canvasId), {
      type: "line",
      data: { labels, datasets },
      options: {
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: "#99afb7", boxWidth: 10, font: { size: 10 } },
          },
        },
        scales: {
          x: { ticks: { color: "#99afb7", font: { size: 9 } }, grid: { color: "#2b3940" } },
          y: { ticks: { color: "#99afb7", font: { size: 9 } }, grid: { color: "#2b3940" } },
        },
      },
    });
  }
  async function refresh() {
    clearTimeout(timer);
    const request = ++requestNumber;
    try {
      const [latestResponse, historyResponse] = await Promise.all([
        fetch("/api/latest", { signal: AbortSignal.timeout(10000), cache: "no-store" }),
        fetch("/api/history?minutes=60", { signal: AbortSignal.timeout(10000), cache: "no-store" }),
      ]);
      if (!latestResponse.ok || !historyResponse.ok)
        throw new Error("Dashboard request failed");
      const latest = await latestResponse.json();
      const history = await historyResponse.json();
      if (request !== requestNumber) return;
      renderSystem(latest);
      renderKPIs(latest);
      renderLocations(latest.locations);
      iceChart = renderChart(iceChart, "ice-chart", history.items, "avgIceThickness");
      tempChart = renderChart(tempChart, "temp-chart", history.items, "avgSurfaceTemperature");
      renderHistory(history.items);
      $("stale-message").hidden = true;
      $("last-refresh").textContent =
        `Updated ${new Date().toLocaleTimeString()}`;
    } catch {
      if (request === requestNumber) $("stale-message").hidden = false;
    } finally {
      // Auto-refresh every 30 seconds
      if (request === requestNumber) timer = setTimeout(refresh, 30000);
    }
  }
  refresh();
})();
