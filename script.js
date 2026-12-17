/* CITYPULSE | HAZARIBAGH FRONTEND DEMO */
"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const reportButton = $("#reportButton");
const reportModal = $("#reportModal");
const closeModal = $("#closeModal");
const cancelModal = $("#cancelModal");
const reportForm = $("#reportForm");
const successToast = $("#successToast");
const trackingForm = $("#trackingForm");
const trackingIdInput = $("#trackingId");
const trackingResult = $("#trackingResult");
const adminTableBody = $("#adminTableBody");
const imageInput = $("#issueImage");
const imagePreview = $("#imagePreview");
const searchInput = $("#searchInput");
const categoryFilter = $("#categoryFilter");
const statusFilter = $("#statusFilter");

const BASE_TOTAL = 1284;
const BASE_PENDING = 238;
const BASE_RESOLVED = 946;
const BASE_REVIEW = 60;
const BASE_PROGRESS = 40;

const statuses = [
  "Pending",
  "Under Review",
  "In Progress",
  "Resolved"
];

const BASE_CATEGORIES = {
  "Garbage Collection": 320,
  "Road & Infrastructure": 250,
  "Water Supply": 180,
  "Electricity": 140,
  "Street Lights": 110,
  "Public Safety": 84,
  "Other": 200
};

const BASE_MONTHLY = [120, 160, 140, 210, 180, 250];

const STATUS_COLORS = {
  "Pending": "#e99a18",
  "Under Review": "#8660dc",
  "In Progress": "#3b82f6",
  "Resolved": "#16a36a"
};

let reports = loadReports();
let ideas = loadIdeas();
let selectedImage = "";
let lastTrackedId = "";

let statusChart = null;
let categoryChart = null;
let monthlyChart = null;

let cityMap = null;
let complaintMarkers = null;
let toastTimer = null;


/* LOCAL STORAGE */

function loadReports() {
  try {
    const saved = JSON.parse(
      localStorage.getItem("cityPulseReports") || "[]"
    );

    if (!Array.isArray(saved)) return [];

    return saved
      .filter(r =>
        r &&
        typeof r === "object" &&
        typeof r.id === "string"
      )
      .map(r => ({
        ...r,
        title: String(r.title || "Untitled issue"),
        category: String(r.category || "Other"),
        priority: String(r.priority || "Medium"),
        location: String(r.location || ""),
        description: String(r.description || ""),
        status: statuses.includes(r.status) ? r.status : "Pending",
        date: String(r.date || ""),
        image: typeof r.image === "string" ? r.image : ""
      }));

  } catch (error) {
    console.warn("Could not read saved complaints:", error);
    return [];
  }
}

function saveReports() {
  try {
    localStorage.setItem(
      "cityPulseReports",
      JSON.stringify(reports)
    );

    return true;

  } catch (error) {
    alert(
      "Browser storage is full. Remove the attached photograph or submit a smaller image."
    );

    return false;
  }
}

function loadIdeas() {
  try {
    const data = JSON.parse(
      localStorage.getItem("cityPulseIdeas") || "[]"
    );

    return Array.isArray(data)
      ? data
          .filter(x => x && typeof x.text === "string")
          .slice(-20)
      : [];

  } catch {
    return [];
  }
}

function saveIdeas() {
  try {
    localStorage.setItem(
      "cityPulseIdeas",
      JSON.stringify(ideas)
    );

    return true;

  } catch {
    alert("Unable to save this idea in browser storage.");
    return false;
  }
}


/* COMMON FUNCTIONS */

function statusClass(status) {
  return ({
    "Pending": "pending",
    "Under Review": "review",
    "In Progress": "progress",
    "Resolved": "resolved"
  })[status] || "pending";
}

function showSuccess(message) {
  const span = $("span", successToast);

  if (span) {
    span.textContent = message;
  }

  successToast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    successToast.classList.remove("show");
  }, 3500);
}


/* REPORT MODAL */

function openModal() {
  reportModal.classList.add("show");
  $("#issueTitle").focus();
}

function hideModal() {
  reportModal.classList.remove("show");
  reportButton.focus();
}

reportButton.addEventListener("click", openModal);

closeModal.addEventListener("click", hideModal);

cancelModal.addEventListener("click", hideModal);

reportModal.addEventListener("click", event => {
  if (event.target === reportModal) {
    hideModal();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (reportModal.classList.contains("show")) {
      hideModal();
    }

    $("#notificationPanel").hidden = true;
    $("#sidebar").classList.remove("open");
  }
});


