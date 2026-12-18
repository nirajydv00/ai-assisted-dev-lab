"use strict";

const CSV_URL = "./Class%20survey.csv";
const PAGE_SIZE = 10;
const MISSING = "__MISSING__";
const ALL_ANSWERS = "__ALL_ANSWERS__";
const FIELDS = {
  section: "Section",
  sleep: "Hours of sleep last night",
  drink: "Tea, coffee or neither",
  food: "Biryani, dosa or pizza, if you could only eat one forever?",
  language: "Favourite programming language",
  python: "How comfortable are you with python",
  ai: "Do you already use AI tools for coding?",
  git: "How familiar are you with Git",
  screen: "Daily screen time in hours",
  commute: "Commute to college in minutes",
  team: "Favourite IPL team",
  platform: "How do you listen to music?",
  singer: "Favourite singer",
  wrapped: "How many minutes did you listen to music in your most recent Wrapped (Spotify or YouTube Music) - optional",
};

const CATEGORY_LABELS = {
  [FIELDS.section]: "Survey section",
  [FIELDS.ai]: "AI coding usage",
  [FIELDS.language]: "Programming language",
  [FIELDS.python]: "Python comfort",
  [FIELDS.git]: "Git familiarity",
  [FIELDS.team]: "IPL team",
  [FIELDS.food]: "Food preference",
  [FIELDS.drink]: "Tea / coffee",
  [FIELDS.platform]: "Music platform",
  [FIELDS.singer]: "Favourite singer",
  [FIELDS.sleep]: "Sleep hours",
  [FIELDS.screen]: "Screen-time hours",
  [FIELDS.commute]: "Commute minutes",
  [FIELDS.wrapped]: "Wrapped minutes",
  "Favorite movie watched in 2026": "Favorite movie",
};

const PALETTE = ["#9474ff", "#5da7ff", "#45d6bd", "#ffbd67", "#ee7da9", "#8d9cff", "#74c7ed", "#b9a2ff"];
const state = {
  headers: [],
  rows: [],
  charts: new Map(),
  sortKey: null,
  sortDirection: 1,
  page: 1,
};

const $ = (selector) => document.querySelector(selector);
const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));
const clean = (value) => (value ?? "").trim();

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    if (row.some((value) => value !== "")) rows.push(row);
  }
  if (quoted) throw new Error("The survey CSV contains an unclosed quoted field.");
  if (!rows.length) throw new Error("The survey CSV is empty.");

  const headers = rows.shift().map((header) => header.replace(/^\uFEFF/, "").trim());
  if (headers.some((header) => !header)) throw new Error("The survey CSV contains an empty column header.");
  if (new Set(headers).size !== headers.length) throw new Error("The survey CSV contains duplicate column headers.");
  const records = rows.map((cells, index) => {
    if (cells.length !== headers.length) {
      throw new Error(`CSV record ${index + 2} has ${cells.length} cells; expected ${headers.length}.`);
    }
    return Object.fromEntries(headers.map((header, cellIndex) => [header, cells[cellIndex]]));
  });
  return { headers, records };
}

