// Original dashboard functions, with the frontend rendering filled in.
// Replace Preview.sales with the API when backend integration starts.
const $ = Site.$;
const esc = Site.escape;
let currentSummary = null;

document.addEventListener("DOMContentLoaded", () => {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");

  // Redirect non-admins away.
  if (!token || parseInt(role) !== 1) {
    Site.requireSession(true);
    return;
  }

  document.getElementById("summaryFilters").addEventListener("submit", (event) => {
    event.preventDefault();
    loadSummary();
  });
  document.getElementById("resetFilters").addEventListener("click", resetFilters);
  document.getElementById("exportBtn").addEventListener("click", exportCSV);
  resetFilters();
});

function formatDate(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}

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
    direction: ["customer_name", "status"].includes(document.getElementById("sortBy").value) ? "ASC" : "DESC"
  };
  const message = document.getElementById("message");
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    showMessage(message, "Start date must not be later than end date.", "error");
    return;
  }
  Site.message(message, "");
  try {
    currentSummary = Preview.sales(filters);
    renderTable(currentSummary.rows);
    updateStatCards(currentSummary.summary);
  } catch (error) {
    clearTable();
    showMessage(message, error.message, "error");
  }
}

function renderTable(rows) {
  document.getElementById("resultCount").textContent = rows.length + " customer" + (rows.length === 1 ? "" : "s");
  document.getElementById("exportBtn").disabled = !rows.length;
    $('#summaryTableBody').innerHTML=rows.length?rows.map(r => `<tr><td><div class="customer-cell">${Site.avatar(r.customer_name)}<div><strong>${esc(r.customer_name)}</strong><small title="${esc(r.product_types)}">${esc(r.product_types)}</small></div></div></td><td>${r.gender==='F'?'Female':'Male'}</td><td>${r.age}</td><td class="numeric">${r.total_orders}</td><td class="numeric">${r.total_quantity}</td><td class="numeric amount">${Site.money(r.total_spending)}</td><td class="numeric">${Site.money(r.average_order_value)}</td><td>${Site.date(r.latest_order_date)}</td><td><div class="table-statuses">${r.order_statuses.split(', ').map(status => `<span class="badge ${status==='COMPLETED'?'badge-teal':status==='PACKING'?'badge-warm':'badge-red'}">${esc(status[0]+status.slice(1).toLowerCase())}</span>`).join('')}</div></td></tr>`).join(''):'<tr class="table-empty"><td colspan="9"><strong>No matching orders.</strong><p>Try a wider date range or reset the filters.</p></td></tr>';
}

function updateStatCards(summary) {
    $('#statTotalOrders').textContent=summary.total_orders.toLocaleString();$('#statTotalRevenue').textContent=Site.money(summary.total_revenue);$('#statTotalCustomers').textContent=summary.total_customers.toLocaleString();$('#statAvgOrder').textContent=Site.money(summary.average_order_value);
  document.getElementById("tableNote").textContent = summary.total_orders + " matching order" + (summary.total_orders === 1 ? "" : "s");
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
  ["statTotalOrders", "statTotalRevenue", "statTotalCustomers", "statAvgOrder"]
    .forEach((id) => {
      document.getElementById(id).textContent = "–";
    });
}

function resetFilters() {
  const today = new Date();
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(today.getMonth() - 6);

  document.getElementById("startDate").value = formatDate(sixMonthsAgo);
  document.getElementById("endDate").value = formatDate(today);
  document.getElementById("productCategory").value = "";
  document.getElementById("sortBy").value = "order_date";
  document.getElementById("genderFilter").value = "";
  document.getElementById("statusFilter").value = "COMPLETED";

  clearTable();
  Site.message(document.getElementById("message"), "");
  loadSummary();
}

function exportCSV() {
    if(!currentSummary?.rows.length)return;
    const headers=['Customer','Gender','Age','Product types','Order statuses','Orders','Units','Order value (SGD)','Average order value (SGD)','Latest order'];
    const cell=value => {let text=String(value ?? '');if(/^[=+@\-\t\r]/.test(text))text="'"+text;return `"${text.replace(/"/g,'""')}"`;};
    const rows=currentSummary.rows.map(r => [r.customer_name,r.gender,r.age,r.product_types,r.order_statuses,r.total_orders,r.total_quantity,r.total_spending.toFixed(2),r.average_order_value.toFixed(2),r.latest_order_date.slice(0,10)]);
    const csv='\uFEFF'+[headers,...rows].map(row => row.map(cell).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})), link=document.createElement('a');link.href=url;link.download=`hydromax-sales-${Site.today()}.csv`;document.body.append(link);link.click();link.remove();setTimeout(() => URL.revokeObjectURL(url),1000);Site.toast('CSV prepared. Your browser will handle the download.');
}

function showMessage(el, msg, type) {
  Site.message(el, msg, type);
}