/* IMAGE PREVIEW */

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];

  selectedImage = "";
  imagePreview.replaceChildren();

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select a valid image file.");
    imageInput.value = "";
    return;
  }

  if (file.size > 1024 * 1024) {
    alert("Image must be smaller than 1 MB.");
    imageInput.value = "";
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    selectedImage = String(reader.result || "");

    const img = document.createElement("img");
    img.src = selectedImage;
    img.alt = "Selected complaint photograph";

    imagePreview.appendChild(img);
  };

  reader.onerror = () => {
    alert("Unable to read this image.");
  };

  reader.readAsDataURL(file);
});


/* COMPLAINT ID */

function generateComplaintId() {
  const max = reports.reduce((highest, report) => {
    const match = String(report.id).match(/^CP-(\d+)$/i);

    return Math.max(
      highest,
      match ? Number(match[1]) : 1000
    );

  }, 1000);

  return `CP-${max + 1}`;
}


/* DATE PARSER */

function getReportDate(report) {
  if (report.createdAt) {
    const date = new Date(report.createdAt);

    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }

  if (!report.date) return null;

  const parts = report.date.split("/");

  if (parts.length === 3) {
    const date = new Date(
      Number(parts[2]),
      Number(parts[1]) - 1,
      Number(parts[0])
    );

    return Number.isNaN(date.getTime()) ? null : date;
  }

  const date = new Date(report.date);

  return Number.isNaN(date.getTime()) ? null : date;
}


/* DASHBOARD UPDATE */

function updateDashboard() {
  const pending = reports.filter(
    report => report.status === "Pending"
  ).length;

  const resolved = reports.filter(
    report => report.status === "Resolved"
  ).length;

  const totalValue = BASE_TOTAL + reports.length;
  const pendingValue = BASE_PENDING + pending;
  const resolvedValue = BASE_RESOLVED + resolved;

  $("#totalReports").textContent =
    totalValue.toLocaleString("en-IN");

  $("#pendingReports").textContent =
    pendingValue.toLocaleString("en-IN");

  $("#resolvedReports").textContent =
    resolvedValue.toLocaleString("en-IN");

  $(".resolution-number").textContent =
    `${(resolvedValue / totalValue * 100).toFixed(1)}%`;

  renderRecentReports();
  renderAdminTable();
  updateAnalyticsCharts();
  renderComplaintMarkers();
  renderNotifications();
}


/* RECENT REPORTS */

function createReportRow(report) {
  const item = document.createElement("div");

  item.className = "report-item new-report";

  item.dataset.category = report.category;
  item.dataset.status = report.status;

  item.dataset.searchText = [
    report.id,
    report.title,
    report.category,
    report.location,
    report.status
  ].join(" ").toLowerCase();

  const icon = document.createElement("span");
  icon.className = "report-icon";
  icon.innerHTML = '<i class="fa-solid fa-file-circle-exclamation"></i>';

  const details = document.createElement("div");
  details.className = "report-details";

  const title = document.createElement("h4");
  title.textContent = report.title;

  const location = document.createElement("p");
  location.textContent = `${report.id} · ${report.location}`;

  details.append(title, location);

  const badge = document.createElement("span");
  badge.className = `issue-status ${statusClass(report.status)}`;
  badge.textContent = report.status;

  item.append(icon, details, badge);

  return item;
}

function renderRecentReports() {
  const list = $("#recentReportsList");

  $$(".new-report", list).forEach(element => {
    element.remove();
  });

  const fragment = document.createDocumentFragment();

  reports.slice().reverse().forEach(report => {
    fragment.appendChild(createReportRow(report));
  });

  list.prepend(fragment);

  applyFiltersAndSearch();
}


/* ADMIN TABLE */