function numberValue(value) {
  const text = clean(value);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function mean(records, field) {
  const values = records.map((record) => numberValue(record[field])).filter((value) => value !== null);
  return values.length ? { value: values.reduce((total, value) => total + value, 0) / values.length, count: values.length } : null;
}

function correlation(records, first, second) {
  const pairs = records.map((record) => [numberValue(record[first]), numberValue(record[second])])
    .filter(([x, y]) => x !== null && y !== null);
  if (pairs.length < 2) return { value: null, count: pairs.length };
  const xMean = pairs.reduce((sum, pair) => sum + pair[0], 0) / pairs.length;
  const yMean = pairs.reduce((sum, pair) => sum + pair[1], 0) / pairs.length;
  const covariance = pairs.reduce((sum, pair) => sum + (pair[0] - xMean) * (pair[1] - yMean), 0);
  const xVariance = pairs.reduce((sum, pair) => sum + (pair[0] - xMean) ** 2, 0);
  const yVariance = pairs.reduce((sum, pair) => sum + (pair[1] - yMean) ** 2, 0);
  const denominator = Math.sqrt(xVariance * yVariance);
  return { value: denominator ? covariance / denominator : null, count: pairs.length };
}

function countBy(records, field, { includeMissing = false } = {}) {
  const counts = new Map();
  for (const record of records) {
    const answer = clean(record[field]);
    if (!answer && !includeMissing) continue;
    const label = answer || "Missing";
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return counts;
}

function sectionFilter() {
  return $("#section-filter").value;
}

function selectedCategory() {
  return $("#category-filter").value;
}

function selectedAnswer() {
  return $("#answer-filter").value;
}

function getFilteredRecords() {
  const section = sectionFilter();
  const category = selectedCategory();
  const answer = selectedAnswer();
  return state.rows.filter((record) => {
    if (section && record[FIELDS.section] !== section) return false;
    if (category && answer !== ALL_ANSWERS) {
      const value = clean(record[category]);
      if (answer === MISSING ? value !== "" : value !== answer) return false;
    }
    return true;
  });
}

function populateFilters() {
  const sections = [...new Set(state.rows.map((record) => clean(record[FIELDS.section])).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  $("#section-filter").innerHTML = '<option value="">All sections</option>' +
    sections.map((section) => `<option value="${esc(section)}">Section ${esc(section)}</option>`).join("");

  const categoryFilter = $("#category-filter");
  categoryFilter.innerHTML = '<option value="">All categories</option>' +
    state.headers.filter((header) => header !== "Timestamp")
      .map((header) => `<option value="${esc(header)}">${esc(CATEGORY_LABELS[header] || header)}</option>`).join("");
  refreshAnswerFilter();
}

function refreshAnswerFilter() {
  const category = selectedCategory();
  const answerFilter = $("#answer-filter");
  if (!category) {
    answerFilter.disabled = true;
    answerFilter.innerHTML = '<option value="">All answers</option>';
    return;
  }
  const answers = [...new Set(state.rows.map((record) => clean(record[category])).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  answerFilter.disabled = false;
  answerFilter.innerHTML = `<option value="${ALL_ANSWERS}">All answers</option>` +
    answers.map((answer) => `<option value="${esc(answer)}">${esc(answer)}</option>`).join("") +
    `<option value="${MISSING}">Missing / blank</option>`;
  answerFilter.value = ALL_ANSWERS;
}

function chartColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    text: styles.getPropertyValue("--muted").trim(),
    grid: styles.getPropertyValue("--line").trim(),
    tooltip: styles.getPropertyValue("--surface-raised").trim(),
    border: styles.getPropertyValue("--line-strong").trim(),
  };
}

function chartBaseOptions() {
  const colors = chartColors();
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 450, easing: "easeOutQuart" },
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: { color: colors.text, boxWidth: 7, boxHeight: 7, usePointStyle: true, pointStyle: "circle", padding: 15, font: { family: "DM Sans", size: 9 } },
      },
      tooltip: {
        backgroundColor: colors.tooltip,
        borderColor: colors.border,
        borderWidth: 1,
        titleColor: getComputedStyle(document.documentElement).getPropertyValue("--text").trim(),
        bodyColor: colors.text,
        padding: 10,
        cornerRadius: 8,
        displayColors: true,
      },
    },
  };
}

function registerChart(id, config) {
  if (typeof Chart === "undefined") throw new Error("Chart.js did not load. Check your internet connection and reload the dashboard.");
  state.charts.get(id)?.destroy();
  const canvas = document.getElementById(id);
  state.charts.set(id, new Chart(canvas, config));
}

function chartScaleOptions({ horizontal = false, beginAtZero = true, max } = {}) {
  const colors = chartColors();
  return {
    x: horizontal ? {
      beginAtZero,
      max,
      grid: { color: colors.grid },
      ticks: { color: colors.text, precision: 0, font: { family: "DM Sans", size: 9 } },
      border: { display: false },
    } : {
      grid: { display: false },
      ticks: { color: colors.text, font: { family: "DM Sans", size: 9 } },
      border: { display: false },
    },
    y: horizontal ? {
      grid: { display: false },
      ticks: { color: colors.text, font: { family: "DM Sans", size: 9 } },
      border: { display: false },
    } : {
      beginAtZero,
      max,
      grid: { color: colors.grid },
      ticks: { color: colors.text, precision: 0, font: { family: "DM Sans", size: 9 } },
      border: { display: false },
    },
  };
}

