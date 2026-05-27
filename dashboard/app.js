const DATA_PATHS = {
  maintenance: "../실습자료/장비유지보수_2022-2024.csv",
  inspections: "../실습자료/장비유지보수_점검현황.csv",
};

const state = {
  maintenance: [],
  inspections: [],
  charts: {},
};

const elements = {
  status: document.querySelector("#data-status"),
  yearFilter: document.querySelector("#year-filter"),
  locationFilter: document.querySelector("#location-filter"),
  issueFilter: document.querySelector("#issue-filter"),
  partFilter: document.querySelector("#part-filter"),
  kpiCount: document.querySelector("#kpi-count"),
  kpiPeriod: document.querySelector("#kpi-period"),
  kpiCost: document.querySelector("#kpi-cost"),
  kpiAvgCost: document.querySelector("#kpi-avg-cost"),
  kpiHours: document.querySelector("#kpi-hours"),
  kpiAvgHours: document.querySelector("#kpi-avg-hours"),
  kpiParts: document.querySelector("#kpi-parts"),
  kpiPartRate: document.querySelector("#kpi-part-rate"),
  inspectionCount: document.querySelector("#inspection-count"),
  inspectionTable: document.querySelector("#inspection-table"),
};

const chartColors = {
  blue: "#2166a5",
  green: "#198754",
  red: "#c43b3b",
  yellow: "#b78214",
  teal: "#087f8c",
  slate: "#617080",
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  try {
    if (!window.Papa || !window.Chart) {
      throw new Error("차트 또는 CSV 파서 라이브러리를 불러오지 못했습니다.");
    }

    const [maintenance, inspections] = await Promise.all([
      loadCsv(DATA_PATHS.maintenance),
      loadCsv(DATA_PATHS.inspections),
    ]);

    state.maintenance = maintenance.map(normalizeMaintenanceRow).filter((row) => row.date);
    state.inspections = inspections.map(normalizeInspectionRow).filter((row) => row.nextInspection);

    hydrateFilters();
    bindFilters();
    renderDashboard();
    renderInspections();

    setStatus(`정비 ${state.maintenance.length}건 · 점검 ${state.inspections.length}건`, "ready");
  } catch (error) {
    console.error(error);
    setStatus("CSV 로딩 실패", "error");
    showLoadError(error);
  }
}

function loadCsv(path) {
  return new Promise((resolve, reject) => {
    Papa.parse(path, {
      download: true,
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        if (result.errors.length) {
          reject(new Error(`${path} 파싱 오류: ${result.errors[0].message}`));
          return;
        }
        resolve(result.data);
      },
      error: reject,
    });
  });
}