function renderAdminTable() {
  adminTableBody.replaceChildren();

  if (!reports.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 5;
    cell.className = "empty-message";
    cell.textContent = "No citizen reports available yet.";

    row.appendChild(cell);
    adminTableBody.appendChild(row);

    return;
  }

  reports.slice().reverse().forEach(report => {
    const row = document.createElement("tr");

    row.dataset.searchText = [
      report.id,
      report.title,
      report.location,
      report.category,
      report.status
    ].join(" ").toLowerCase();

    [report.id, report.title, report.location].forEach(value => {
      const td = document.createElement("td");
      td.textContent = value;
      row.appendChild(td);
    });

    const statusCell = document.createElement("td");

    const badge = document.createElement("span");
    badge.className = `issue-status ${statusClass(report.status)}`;
    badge.textContent = report.status;

    statusCell.appendChild(badge);

    const actionCell = document.createElement("td");

    const select = document.createElement("select");
    select.className = "status-select";
    select.dataset.reportId = report.id;

    select.setAttribute(
      "aria-label",
      `Update status for ${report.id}`
    );

    statuses.forEach(status => {
      const option = document.createElement("option");

      option.value = status;
      option.textContent = status;
      option.selected = status === report.status;

      select.appendChild(option);
    });

    actionCell.appendChild(select);

    row.append(statusCell, actionCell);

    adminTableBody.appendChild(row);
  });

  applyFiltersAndSearch();
}


/* ADMIN STATUS UPDATE */

adminTableBody.addEventListener("change", event => {
  if (!event.target.matches(".status-select")) return;

  const report = reports.find(
    r => r.id === event.target.dataset.reportId
  );

  const nextStatus = event.target.value;

  if (!report || !statuses.includes(nextStatus)) return;

  const previous = report.status;

  report.status = nextStatus;

  if (!saveReports()) {
    report.status = previous;
    renderAdminTable();
    return;
  }

  updateDashboard();

  if (lastTrackedId === report.id) {
    showTrackingResult(report);
  }

  showSuccess("Complaint status updated.");
});


/* SEARCH AND FILTERS */

function applyFiltersAndSearch() {
  const query = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;
  const status = statusFilter.value;

  let visible = 0;

  $$(".report-item", $("#recentReportsList")).forEach(item => {
    const text = (
      item.dataset.searchText || item.textContent
    ).toLowerCase();

    const matches =
      text.includes(query) &&
      (!category || item.dataset.category === category) &&
      (!status || item.dataset.status === status);

    item.hidden = !matches;

    if (matches) visible++;
  });

  $("#reportsEmpty").hidden = visible !== 0;

  $$("#adminTableBody tr").forEach(row => {
    if (row.querySelector(".empty-message")) return;

    row.hidden = !(
      row.dataset.searchText || ""
    ).includes(query);
  });
}

searchInput.addEventListener("input", applyFiltersAndSearch);

categoryFilter.addEventListener("change", applyFiltersAndSearch);

statusFilter.addEventListener("change", applyFiltersAndSearch);

$("#resetFilters").addEventListener("click", () => {
  categoryFilter.value = "";
  statusFilter.value = "";
  searchInput.value = "";

  applyFiltersAndSearch();
});


/* TRACK COMPLAINT */

trackingForm.addEventListener("submit", event => {
  event.preventDefault();

  const id = trackingIdInput.value.trim().toUpperCase();

  if (!id) return;

  lastTrackedId = id;

  const report = reports.find(
    r => r.id.toUpperCase() === id
  );

  if (!report) {
    trackingResult.replaceChildren();

    const message = document.createElement("div");
    message.className = "not-found";

    message.textContent =
      "Complaint not found. Please check your ID. Tracking is available for reports submitted in this browser.";

    trackingResult.appendChild(message);

    return;
  }

  showTrackingResult(report);
});


/* TRACKING RESULT */