function drawDoughnut(id, entries) {
  const labels = entries.map(([label]) => label);
  const values = entries.map(([, count]) => count);
  registerChart(id, {
    type: "doughnut",
    data: { labels, datasets: [{ data: values, backgroundColor: labels.map((_, index) => PALETTE[index % PALETTE.length]), borderColor: getComputedStyle(document.documentElement).getPropertyValue("--surface").trim(), borderWidth: 3, hoverOffset: 6, borderRadius: 3 }] },
    options: {
      ...chartBaseOptions(),
      cutout: "68%",
      plugins: {
        ...chartBaseOptions().plugins,
        legend: { ...chartBaseOptions().plugins.legend, position: "bottom" },
        tooltip: { ...chartBaseOptions().plugins.tooltip, callbacks: { label: (context) => ` ${context.label}: ${context.raw}` } },
      },
    },
  });
}

function drawBars(id, labels, datasets, { horizontal = false, max, stacked = false } = {}) {
  const options = chartBaseOptions();
  registerChart(id, {
    type: "bar",
    data: {
      labels,
      datasets: datasets.map((dataset, index) => ({
        ...dataset,
        backgroundColor: dataset.backgroundColor || PALETTE[index % PALETTE.length],
        borderRadius: 5,
        borderSkipped: false,
        barPercentage: .74,
        categoryPercentage: .72,
        maxBarThickness: 26,
      })),
    },
    options: {
      ...options,
      indexAxis: horizontal ? "y" : "x",
      scales: { ...chartScaleOptions({ horizontal, max }), ...(stacked ? { x: { ...chartScaleOptions({ horizontal }).x, stacked: true }, y: { ...chartScaleOptions({ horizontal }).y, stacked: true } } : {}) },
      plugins: {
        ...options.plugins,
        legend: datasets.length > 1 ? options.plugins.legend : { display: false },
        tooltip: { ...options.plugins.tooltip, callbacks: { label: (context) => ` ${context.dataset.label ? `${context.dataset.label}: ` : ""}${context.raw}${id === "chart-rcb-sections" ? "%" : ""}` } },
      },
    },
  });
}

