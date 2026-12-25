// Original dashboard functions, with the frontend rendering filled in.
// Filters, sorting and totals are calculated by get_sale_order_summary in PostgreSQL.
const $ = Site.$;
const esc = Site.escape;
let currentSummary = null;
let summaryRequest = 0;

document.addEventListener("DOMContentLoaded", () => {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");

  // Redirect non-admins away.
  if (!token || parseInt(role) !== 1) {
    Site.requireSession(true);
    return;
  }

  document
    .getElementById("summaryFilters")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      loadSummary();
    });
  document
    .getElementById("resetFilters")
    .addEventListener("click", resetFilters);
  document.getElementById("exportBtn").addEventListener("click", exportCSV);
  resetFilters();
});

async function loadSummary() {
  if (!document.getElementById("summaryFilters").reportValidity()) return;
  const filters = {
    startDate: document.getElementById("startDate").value,
    endDate: document.getElementById("endDate").value,
    category: document.getElementById("productCategory").value,
    status: document.getElementById("statusFilter").value,
    gender: document.getElementById("genderFilter").value,
    minAge: "",
    maxAge: "",
    sortBy: document.getElementById("sortBy").value,
    direction: ["customer_name", "status"].includes(
      document.getElementById("sortBy").value,
    )
      ? "ASC"
      : "DESC",
  };
  const message = document.getElementById("message");
  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    showMessage(
      message,
      "Start date must not be later than end date.",
      "error",
    );
    return;
  }
  Site.message(message, "");
  const request = ++summaryRequest;
  const button = document.getElementById("searchSummary");
  Site.busy(button, true, "Loading…");
  document.getElementById("exportBtn").disabled = true;
  try {
    const query = new URLSearchParams(
      Object.entries(filters).filter(([, value]) => value !== ""),
    );
    const result = await Site.api(
      "/api/admin/salesOrderSummary?" + query.toString(),
    );
    if (request !== summaryRequest) return;
    currentSummary = result;
    renderTable(result.rows);
    updateStatCards(result.summary);
  } catch (error) {
    if (request !== summaryRequest) return;
    clearTable();
    showMessage(message, error.message, "error");
  } finally {
    if (request === summaryRequest) Site.busy(button, false);
  }
}

function renderTable(rows) {
  document.getElementById("resultCount").textContent =
    rows.length + " customer" + (rows.length === 1 ? "" : "s");
  document.getElementById("exportBtn").disabled = !rows.length;
  $("#summaryTableBody").innerHTML = rows.length
    ? rows
        .map(
          (r) =>
            `<tr><td><div class="customer-cell">${Site.avatar(r.customerName)}<div><strong>${esc(r.customerName)}</strong><small title="${esc(r.productTypes)}">${esc(r.productTypes)}</small></div></div></td><td>${r.gender === "F" ? "Female" : r.gender === "M" ? "Male" : "—"}</td><td>${r.age ?? "—"}</td><td class="numeric">${r.totalOrders}</td><td class="numeric">${r.totalQuantity}</td><td class="numeric amount">${Site.money(r.totalSpending)}</td><td class="numeric">${Site.money(r.averageOrderValue)}</td><td>${Site.date(r.latestOrderDate)}</td><td><div class="table-statuses">${r.orderStatuses
              .split(", ")
              .map(
                (status) =>
                  `<span class="badge ${status === "COMPLETED" ? "badge-teal" : status === "PACKING" ? "badge-warm" : "badge-red"}">${esc(status[0] + status.slice(1).toLowerCase())}</span>`,
              )
              .join("")}</div></td></tr>`,
        )
        .join("")
    : '<tr class="table-empty"><td colspan="9"><strong>No matching orders.</strong><p>Try a wider date range or reset the filters.</p></td></tr>';
}

function updateStatCards(summary) {
  $("#statTotalOrders").textContent = summary.totalOrders.toLocaleString();
  $("#statTotalRevenue").textContent = Site.money(summary.totalRevenue);
  $("#statTotalCustomers").textContent =
    summary.totalCustomers.toLocaleString();
  $("#statAvgOrder").textContent = Site.money(summary.averageOrderValue);
  document.getElementById("tableNote").textContent =
    summary.totalOrders +
    " matching order" +
    (summary.totalOrders === 1 ? "" : "s");
}

function clearTable() {
  currentSummary = null;
  document.getElementById("exportBtn").disabled = true;
  document.getElementById("tableNote").textContent = "Sales results";
  const tbody = document.getElementById("summaryTableBody");
  const countEl = document.getElementById("resultCount");
  countEl.textContent = "No data loaded";
  tbody.innerHTML = `
    <tr>
      <td colspan="9" class="table-placeholder">
        <div class="placeholder-content">
          <div class="placeholder-icon">📊</div>
          <p>Use the filters above and click <strong>Search</strong> to load data.</p>
        </div>
      </td>
    </tr>`;

  // Reset stat cards
  [
    "statTotalOrders",
    "statTotalRevenue",
    "statTotalCustomers",
    "statAvgOrder",
  ].forEach((id) => {
    document.getElementById(id).textContent = "–";
  });
}

function resetFilters() {
  // Include the restored orders regardless of how old their dates are.
  document.getElementById("startDate").value = "";
  document.getElementById("endDate").value = "";
  document.getElementById("productCategory").value = "";
  document.getElementById("sortBy").value = "order_date";
  document.getElementById("genderFilter").value = "";
  document.getElementById("statusFilter").value = "COMPLETED";

  clearTable();
  Site.message(document.getElementById("message"), "");
  loadSummary();
}

function exportCSV() {
  if (!currentSummary?.rows.length) return;
  const headers = [
    "Customer",
    "Gender",
    "Age",
    "Product types",
    "Order statuses",
    "Orders",
    "Units",
    "Order value (SGD)",
    "Average order value (SGD)",
    "Latest order",
  ];
  const cell = (value) => {
    let text = String(value ?? "");
    if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = currentSummary.rows.map((r) => [
    r.customerName,
    r.gender,
    r.age,
    r.productTypes,
    r.orderStatuses,
    r.totalOrders,
    r.totalQuantity,
    r.totalSpending.toFixed(2),
    r.averageOrderValue.toFixed(2),
    r.latestOrderDate?.slice(0, 10) || "",
  ]);
  const csv =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    ),
    link = document.createElement("a");
  link.href = url;
  link.download = `hydromax-sales-${Site.today()}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  Site.toast("CSV prepared. Your browser will handle the download.");
}

function showMessage(el, msg, type) {
  Site.message(el, msg, type);
}