function showTrackingResult(report) {
  trackingResult.replaceChildren();

  const card = document.createElement("div");
  card.className = "tracking-card";

  const header = document.createElement("div");
  header.className = "tracking-card-header";

  const titleBox = document.createElement("div");

  const title = document.createElement("h3");
  title.textContent = report.title;

  const id = document.createElement("p");
  id.textContent = `Complaint ID: ${report.id}`;

  titleBox.append(title, id);

  const badge = document.createElement("span");
  badge.className = `issue-status ${statusClass(report.status)}`;
  badge.textContent = report.status;

  header.append(titleBox, badge);

  const meta = document.createElement("div");
  meta.className = "tracking-meta";

  [
    ["Category", report.category],
    ["Location", report.location],
    ["Priority", report.priority],
    ["Date submitted", report.date]
  ].forEach(([label, value]) => {
    const box = document.createElement("div");

    const small = document.createElement("span");
    small.textContent = label;

    const strong = document.createElement("strong");
    strong.textContent = value || "Not available";

    box.append(small, strong);
    meta.appendChild(box);
  });

  const timeline = document.createElement("div");
  timeline.className = "timeline";

  const current = statuses.indexOf(report.status);

  const icons = [
    "fa-paper-plane",
    "fa-eye",
    "fa-gear",
    "fa-check"
  ];

  statuses.forEach((status, index) => {
    const step = document.createElement("div");
    step.className = "timeline-step";

    if (index < current) {
      step.classList.add("completed");
    }

    if (index === current) {
      step.classList.add("current");
    }

    const circle = document.createElement("div");
    circle.className = "timeline-circle";

    const icon = document.createElement("i");
    icon.className = `fa-solid ${icons[index]}`;

    circle.appendChild(icon);

    const text = document.createElement("p");
    text.textContent = status;

    step.append(circle, text);
    timeline.appendChild(step);
  });

  const descTitle = document.createElement("h4");
  descTitle.textContent = "Issue Description";
  descTitle.style.cssText =
    "font-size:11px;margin:10px 0 7px";

  const desc = document.createElement("p");
  desc.className = "timeline-description";
  desc.textContent = report.description;

  card.append(header, meta, timeline, descTitle, desc);

  if (report.image && report.image.startsWith("data:image/")) {
    const imgTitle = document.createElement("h4");

    imgTitle.textContent = "Uploaded Photograph";
    imgTitle.style.cssText =
      "font-size:11px;margin:13px 0 7px";

    const img = document.createElement("img");

    img.src = report.image;
    img.alt = "Complaint attachment";
    img.style.cssText =
      "max-width:180px;max-height:140px;object-fit:cover;border-radius:8px";

    card.append(imgTitle, img);
  }

  trackingResult.appendChild(card);
}


/* SUBMIT NEW REPORT */

reportForm.addEventListener("submit", event => {
  event.preventDefault();

  const title = $("#issueTitle").value.trim();
  const category = $("#issueCategory").value;
  const priority = $("#issuePriority").value;
  const location = $("#issueLocation").value.trim();
  const description = $("#issueDescription").value.trim();

  if (
    !title ||
    !category ||
    !priority ||
    !location ||
    !description
  ) {
    alert("Please complete all required fields.");
    return;
  }

  if (imageInput.files.length && !selectedImage) {
    alert("Please wait for the photograph preview to finish.");
    return;
  }

  const now = new Date();

  const report = {
    id: generateComplaintId(),
    title,
    category,
    priority,
    location,
    description,
    image: selectedImage,
    status: "Pending",
    date: now.toLocaleDateString("en-IN"),
    createdAt: now.toISOString()
  };

  reports.push(report);

  if (!saveReports()) {
    reports.pop();
    return;
  }

  updateDashboard();

  reportForm.reset();

  selectedImage = "";
  imagePreview.replaceChildren();

  reportModal.classList.remove("show");

  lastTrackedId = "";

  showSuccess(`Report submitted! Your ID is ${report.id}`);
});


/* ANALYTICS CHARTS */