function updateCharts(records) {
  const aiCounts = countBy(records, FIELDS.ai, { includeMissing: true });
  drawDoughnut("chart-ai", ["Yes", "Sometimes", "No", "Missing"].map((label) => [label, aiCounts.get(label) || 0]));
  $("#ai-chart-badge").textContent = `${(aiCounts.get("Yes") || 0) + (aiCounts.get("Sometimes") || 0)} of ${records.length} use it`;
  $("#ai-chart-note").textContent = `${records.length} response${records.length === 1 ? "" : "s"} in the current view.`;

  const languageCounts = countBy(records, FIELDS.language);
  const commonLanguages = ["C", "C++", "Python", "Java"];
  const languageEntries = commonLanguages.map((label) => [label, languageCounts.get(label) || 0]);
  const groupedOther = [...languageCounts.entries()]
    .filter(([label]) => !commonLanguages.includes(label))
    .reduce((sum, [, count]) => sum + count, 0);
  const missingLanguages = records.filter((record) => !clean(record[FIELDS.language])).length;
  languageEntries.push(["Other / mixed", groupedOther], ["Missing", missingLanguages]);
  drawBars("chart-languages", languageEntries.map(([label]) => label), [{ data: languageEntries.map(([, count]) => count) }], { horizontal: true });

  const pythonScores = Array.from({ length: 5 }, (_, index) => records.filter((record) => numberValue(record[FIELDS.python]) === index + 1).length);
  const gitScores = Array.from({ length: 5 }, (_, index) => records.filter((record) => numberValue(record[FIELDS.git]) === index + 1).length);
  drawBars("chart-skills", ["1", "2", "3", "4", "5"], [
    { label: "Python", data: pythonScores, backgroundColor: "#9474ff" },
    { label: "Git", data: gitScores, backgroundColor: "#45d6bd" },
  ]);

  const foodCounts = countBy(records, FIELDS.food, { includeMissing: true });
  drawDoughnut("chart-food", ["Biryani", "Dosa", "Pizza", "Missing"].map((label) => [label, foodCounts.get(label) || 0]));
  const drinkCounts = countBy(records, FIELDS.drink, { includeMissing: true });
  drawDoughnut("chart-drinks", ["Chai", "Coffee", "Neither", "Missing"].map((label) => [label, drinkCounts.get(label) || 0]));

  const platforms = new Map();
  for (const record of records) {
    for (const platform of clean(record[FIELDS.platform]).split(";").map(clean).filter(Boolean)) {
      platforms.set(platform, (platforms.get(platform) || 0) + 1);
    }
  }
  const topPlatforms = [...platforms.entries()].sort((a, b) => b[1] - a[1]);
  drawBars("chart-platforms", topPlatforms.map(([label]) => label), [{ data: topPlatforms.map(([, count]) => count) }], { horizontal: true });

  const teamCounts = countBy(records, FIELDS.team);
  const knownTeams = ["RCB", "CSK", "Mumbai Indians"];
  const otherTeams = [...teamCounts.entries()].filter(([team]) => !knownTeams.includes(team)).reduce((sum, [, count]) => sum + count, 0);
  const missingTeams = records.filter((record) => !clean(record[FIELDS.team])).length;
  drawDoughnut("chart-teams", [
    ["RCB", teamCounts.get("RCB") || 0],
    ["CSK", teamCounts.get("CSK") || 0],
    ["Mumbai Indians", teamCounts.get("Mumbai Indians") || 0],
    ["Other teams", otherTeams],
    ["Missing", missingTeams],
  ]);

  const singers = [...countBy(records, FIELDS.singer).entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
  drawBars("chart-singers", singers.map(([name]) => name), [{ data: singers.map(([, count]) => count) }], { horizontal: true });

  const sections = [...new Set(records.map((record) => clean(record[FIELDS.section])).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const sectionGroups = sections.map((section) => records.filter((record) => record[FIELDS.section] === section));
  const rcbPercentages = sectionGroups.map((group) => group.length ? group.filter((record) => record[FIELDS.team] === "RCB").length / group.length * 100 : 0);
  drawBars("chart-rcb-sections", sections.map((section) => `Section ${section}`), [{ data: rcbPercentages }], { max: 100 });

  const screen = mean(records, FIELDS.screen);
  const sleep = mean(records, FIELDS.sleep);
  drawBars("chart-lifestyle", ["Screen time", "Sleep"], [{
    label: "Average hours",
    data: [screen?.value ?? 0, sleep?.value ?? 0],
    backgroundColor: ["#9474ff", "#45d6bd"],
  }], { max: Math.max(12, Math.ceil(Math.max(screen?.value || 0, sleep?.value || 0) / 2) * 2) });
  $("#lifestyle-counts").textContent = `Screen time: ${screen?.count ?? 0} numeric responses · Sleep: ${sleep?.count ?? 0} numeric responses.`;
}

function updateStatistics(records) {
  const aiYes = records.filter((record) => ["Yes", "Sometimes"].includes(clean(record[FIELDS.ai]))).length;
  const aiRate = records.length ? aiYes / records.length * 100 : null;
  const python = mean(records, FIELDS.python);
  const git = mean(records, FIELDS.git);
  const screen = mean(records, FIELDS.screen);
  const sleep = mean(records, FIELDS.sleep);
  const sections = new Set(records.map((record) => clean(record[FIELDS.section])).filter(Boolean));
  $("#stat-respondents").textContent = records.length.toLocaleString();
  $("#stat-sections").textContent = sections.size.toString();
  $("#stat-ai").textContent = aiRate === null ? "—" : `${aiRate.toFixed(1)}%`;
  $("#stat-ai-count").textContent = `${aiYes} / ${records.length}`;
  $("#ai-progress").style.width = `${aiRate ?? 0}%`;
  $("#stat-python").innerHTML = `${python ? python.value.toFixed(2) : "—"}<small>/ 5</small>`;
  $("#stat-git").innerHTML = `${git ? git.value.toFixed(2) : "—"}<small>/ 5</small>`;
  $("#python-progress").style.width = `${python ? python.value / 5 * 100 : 0}%`;
  $("#git-progress").style.width = `${git ? git.value / 5 * 100 : 0}%`;
  $("#stat-screen").innerHTML = `${screen ? screen.value.toFixed(2) : "—"}<small>h</small>`;
  $("#stat-screen-count").textContent = screen ? `Average · ${screen.count} numeric responses` : "Unavailable · no numeric responses";
  $("#stat-sleep").innerHTML = `${sleep ? sleep.value.toFixed(2) : "—"}<small>h</small>`;
  $("#stat-sleep-count").textContent = sleep ? `Average · ${sleep.count} numeric responses` : "Unavailable · no numeric responses";
  $("#overview-note").textContent = `${records.length} response${records.length === 1 ? "" : "s"} in current view`;
  const skillCorrelation = correlation(records, FIELDS.python, FIELDS.git);
  $("#corr-skills").textContent = skillCorrelation.value === null ? "—" : skillCorrelation.value.toFixed(2);
  const lifestyleCorrelation = correlation(records, FIELDS.screen, FIELDS.sleep);
  $("#corr-lifestyle").textContent = lifestyleCorrelation.value === null ? "—" : lifestyleCorrelation.value.toFixed(2);
  $("#corr-lifestyle-sample").textContent = `${lifestyleCorrelation.count} paired numeric responses`;

  const aiPercent = aiRate === null ? "unavailable" : `${aiRate.toFixed(1)}%`;
  $("#overview-ai-insight").textContent = `${aiYes} of ${records.length} respondents (${aiPercent}) use AI coding tools at least sometimes.`;
  $("#overview-skill-insight").textContent = `Python averages ${python ? python.value.toFixed(2) : "—"} / 5 and Git ${git ? git.value.toFixed(2) : "—"} / 5.`;
  const teams = [...countBy(records, FIELDS.team).entries()].sort((a, b) => b[1] - a[1]);
  $("#overview-rcb-insight").textContent = teams.length ? `${teams[0][0]} leads with ${teams[0][1]} response${teams[0][1] === 1 ? "" : "s"} in this view.` : "No team preferences are available in this view.";
}

function updateInsights(records) {
  const food = [...countBy(records, FIELDS.food).entries()].sort((a, b) => b[1] - a[1]);
  const team = [...countBy(records, FIELDS.team).entries()].sort((a, b) => b[1] - a[1]);
  const languageCounts = countBy(records, FIELDS.language);
  const platformCounts = new Map();
  for (const record of records) {
    for (const platform of clean(record[FIELDS.platform]).split(";").map(clean).filter(Boolean)) {
      platformCounts.set(platform, (platformCounts.get(platform) || 0) + 1);
    }
  }
  const platform = [...platformCounts.entries()].sort((a, b) => b[1] - a[1]);
  const python = mean(records, FIELDS.python);
  const git = mean(records, FIELDS.git);
  const cCount = languageCounts.get("C") || 0;
  const cppCount = languageCounts.get("C++") || 0;
  const cFamilyCount = cCount + cppCount;
  const cFamilyPercent = records.length ? (cFamilyCount / records.length * 100).toFixed(1) : "0.0";
  const insights = [
    { tag: "IPL FRONT-RUNNER", icon: "♜", title: team[0]?.[0] || "Unavailable", detail: team[0] ? `${team[0][1]} of ${records.length} selected responses named ${team[0][0]}.` : "No team answers in this filtered group." },
    { tag: "COMFORT FOOD", icon: "◈", title: food[0]?.[0] || "Unavailable", detail: food[0] ? `${food[0][1]} students chose it. Blank answers are counted separately in the chart.` : "No food answers in this filtered group." },
    { tag: "MUSIC LEADER", icon: "♫", title: platform[0]?.[0] || "Unavailable", detail: platform[0] ? `${platform[0][1]} mentions. Students could select multiple platforms.` : "No music platform answers in this filtered group." },
    { tag: "C + C++ COMBINED", icon: "</>", title: `${cFamilyCount} responses`, detail: `${cFamilyPercent}% chose C (${cCount}) or C++ (${cppCount}) in this view. Free-text variants remain visible in the chart.` },
    { tag: "SKILL CHECK-IN", icon: "↗", title: python && git ? `${python.value.toFixed(2)} / 5 · ${git.value.toFixed(2)} / 5` : "Unavailable", detail: "Average Python comfort and Git familiarity. These self-ratings point to room for growth." },
  ];
  $("#smart-insights-grid").innerHTML = insights.map((insight) => `
    <article class="smart-card">
      <div class="smart-card-top"><span>${esc(insight.tag)}</span><span class="smart-card-icon">${esc(insight.icon)}</span></div>
      <strong>${esc(insight.title)}</strong><p>${esc(insight.detail)}</p>
    </article>`).join("");
}

function findFlags(records) {
  const flags = {
    longCommutes: [],
    unusualSleep: [],
    unusualScreen: [],
    malformedWrapped: [],
    missing: new Map(),
    missingCells: 0,
  };
  records.forEach((record) => {
    const commute = numberValue(record[FIELDS.commute]);
    const sleep = numberValue(record[FIELDS.sleep]);
    const screen = numberValue(record[FIELDS.screen]);
    if (commute !== null && commute > 180) flags.longCommutes.push({ value: commute, row: record.__sourceRow, section: record[FIELDS.section] });
    if (sleep !== null && (sleep < 0 || sleep > 14)) flags.unusualSleep.push({ value: sleep, row: record.__sourceRow });
    if (screen !== null && (screen < 0 || screen > 18)) flags.unusualScreen.push({ value: screen, row: record.__sourceRow });
    if (clean(record[FIELDS.wrapped]) && numberValue(record[FIELDS.wrapped]) === null) flags.malformedWrapped.push({ value: record[FIELDS.wrapped], row: record.__sourceRow });
    for (const header of state.headers) {
      if (header !== "Timestamp" && !clean(record[header])) {
        flags.missingCells += 1;
        flags.missing.set(header, (flags.missing.get(header) || 0) + 1);
      }
    }
  });
  return flags;
}

function renderQuality(records) {
  const flags = findFlags(records);
  const flagCount = flags.longCommutes.length + flags.unusualSleep.length + flags.unusualScreen.length + flags.malformedWrapped.length;
  $("#quality-summary").textContent = `${flags.missingCells} blanks · ${flagCount} unusual values`;
  const missingFields = [...flags.missing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([field, count]) => `${CATEGORY_LABELS[field] || field}: ${count}`).join(" · ");
  const commuteText = flags.longCommutes.length
    ? flags.longCommutes.map((item) => `<strong>${esc(item.value)} min</strong> (CSV row ${item.row}, section ${esc(item.section)})`).join("; ")
    : "No commute values above 180 minutes in this view.";
  const extremeText = `Sleep &gt;14h: <strong>${flags.unusualSleep.length}</strong> · Screen time &gt;18h: <strong>${flags.unusualScreen.length}</strong>. Values remain included in averages when numeric.`;
  const wrappedText = flags.malformedWrapped.length
    ? `${flags.malformedWrapped.length} non-numeric entries, including ${flags.malformedWrapped.map((item) => `<strong>${esc(item.value)}</strong>`).join(", ")}.`
    : "No non-numeric entries in the optional listening-minutes field.";
  $("#quality-grid").innerHTML = `
    <div class="quality-item">
      <div class="quality-item-header"><span>!</span> Commute outliers</div>
      <p>${commuteText}</p>
      ${flags.longCommutes.length ? '<button class="quality-action" type="button" data-quality-search="830">Find the 830-minute entry →</button>' : ""}
    </div>
    <div class="quality-item">
      <div class="quality-item-header"><span>!</span> Unusual hour values</div>
      <p>${extremeText}</p>
    </div>
    <div class="quality-item">
      <div class="quality-item-header"><span>i</span> Missing &amp; inconsistent</div>
      <p><strong>${flags.missingCells}</strong> blank cells in this view. Most: ${esc(missingFields || "none")}.</p>
      <p class="quality-secondary">${wrappedText}</p>
    </div>`;
}

function getExplorerRecords() {
  const search = clean($("#table-search").value).toLocaleLowerCase();
  let records = getFilteredRecords();
  if (search) {
    records = records.filter((record) => state.headers.some((header) => clean(record[header]).toLocaleLowerCase().includes(search)));
  }
  if (state.sortKey) {
    records = [...records].sort((first, second) => {
      const firstText = clean(first[state.sortKey]);
      const secondText = clean(second[state.sortKey]);
      const firstNumber = numberValue(firstText);
      const secondNumber = numberValue(secondText);
      const result = firstNumber !== null && secondNumber !== null
        ? firstNumber - secondNumber
        : firstText.localeCompare(secondText, undefined, { numeric: true, sensitivity: "base" });
      return result * state.sortDirection;
    });
  }
  return records;
}

function renderExplorer() {
  const records = getExplorerRecords();
  const pageCount = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  state.page = Math.min(state.page, pageCount);
  const start = (state.page - 1) * PAGE_SIZE;
  const pageRecords = records.slice(start, start + PAGE_SIZE);
  const tableHead = $("#table-head");
  tableHead.innerHTML = `<tr><th scope="col">CSV row</th>${state.headers.map((header) => `
    <th scope="col"><button type="button" data-sort="${esc(header)}"><span>${esc(header)}</span><span>${state.sortKey === header ? (state.sortDirection === 1 ? "↑" : "↓") : "↕"}</span></button></th>`).join("")}</tr>`;
  $("#table-body").innerHTML = pageRecords.map((record) => {
    const rowClass = clean(record[FIELDS.commute]) === "830" ? " class=\"outlier-row\"" : "";
    return `<tr${rowClass}><td>${record.__sourceRow}</td>${state.headers.map((header) => {
      const value = record[header];
      return `<td title="${esc(value)}"${clean(value) ? "" : ' class="missing-value"'}>${clean(value) ? esc(value) : "blank"}</td>`;
    }).join("")}</tr>`;
  }).join("") || `<tr><td class="empty-table" colspan="${state.headers.length + 1}">No survey responses match this search.</td></tr>`;
  $("#table-count").textContent = `${records.length} matching response${records.length === 1 ? "" : "s"}`;
  $("#page-summary").textContent = records.length ? `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, records.length)} of ${records.length}` : "No responses to display";
  $("#page-number").textContent = `${state.page} / ${pageCount}`;
  $("#prev-page").disabled = state.page <= 1;
  $("#next-page").disabled = state.page >= pageCount;
}

function updateFilterSummary(records) {
  const section = sectionFilter();
  const category = selectedCategory();
  const answer = selectedAnswer();
  const summary = [];
  if (section) summary.push(`Section ${section}`);
  if (category && answer !== ALL_ANSWERS) {
    const label = answer === MISSING ? "Missing / blank" : answer;
    summary.push(`${CATEGORY_LABELS[category] || category}: ${label}`);
  }
  $("#filter-summary").textContent = summary.length ? summary.join(" · ") : "All responses";
  $("#dataset-status").textContent = `${records.length} responses in view`;
}

function renderDashboard() {
  const records = getFilteredRecords();
  state.page = 1;
  updateStatistics(records);
  updateCharts(records);
  updateInsights(records);
  renderQuality(records);
  renderExplorer();
  updateFilterSummary(records);
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv() {
  const records = getExplorerRecords();
  const csv = [state.headers, ...records.map((record) => state.headers.map((header) => record[header]))]
    .map((row) => row.map(csvEscape).join(",")).join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "class-survey-filtered.csv";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isLight = theme === "light";
  $("#theme-toggle").setAttribute("aria-label", `Switch to ${isLight ? "dark" : "light"} mode`);
  $("#theme-toggle .theme-label").textContent = `${isLight ? "Dark" : "Light"} appearance`;
  try {
    localStorage.setItem("class-pulse-theme", theme);
  } catch (error) {
    console.warn("Could not save the color theme preference.", error);
  }
  if (state.rows.length) renderDashboard();
}

function initializeEvents() {
  $("#section-filter").addEventListener("change", renderDashboard);
  $("#category-filter").addEventListener("change", () => {
    refreshAnswerFilter();
    renderDashboard();
  });
  $("#answer-filter").addEventListener("change", renderDashboard);
  $("#reset-filters").addEventListener("click", () => {
    $("#section-filter").value = "";
    $("#category-filter").value = "";
    refreshAnswerFilter();
    $("#table-search").value = "";
    state.sortKey = null;
    state.sortDirection = 1;
    renderDashboard();
  });
  $("#table-search").addEventListener("input", () => {
    state.page = 1;
    renderExplorer();
  });
  $("#table-head").addEventListener("click", (event) => {
    const button = event.target.closest("[data-sort]");
    if (!button) return;
    const key = button.dataset.sort;
    state.sortDirection = state.sortKey === key ? state.sortDirection * -1 : 1;
    state.sortKey = key;
    state.page = 1;
    renderExplorer();
  });
  $("#prev-page").addEventListener("click", () => {
    state.page -= 1;
    renderExplorer();
  });
  $("#next-page").addEventListener("click", () => {
    state.page += 1;
    renderExplorer();
  });
  $("#download-csv").addEventListener("click", downloadCsv);
  $("#quality-grid").addEventListener("click", (event) => {
    const button = event.target.closest("[data-quality-search]");
    if (!button) return;
    $("#table-search").value = button.dataset.qualitySearch;
    state.page = 1;
    renderExplorer();
    $("#data-explorer").scrollIntoView({ behavior: "smooth" });
  });
  const themeToggle = () => applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
  $("#theme-toggle").addEventListener("click", themeToggle);
  $("#mobile-theme-toggle").addEventListener("click", themeToggle);
  $("#mobile-menu").addEventListener("click", () => {
    const sidebar = $("#sidebar");
    const isOpen = sidebar.classList.toggle("is-open");
    $("#mobile-menu").setAttribute("aria-expanded", String(isOpen));
    $("#mobile-menu").setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  });
  $("#sidebar").addEventListener("click", (event) => {
    if (event.target.closest(".nav-link") && window.matchMedia("(max-width: 900px)").matches) {
      $("#sidebar").classList.remove("is-open");
      $("#mobile-menu").setAttribute("aria-expanded", "false");
      $("#mobile-menu").setAttribute("aria-label", "Open navigation");
    }
  });
  const navLinks = [...document.querySelectorAll(".nav-link")];
  const sections = navLinks.map((link) => document.querySelector(link.getAttribute("href"))).filter(Boolean);
  const observer = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    navLinks.forEach((link) => link.classList.toggle("active", link.getAttribute("href") === `#${visible.target.id}`));
  }, { rootMargin: "-15% 0px -70% 0px", threshold: [0, .2, .5] });
  sections.forEach((section) => observer.observe(section));
}

async function loadDataset() {
  $("#loading-banner").hidden = false;
  try {
    const response = await fetch(CSV_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load Class survey.csv (HTTP ${response.status}).`);
    const { headers, records } = parseCsv(await response.text());
    const missingHeaders = Object.values(FIELDS).filter((header) => !headers.includes(header));
    if (missingHeaders.length) throw new Error(`The CSV is missing required column${missingHeaders.length === 1 ? "" : "s"}: ${missingHeaders.join(", ")}.`);
    state.headers = headers;
    state.rows = records.map((record, index) => ({ ...record, __sourceRow: index + 2 }));
    populateFilters();
    initializeEvents();
    $("#dashboard").hidden = false;
    $("#loading-banner").hidden = true;
    $("#sidebar-data-count").textContent = `${records.length} original responses`;
    renderDashboard();
  } catch (error) {
    $("#loading-banner").hidden = true;
    $("#data-error").hidden = false;
    $("#data-error").textContent = `${error.message} Serve this folder over HTTP (for example: python3 -m http.server 8000 --directory csv-parser) and reload.`;
    $("#dataset-status").textContent = "Data unavailable";
    $("#sidebar-data-count").textContent = "Could not load CSV";
    console.error("Survey dashboard failed to initialize.", error);
  }
}

try {
  const savedTheme = localStorage.getItem("class-pulse-theme");
  if (savedTheme === "light" || savedTheme === "dark") document.documentElement.dataset.theme = savedTheme;
} catch (error) {
  console.warn("Could not read the saved color theme preference.", error);
}

loadDataset();