function normalizeMaintenanceRow(row) {
  const date = parseDate(row["날짜"]);
  return {
    date,
    year: date ? String(date.getFullYear()) : "",
    monthKey: date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` : "",
    equipmentId: row["장비ID"] || "",
    equipmentName: row["장비명"] || "",
    location: row["설치위치"] || "",
    issue: row["이상유형"] || "",
    owner: row["담당자"] || "",
    hours: toNumber(row["수리시간_시간"]),
    partChanged: row["부품교체여부"] || "",
    cost: toNumber(row["비용_원"]),
    note: row["비고"] || "",
  };
}

function normalizeInspectionRow(row) {
  return {
    equipmentId: row["장비ID"] || "",
    equipmentName: row["장비명"] || "",
    location: row["설치위치"] || "",
    owner: row["담당자"] || "",
    lastInspection: row["최근점검일"] || "",
    nextInspection: row["다음점검예정일"] || "",
    nextInspectionDate: parseDate(row["다음점검예정일"]),
  };
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toNumber(value) {
  const numeric = Number(String(value || "0").replaceAll(",", ""));
  return Number.isFinite(numeric) ? numeric : 0;
}

function hydrateFilters() {
  fillSelect(elements.yearFilter, uniqueSorted(state.maintenance.map((row) => row.year)));
  fillSelect(elements.locationFilter, uniqueSorted(state.maintenance.map((row) => row.location)));
  fillSelect(elements.issueFilter, uniqueSorted(state.maintenance.map((row) => row.issue)));
}

function fillSelect(select, values) {
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
}

function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
}

function bindFilters() {
  [elements.yearFilter, elements.locationFilter, elements.issueFilter, elements.partFilter].forEach((select) => {
    select.addEventListener("change", renderDashboard);
  });
}

function getFilteredRows() {
  const filters = {
    year: elements.yearFilter.value,
    location: elements.locationFilter.value,
    issue: elements.issueFilter.value,
    part: elements.partFilter.value,
  };

  return state.maintenance.filter((row) => {
    return (
      (filters.year === "all" || row.year === filters.year) &&
      (filters.location === "all" || row.location === filters.location) &&
      (filters.issue === "all" || row.issue === filters.issue) &&
      (filters.part === "all" || row.partChanged === filters.part)
    );
  });
}

function renderDashboard() {
  const rows = getFilteredRows();
  renderKpis(rows);
  renderMonthlyChart(rows);
  renderIssueCharts(rows);
  renderEquipmentChart(rows);
  renderLocationChart(rows);
  renderOwnerChart(rows);
}

function renderKpis(rows) {
  const count = rows.length;
  const totalCost = sum(rows, "cost");
  const totalHours = sum(rows, "hours");
  const partCount = rows.filter((row) => row.partChanged === "Y").length;
  const dates = rows.map((row) => row.date).filter(Boolean).sort((a, b) => a - b);

  elements.kpiCount.textContent = formatNumber(count);
  elements.kpiPeriod.textContent = dates.length ? `${formatDate(dates[0])} ~ ${formatDate(dates[dates.length - 1])}` : "선택된 데이터 없음";
  elements.kpiCost.textContent = `${formatNumber(totalCost)}원`;
  elements.kpiAvgCost.textContent = `${formatNumber(count ? Math.round(totalCost / count) : 0)}원`;
  elements.kpiHours.textContent = `${formatNumber(round(totalHours, 1))}시간`;
  elements.kpiAvgHours.textContent = `평균 ${formatNumber(round(count ? totalHours / count : 0, 2))}시간`;
  elements.kpiParts.textContent = formatNumber(partCount);
  elements.kpiPartRate.textContent = `${count ? round((partCount / count) * 100, 1) : 0}%`;
}

function renderMonthlyChart(rows) {
  const monthly = groupBy(rows, "monthKey");
  const labels = Object.keys(monthly).sort();
  const counts = labels.map((key) => monthly[key].length);
  const costs = labels.map((key) => sum(monthly[key], "cost") / 1000000);
  const hours = labels.map((key) => sum(monthly[key], "hours"));

  upsertChart("monthly-chart", {
    type: "line",
    data: {
      labels,
      datasets: [
        chartDataset("정비 건수", counts, chartColors.blue, "y"),
        chartDataset("비용(백만원)", costs, chartColors.green, "y1"),
        chartDataset("수리시간", hours, chartColors.yellow, "y"),
      ],
    },
    options: lineOptions("건수/시간", "비용(백만원)"),
  });
}

function renderIssueCharts(rows) {
  const byIssue = groupBy(rows, "issue");
  const countEntries = sortEntries(byIssue, (items) => items.length);
  const costEntries = sortEntries(byIssue, (items) => sum(items, "cost"));

  upsertChart("issue-count-chart", {
    type: "bar",
    data: {
      labels: countEntries.map(([key]) => key),
      datasets: [{ label: "건수", data: countEntries.map(([, items]) => items.length), backgroundColor: chartColors.blue }],
    },
    options: barOptions(),
  });

  upsertChart("issue-cost-chart", {
    type: "bar",
    data: {
      labels: costEntries.map(([key]) => key),
      datasets: [{ label: "비용(백만원)", data: costEntries.map(([, items]) => round(sum(items, "cost") / 1000000, 2)), backgroundColor: chartColors.green }],
    },
    options: barOptions(),
  });
}

function renderEquipmentChart(rows) {
  const byEquipment = groupBy(rows, (row) => `${row.equipmentId} ${row.equipmentName}`);
  const entries = sortEntries(byEquipment, (items) => sum(items, "cost")).slice(0, 10).reverse();

  upsertChart("equipment-cost-chart", {
    type: "bar",
    data: {
      labels: entries.map(([key]) => key),
      datasets: [{ label: "비용(백만원)", data: entries.map(([, items]) => round(sum(items, "cost") / 1000000, 2)), backgroundColor: chartColors.red }],
    },
    options: horizontalBarOptions(),
  });
}

function renderLocationChart(rows) {
  const byLocation = groupBy(rows, "location");
  const entries = sortEntries(byLocation, (items) => items.length);

  upsertChart("location-chart", {
    type: "doughnut",
    data: {
      labels: entries.map(([key]) => key),
      datasets: [{
        label: "건수",
        data: entries.map(([, items]) => items.length),
        backgroundColor: [chartColors.blue, chartColors.green, chartColors.yellow, chartColors.red, chartColors.teal, chartColors.slate],
      }],
    },
    options: doughnutOptions(),
  });
}

function renderOwnerChart(rows) {
  const byOwner = groupBy(rows, "owner");
  const entries = sortEntries(byOwner, (items) => items.length);

  upsertChart("owner-chart", {
    type: "bar",
    data: {
      labels: entries.map(([key]) => key),
      datasets: [
        { label: "처리 건수", data: entries.map(([, items]) => items.length), backgroundColor: chartColors.blue, yAxisID: "y" },
        { label: "평균 수리시간", data: entries.map(([, items]) => round(sum(items, "hours") / items.length, 2)), backgroundColor: chartColors.teal, yAxisID: "y1" },
      ],
    },
    options: barDualAxisOptions(),
  });
}

function renderInspections() {
  const inspections = [...state.inspections].sort((a, b) => a.nextInspectionDate - b.nextInspectionDate);
  elements.inspectionCount.textContent = `${inspections.length}개 장비`;
  elements.inspectionTable.innerHTML = "";

  inspections.forEach((row) => {
    const tr = document.createElement("tr");
    [row.equipmentId, row.equipmentName, row.location, row.owner, row.lastInspection, row.nextInspection].forEach((value) => {
      const td = document.createElement("td");
      td.textContent = value;
      tr.append(td);
    });
    elements.inspectionTable.append(tr);
  });
}

function setStatus(message, type) {
  elements.status.textContent = message;
  elements.status.className = `data-status ${type || ""}`.trim();
}

function showLoadError(error) {
  document.querySelector(".chart-grid").innerHTML = `<div class="panel panel-wide empty-state">${error.message}</div>`;
}

function groupBy(rows, accessor) {
  const getKey = typeof accessor === "function" ? accessor : (row) => row[accessor];
  return rows.reduce((groups, row) => {
    const key = getKey(row) || "미지정";
    groups[key] ||= [];
    groups[key].push(row);
    return groups;
  }, {});
}

function sortEntries(grouped, metric) {
  return Object.entries(grouped).sort((a, b) => metric(b[1]) - metric(a[1]));
}

function sum(rows, key) {
  return rows.reduce((total, row) => total + row[key], 0);
}

function formatNumber(value) {
  return new Intl.NumberFormat("ko-KR").format(value);
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function chartDataset(label, data, color, yAxisID) {
  return {
    label,
    data,
    borderColor: color,
    backgroundColor: `${color}24`,
    borderWidth: 2,
    pointRadius: 2,
    tension: 0.28,
    yAxisID,
  };
}

function baseOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { boxWidth: 12, font: { family: "'Segoe UI', 'Noto Sans KR', sans-serif" } } },
      tooltip: { mode: "index", intersect: false },
    },
  };
}

function lineOptions(leftTitle, rightTitle) {
  return {
    ...baseOptions(),
    interaction: { mode: "index", intersect: false },
    scales: {
      x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } },
      y: { beginAtZero: true, title: { display: true, text: leftTitle } },
      y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: rightTitle } },
    },
  };
}

function barOptions() {
  return {
    ...baseOptions(),
    scales: {
      x: { ticks: { autoSkip: false, maxRotation: 30, minRotation: 0 } },
      y: { beginAtZero: true },
    },
  };
}

function horizontalBarOptions() {
  return {
    ...baseOptions(),
    indexAxis: "y",
    scales: {
      x: { beginAtZero: true },
      y: { ticks: { autoSkip: false } },
    },
  };
}

function barDualAxisOptions() {
  return {
    ...baseOptions(),
    scales: {
      y: { beginAtZero: true, title: { display: true, text: "처리 건수" } },
      y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "평균 수리시간" } },
    },
  };
}

function doughnutOptions() {
  return {
    ...baseOptions(),
    cutout: "58%",
  };
}

function upsertChart(canvasId, config) {
  const canvas = document.getElementById(canvasId);
  if (state.charts[canvasId]) {
    state.charts[canvasId].destroy();
  }
  state.charts[canvasId] = new Chart(canvas, config);
}