function updateAnalyticsCharts() {
  if (typeof Chart === "undefined") return;

  const statusCounts = {
    "Resolved": BASE_RESOLVED,
    "Pending": BASE_PENDING,
    "Under Review": BASE_REVIEW,
    "In Progress": BASE_PROGRESS
  };

  reports.forEach(report => {
    if (statusCounts[report.status] !== undefined) {
      statusCounts[report.status]++;
    }
  });

  const categories = { ...BASE_CATEGORIES };

  reports.forEach(report => {
    const category = report.category || "Other";

    categories[category] =
      (categories[category] || 0) + 1;
  });

  const labels = [];
  const monthly = [];
  const now = new Date();

  for (let i = 5; i >= 0; i--) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - i,
      1
    );

    labels.push(
      date.toLocaleString("en-IN", { month: "short" })
    );

    let count = BASE_MONTHLY[5 - i];

    reports.forEach(report => {
      const reportDate = getReportDate(report);

      if (
        reportDate &&
        reportDate.getMonth() === date.getMonth() &&
        reportDate.getFullYear() === date.getFullYear()
      ) {
        count++;
      }
    });

    monthly.push(count);
  }

  /* STATUS CHART */

  const statusData = [
    statusCounts.Resolved,
    statusCounts.Pending,
    statusCounts["Under Review"],
    statusCounts["In Progress"]
  ];

  if ($("#statusChart")) {
    if (statusChart) {
      statusChart.data.datasets[0].data = statusData;
      statusChart.update();

    } else {
      statusChart = new Chart($("#statusChart"), {
        type: "doughnut",

        data: {
          labels: [
            "Resolved",
            "Pending",
            "Under Review",
            "In Progress"
          ],

          datasets: [{
            data: statusData,

            backgroundColor: [
              "#16a36a",
              "#e99a18",
              "#8660dc",
              "#3b82f6"
            ],

            borderWidth: 0,
            hoverOffset: 5
          }]
        },

        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "70%",

          plugins: {
            legend: {
              display: false
            }
          }
        }
      });
    }
  }

  /* CATEGORY CHART */

  if ($("#categoryChart")) {
    const categoryLabels = Object.keys(categories);
    const values = Object.values(categories);

    if (categoryChart) {
      categoryChart.data.labels = categoryLabels;
      categoryChart.data.datasets[0].data = values;
      categoryChart.update();

    } else {
      categoryChart = new Chart($("#categoryChart"), {
        type: "bar",

        data: {
          labels: categoryLabels,

          datasets: [{
            label: "Reports",
            data: values,
            backgroundColor: "#4772e9",
            borderRadius: 5,
            maxBarThickness: 30
          }]
        },

        options: {
          responsive: true,
          maintainAspectRatio: false,

          plugins: {
            legend: {
              display: false
            }
          },

          scales: {
            x: {
              ticks: {
                font: { size: 9 },
                maxRotation: 35,
                minRotation: 0
              },

              grid: {
                display: false
              }
            },

            y: {
              ticks: {
                font: { size: 9 }
              },

              grid: {
                color: "#eef1f5"
              }
            }
          }
        }
      });
    }
  }

  /* MONTHLY CHART */

  if ($("#monthlyChart")) {
    if (monthlyChart) {
      monthlyChart.data.labels = labels;
      monthlyChart.data.datasets[0].data = monthly;
      monthlyChart.update();

    } else {
      monthlyChart = new Chart($("#monthlyChart"), {
        type: "line",

        data: {
          labels,

          datasets: [{
            label: "Complaints",
            data: monthly,
            borderColor: "#3867e8",
            backgroundColor: "rgba(56,103,232,.12)",
            fill: true,
            tension: .35,
            pointRadius: 3,
            pointBackgroundColor: "#3867e8"
          }]
        },

        options: {
          responsive: true,
          maintainAspectRatio: false,

          plugins: {
            legend: {
              display: false
            }
          },

          scales: {
            x: {
              grid: {
                display: false
              },

              ticks: {
                font: { size: 9 }
              }
            },

            y: {
              beginAtZero: true,

              ticks: {
                font: { size: 9 }
              },

              grid: {
                color: "#eef1f5"
              }
            }
          }
        }
      });
    }
  }
}


/* HAZARIBAGH MAP */

const HAZARIBAGH_CENTER = [23.9925, 85.3616];

const demoMapReports = [
  {
    id: "DEMO-01",
    title: "Garbage Collection",
    location: "Matwari, Hazaribagh",
    status: "Pending",
    position: [23.9990, 85.3650]
  },
  {
    id: "DEMO-02",
    title: "Damaged Road",
    location: "Jheel, Hazaribagh",
    status: "In Progress",
    position: [23.9960, 85.3630]
  },
  {
    id: "DEMO-03",
    title: "Water Supply",
    location: "Korrah, Hazaribagh",
    status: "Resolved",
    position: [23.9860, 85.3700]
  },
  {
    id: "DEMO-04",
    title: "Street Light Repair",
    location: "Hazaribagh Town",
    status: "Under Review",
    position: [23.9925, 85.3616]
  }
];

function getComplaintPosition(location, index = 0) {
  const area = String(location || "").toLowerCase();

  const places = [
    {
      names: ["matwari"],
      pos: [23.9990, 85.3650]
    },
    {
      names: ["jheel"],
      pos: [23.9960, 85.3630]
    },
    {
      names: ["korrah"],
      pos: [23.9860, 85.3700]
    },
    {
      names: ["sadar", "town"],
      pos: [23.9925, 85.3616]
    },
    {
      names: ["barhi"],
      pos: [24.3000, 85.4170]
    },
    {
      names: ["ichak"],
      pos: [23.9300, 85.3850]
    }
  ];

  const found = places.find(place =>
    place.names.some(name => area.includes(name))
  );

  if (found) {
    return found.pos;
  }

  const offset = (index % 7) * .001;

  return [
    HAZARIBAGH_CENTER[0] + offset,
    HAZARIBAGH_CENTER[1] + offset
  ];
}

function popupContent(report) {
  const box = document.createElement("div");

  [
    ["map-popup-title", report.title],
    ["", `ID: ${report.id}`],
    ["", `Location: ${report.location}`],
    ["", `Status: ${report.status}`]
  ].forEach(([className, value]) => {
    const div = document.createElement("div");

    div.className = className;
    div.textContent = value;

    box.appendChild(div);
  });

  return box;
}

function initializeCityMap() {
  if (!$("#cityMap") || typeof L === "undefined") {
    return;
  }

  if (cityMap) return;

  cityMap = L.map("cityMap").setView(
    HAZARIBAGH_CENTER,
    13
  );

  L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19
    }
  ).addTo(cityMap);

  complaintMarkers = L.layerGroup().addTo(cityMap);

  renderComplaintMarkers();

  setTimeout(() => {
    cityMap.invalidateSize();
  }, 250);
}

function renderComplaintMarkers() {
  if (!cityMap || !complaintMarkers) return;

  complaintMarkers.clearLayers();

  [...demoMapReports, ...reports].forEach((report, index) => {
    const position = report.position ||
      getComplaintPosition(report.location, index);

    const marker = L.circleMarker(position, {
      radius: 8,
      color: "#fff",
      weight: 2,
      fillColor: STATUS_COLORS[report.status] || "#64748b",
      fillOpacity: .95
    });

    marker.bindPopup(popupContent(report));
    marker.addTo(complaintMarkers);
  });
}


/* NOTIFICATION CENTRE */

function renderNotifications() {
  const list = $("#notificationList");

  if (!list) return;

  list.replaceChildren();

  const items = [
    {
      title: "CityPulse demo is ready",
      body: "This dashboard uses sample city statistics and illustrative map markers."
    },

    ...reports.slice(-3).reverse().map(report => ({
      title: `${report.id} · ${report.status}`,
      body: `${report.title} — ${report.location}`
    }))
  ];

  items.forEach(item => {
    const element = document.createElement("div");
    element.className = "notification-item";

    const strong = document.createElement("strong");
    strong.textContent = item.title;

    const body = document.createElement("span");
    body.textContent = item.body;

    element.append(strong, body);

    list.appendChild(element);
  });
}

$("#notificationButton").addEventListener("click", () => {
  const panel = $("#notificationPanel");
  panel.hidden = !panel.hidden;
});

document.addEventListener("click", event => {
  if (!event.target.closest(".notification-wrap")) {
    $("#notificationPanel").hidden = true;
  }
});


/* COMMUNITY IDEAS */

function renderIdeas() {
  const list = $("#ideasList");

  list.replaceChildren();

  if (!ideas.length) {
    const empty = document.createElement("div");

    empty.className = "idea-item";
    empty.textContent =
      "No ideas shared yet. Your suggestion can start the conversation.";

    list.appendChild(empty);

    return;
  }

  ideas.slice().reverse().forEach(idea => {
    const item = document.createElement("div");
    item.className = "idea-item";

    const content = document.createElement("div");
    content.textContent = idea.text;

    const meta = document.createElement("small");
    meta.textContent = idea.date;

    item.append(content, meta);

    list.appendChild(item);
  });
}

$("#ideaText").addEventListener("input", event => {
  $("#ideaCount").textContent = event.target.value.length;
});

$("#ideaForm").addEventListener("submit", event => {
  event.preventDefault();

  const input = $("#ideaText");
  const text = input.value.trim();

  if (!text) return;

  ideas.push({
    text,
    date: new Date().toLocaleString("en-IN")
  });

  if (!saveIdeas()) {
    ideas.pop();
    return;
  }

  input.value = "";
  $("#ideaCount").textContent = "0";

  renderIdeas();

  showSuccess("Your idea was saved in this browser.");
});


/* NAVIGATION AND MOBILE SIDEBAR */

$$(".nav-link").forEach(link => {
  link.addEventListener("click", () => {
    $$(".nav-link").forEach(item => {
      item.classList.remove("active");
    });

    link.classList.add("active");

    $("#sidebar").classList.remove("open");
  });
});

$("#mobileMenu").addEventListener("click", () => {
  $("#sidebar").classList.toggle("open");
});

document.addEventListener("click", event => {
  if (
    window.innerWidth <= 680 &&
    !event.target.closest("#sidebar") &&
    !event.target.closest("#mobileMenu")
  ) {
    $("#sidebar").classList.remove("open");
  }
});


/* INITIALIZE WEBSITE */

renderIdeas();
updateDashboard();
initializeCityMap();