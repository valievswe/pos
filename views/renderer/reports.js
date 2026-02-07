// Reports management variables
let currentTab = "financial";
let currentDateRange = { startDate: null, endDate: null };
let financialData = null;
let inventoryData = null;
let movementsData = null;

// Export functions for use in main.js
export { initializeReportsPage, loadReportsData };

// Initialize the reports page
function initializeReportsPage() {
  setupEventListeners();
  setDefaultDates();
  loadReportsData();
}

// Setup all event listeners
function setupEventListeners() {
  // Tab navigation
  const tabButtons = document.querySelectorAll(".report-tab");
  tabButtons.forEach((tab) => {
    tab.addEventListener("click", (e) => {
      switchTab(e.target.dataset.tab);
    });
  });

  // Date filter buttons
  const applyFilterBtn = document.getElementById("apply-filter-btn");
  if (applyFilterBtn) {
    applyFilterBtn.addEventListener("click", applyDateFilter);
  }

  const clearFilterBtn = document.getElementById("clear-filter-btn");
  if (clearFilterBtn) {
    clearFilterBtn.addEventListener("click", clearDateFilter);
  }

  const thisMonthBtn = document.getElementById("this-month-btn");
  if (thisMonthBtn) {
    thisMonthBtn.addEventListener("click", setThisMonth);
  }

  const lastMonthBtn = document.getElementById("last-month-btn");
  if (lastMonthBtn) {
    lastMonthBtn.addEventListener("click", setLastMonth);
  }

  // Export buttons
  const exportFinancialBtn = document.getElementById("export-financial-btn");
  if (exportFinancialBtn) {
    exportFinancialBtn.addEventListener("click", exportFinancialReport);
  }

  const exportInventoryBtn = document.getElementById("export-inventory-btn");
  if (exportInventoryBtn) {
    exportInventoryBtn.addEventListener("click", exportInventoryReport);
  }
}

// Set default dates (current month)
function setDefaultDates() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  const startDateInput = document.getElementById("report-start-date");
  const endDateInput = document.getElementById("report-end-date");

  if (startDateInput && endDateInput) {
    startDateInput.value = firstDay.toISOString().split("T")[0];
    endDateInput.value = lastDay.toISOString().split("T")[0];

    currentDateRange = {
      startDate: startDateInput.value,
      endDate: endDateInput.value,
    };
  }
}

// Switch between tabs
function switchTab(tabName) {
  // Update tab buttons
  document.querySelectorAll(".report-tab").forEach((tab) => {
    tab.classList.remove("active");
  });
  document.querySelector(`[data-tab="${tabName}"]`).classList.add("active");

  // Update sections
  document.querySelectorAll(".report-section").forEach((section) => {
    section.classList.remove("active");
  });

  const targetSection = document.getElementById(`${tabName}-report`);
  if (targetSection) {
    targetSection.classList.add("active");
  }

  currentTab = tabName;

  // Load specific data if needed
  switch (tabName) {
    case "financial":
      if (!financialData) loadFinancialReport();
      break;
    case "inventory":
      if (!inventoryData) loadInventoryReport();
      break;
    case "movements":
      if (!movementsData) loadMovementsReport();
      break;
    case "comparison":
      loadComparisonReport();
      break;
  }
}

// Load all reports data
async function loadReportsData() {
  showAlert("Ma'lumotlar yuklanmoqda...", "info");

  try {
    await Promise.all([
      loadFinancialReport(),
      loadInventoryReport(),
      loadMovementsReport(),
    ]);

    hideAlert();
  } catch (error) {
    console.error("Error loading reports:", error);
    showAlert("Hisobotlarni yuklashda xatolik yuz berdi!");
  }
}

// Load financial report
async function loadFinancialReport() {
  try {
    const result = await window.api.reports.getFinancialReport(
      currentDateRange.startDate,
      currentDateRange.endDate
    );

    if (result.success) {
      financialData = result.data;
      displayFinancialReport();
    }
  } catch (error) {
    console.error("Error loading financial report:", error);
    showAlert("Moliyaviy hisobotni yuklashda xatolik!");
  }
}

// Display financial report
function displayFinancialReport() {
  if (!financialData) return;

  const { summary, byProduct, dailySummary } = financialData;

  // Update summary cards
  document.getElementById("total-revenue").textContent = `${(
    summary.total_revenue || 0
  ).toLocaleString("uz-UZ")} so'm`;
  document.getElementById("total-cost").textContent = `${(
    summary.total_cost || 0
  ).toLocaleString("uz-UZ")} so'm`;
  document.getElementById("total-profit").textContent = `${(
    summary.total_profit || 0
  ).toLocaleString("uz-UZ")} so'm`;
  document.getElementById("total-transactions").textContent =
    summary.total_transactions || 0;

  // Calculate profit margin safely
  let profitMargin = 0;
  if (summary.total_revenue && summary.total_revenue > 0) {
    profitMargin = (
      ((summary.total_profit || 0) / summary.total_revenue) *
      100
    ).toFixed(1);
  }
  document.getElementById("profit-margin").textContent = `${profitMargin}%`;

  // Display products table
  displayProductsTable(byProduct);

  // Display daily summary
  displayDailySummary(dailySummary);
}

// Display products performance table
function displayProductsTable(products) {
  const tbody = document.getElementById("products-table-body");
  if (!tbody) return;

  tbody.innerHTML = "";

  if (products.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="7" class="no-data">Ma\'lumot topilmadi</td></tr>';
    return;
  }

  products.forEach((product) => {
    const profitClass =
      product.total_profit > 0
        ? "profit-positive"
        : product.total_profit < 0
        ? "profit-negative"
        : "profit-neutral";

    // Calculate profit percentage safely
    let profitPercentage = 0;
    if (product.total_revenue && product.total_revenue > 0) {
      profitPercentage = (
        (product.total_profit / product.total_revenue) *
        100
      ).toFixed(1);
    }

    const row = document.createElement("tr");
    row.innerHTML = `
            <td>${product.product_name}</td>
            <td>${product.sale_count}</td>
            <td>${product.total_quantity}</td>
            <td>${(product.total_cost || 0).toLocaleString("uz-UZ")} so'm</td>
            <td>${(product.total_revenue || 0).toLocaleString(
              "uz-UZ"
            )} so'm</td>
            <td class="${profitClass}">${(
      product.total_profit || 0
    ).toLocaleString("uz-UZ")} so'm</td>
            <td class="${profitClass}">${profitPercentage}%</td>
        `;
    tbody.appendChild(row);
  });
}

// Display daily summary
function displayDailySummary(dailyData) {
  const tbody = document.getElementById("daily-table-body");
  if (!tbody) return;

  tbody.innerHTML = "";

  if (dailyData.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="5" class="no-data">Ma\'lumot topilmadi</td></tr>';
    return;
  }

  dailyData.forEach((day) => {
    const profitClass =
      day.daily_profit > 0
        ? "profit-positive"
        : day.daily_profit < 0
        ? "profit-negative"
        : "profit-neutral";

    const row = document.createElement("tr");
    row.innerHTML = `
            <td>${new Date(day.sale_date).toLocaleDateString("uz-UZ")}</td>
            <td>${day.transaction_count}</td>
            <td>${day.daily_cost.toLocaleString("uz-UZ")} so'm</td>
            <td>${day.daily_revenue.toLocaleString("uz-UZ")} so'm</td>
            <td class="${profitClass}">${day.daily_profit.toLocaleString(
      "uz-UZ"
    )} so'm</td>
        `;
    tbody.appendChild(row);
  });
}

// Load inventory report
async function loadInventoryReport() {
  try {
    const result = await window.api.reports.getInventoryReport();

    if (result.success) {
      inventoryData = result.data;
      displayInventoryReport();
    }
  } catch (error) {
    console.error("Error loading inventory report:", error);
    showAlert("Ombor hisobotini yuklashda xatolik!");
  }
}

// Display inventory report
function displayInventoryReport() {
  if (!inventoryData) return;

  const { inventory, totals } = inventoryData;

  // Update inventory summary cards
  document.getElementById("total-products").textContent = totals.totalProducts;
  document.getElementById("out-of-stock").textContent = totals.outOfStock;
  document.getElementById("low-stock").textContent = totals.lowStock;
  document.getElementById(
    "inventory-value"
  ).textContent = `${totals.totalCostValue.toLocaleString("uz-UZ")} so'm`;

  // Display inventory table
  displayInventoryTable(inventory);
}

// Display inventory table
function displayInventoryTable(inventory) {
  const tbody = document.getElementById("inventory-table-body");
  if (!tbody) return;

  tbody.innerHTML = "";

  if (inventory.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="8" class="no-data">Ma\'lumot topilmadi</td></tr>';
    return;
  }

  inventory.forEach((item) => {
    const statusClass = `status-${item.stock_status.replace("_", "-")}`;
    const statusText =
      item.stock_status === "out_of_stock"
        ? "Tugagan"
        : item.stock_status === "low_stock"
        ? "Kam qolgan"
        : "Mavjud";

    const row = document.createElement("tr");
    row.innerHTML = `
            <td>${item.name}</td>
            <td>${item.quantity} ${item.unit}</td>
            <td>${item.cost_price.toLocaleString("uz-UZ")} so'm</td>
            <td>${item.sell_price.toLocaleString("uz-UZ")} so'm</td>
            <td>${(item.inventory_cost_value || 0).toLocaleString(
              "uz-UZ"
            )} so'm</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td>${item.total_sold_ever}</td>
            <td>${
              item.last_sale_date
                ? new Date(item.last_sale_date).toLocaleDateString("uz-UZ")
                : "Hech qachon"
            }</td>
        `;
    tbody.appendChild(row);
  });
}

// Load movements report
async function loadMovementsReport() {
  try {
    const result = await window.api.reports.getStockMovements(
      null,
      currentDateRange.startDate,
      currentDateRange.endDate
    );

    if (result.success) {
      movementsData = result.data;
      displayMovementsReport();
    }
  } catch (error) {
    console.error("Error loading movements report:", error);
    showAlert("Harakat tarixini yuklashda xatolik!");
  }
}

// Display movements report
function displayMovementsReport() {
  if (!movementsData) return;

  const tbody = document.getElementById("movements-table-body");
  if (!tbody) return;

  tbody.innerHTML = "";

  if (movementsData.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="7" class="no-data">Ma\'lumot topilmadi</td></tr>';
    return;
  }

  movementsData.forEach((movement) => {
    const changeClass =
      movement.quantity_change > 0 ? "profit-positive" : "profit-negative";
    const changeSign = movement.quantity_change > 0 ? "+" : "";

    const typeMap = {
      purchase: "Xarid",
      sale: "Sotuv",
      adjustment: "Tuzatish",
      initial: "Boshlang'ich",
    };

    const row = document.createElement("tr");
    row.innerHTML = `
            <td>${new Date(movement.created_date).toLocaleDateString(
              "uz-UZ"
            )}</td>
            <td>${movement.product_name}</td>
            <td>${
              typeMap[movement.movement_type] || movement.movement_type
            }</td>
            <td class="${changeClass}">${changeSign}${
      movement.quantity_change
    } ${movement.unit || ""}</td>
            <td>${movement.old_quantity} ${movement.unit || ""}</td>
            <td>${movement.new_quantity} ${movement.unit || ""}</td>
            <td>${movement.notes || "-"}</td>
        `;
    tbody.appendChild(row);
  });
}

// Load comparison report
async function loadComparisonReport() {
  try {
    // Get current period data
    const currentResult = await window.api.reports.getFinancialReport(
      currentDateRange.startDate,
      currentDateRange.endDate
    );

    // Get previous period data
    const daysDiff = Math.ceil(
      (new Date(currentDateRange.endDate) -
        new Date(currentDateRange.startDate)) /
        (1000 * 60 * 60 * 24)
    );
    const prevEndDate = new Date(currentDateRange.startDate);
    prevEndDate.setDate(prevEndDate.getDate() - 1);
    const prevStartDate = new Date(prevEndDate);
    prevStartDate.setDate(prevStartDate.getDate() - daysDiff);

    const previousResult = await window.api.reports.getFinancialReport(
      prevStartDate.toISOString().split("T")[0],
      prevEndDate.toISOString().split("T")[0]
    );

    if (currentResult.success && previousResult.success) {
      displayComparisonReport(
        currentResult.data.summary,
        previousResult.data.summary
      );
    }
  } catch (error) {
    console.error("Error loading comparison report:", error);
    showAlert("Taqqoslash hisobotini yuklashda xatolik!");
  }
}

// Display comparison report
function displayComparisonReport(current, previous) {
  const tbody = document.getElementById("comparison-table-body");
  if (!tbody) return;

  tbody.innerHTML = "";

  const metrics = [
    { key: "total_transactions", label: "Jami tranzaksiyalar" },
    { key: "total_revenue", label: "Jami daromad", format: "currency" },
    { key: "total_cost", label: "Jami xarajat", format: "currency" },
    { key: "total_profit", label: "Jami foyda", format: "currency" },
    { key: "avg_profit_per_sale", label: "O'rtacha foyda", format: "currency" },
  ];

  metrics.forEach((metric) => {
    const currentValue = current[metric.key] || 0;
    const previousValue = previous[metric.key] || 0;
    const change = currentValue - previousValue;
    const changePercent = previousValue
      ? ((change / previousValue) * 100).toFixed(1)
      : 0;

    const changeClass =
      change > 0
        ? "profit-positive"
        : change < 0
        ? "profit-negative"
        : "profit-neutral";
    const changeSign = change > 0 ? "+" : "";

    const formatValue = (value) => {
      if (metric.format === "currency") {
        return `${value.toLocaleString("uz-UZ")} so'm`;
      }
      return value.toString();
    };

    const row = document.createElement("tr");
    row.innerHTML = `
            <td>${metric.label}</td>
            <td>${formatValue(previousValue)}</td>
            <td>${formatValue(currentValue)}</td>
            <td class="${changeClass}">${changeSign}${formatValue(
      Math.abs(change)
    )}</td>
            <td class="${changeClass}">${changeSign}${changePercent}%</td>
        `;
    tbody.appendChild(row);
  });
}

// Date filter functions
function applyDateFilter() {
  const startDate = document.getElementById("report-start-date").value;
  const endDate = document.getElementById("report-end-date").value;

  if (!startDate || !endDate) {
    showAlert("Iltimos, boshlanish va tugash sanalarini kiriting!");
    return;
  }

  if (startDate > endDate) {
    showAlert("Boshlanish sanasi tugash sanasidan katta bo'lmasligi kerak!");
    return;
  }

  currentDateRange = { startDate, endDate };
  loadReportsData();
}

function clearDateFilter() {
  document.getElementById("report-start-date").value = "";
  document.getElementById("report-end-date").value = "";
  currentDateRange = { startDate: null, endDate: null };
  loadReportsData();
}

function setThisMonth() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  document.getElementById("report-start-date").value = firstDay
    .toISOString()
    .split("T")[0];
  document.getElementById("report-end-date").value = lastDay
    .toISOString()
    .split("T")[0];

  applyDateFilter();
}

function setLastMonth() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);

  document.getElementById("report-start-date").value = firstDay
    .toISOString()
    .split("T")[0];
  document.getElementById("report-end-date").value = lastDay
    .toISOString()
    .split("T")[0];

  applyDateFilter();
}

// Export functions
function exportFinancialReport() {
  if (!financialData) {
    showAlert("Eksport qilish uchun ma'lumot yo'q!");
    return;
  }

  const csvData = [
    ["Moliyaviy hisobot"],
    [""],
    ["Umumiy ma'lumotlar"],
    ["Ko'rsatkich", "Qiymat"],
    ["Jami tranzaksiyalar", financialData.summary.total_transactions || 0],
    [
      "Jami daromad",
      `${(financialData.summary.total_revenue || 0).toLocaleString(
        "uz-UZ"
      )} so'm`,
    ],
    [
      "Jami xarajat",
      `${(financialData.summary.total_cost || 0).toLocaleString("uz-UZ")} so'm`,
    ],
    [
      "Jami foyda",
      `${(financialData.summary.total_profit || 0).toLocaleString(
        "uz-UZ"
      )} so'm`,
    ],
    [""],
    ["Mahsulotlar bo'yicha"],
    [
      "Mahsulot nomi",
      "Sotuvlar soni",
      "Jami miqdor",
      "Jami xarajat",
      "Jami daromad",
      "Jami foyda",
      "Foyda foizi",
    ],
    ...financialData.byProduct.map((p) => [
      p.product_name,
      p.sale_count,
      p.total_quantity,
      `${p.total_cost.toLocaleString("uz-UZ")} so'm`,
      `${p.total_revenue.toLocaleString("uz-UZ")} so'm`,
      `${p.total_profit.toLocaleString("uz-UZ")} so'm`,
      `${((p.total_profit / p.total_revenue) * 100).toFixed(1)}%`,
    ]),
  ];

  downloadCSV(
    csvData,
    `moliyaviy_hisobot_${new Date().toISOString().split("T")[0]}.csv`
  );
}

function exportInventoryReport() {
  if (!inventoryData) {
    showAlert("Eksport qilish uchun ma'lumot yo'q!");
    return;
  }

  const csvData = [
    ["Ombor hisoboti"],
    [""],
    [
      "Mahsulot nomi",
      "Miqdor",
      "Tan narxi",
      "Sotuv narxi",
      "Ombor qiymati",
      "Holat",
      "Jami sotilgan",
      "Oxirgi sotuv",
    ],
    ...inventoryData.inventory.map((item) => [
      item.name,
      `${item.quantity} ${item.unit}`,
      `${item.cost_price.toLocaleString("uz-UZ")} so'm`,
      `${item.sell_price.toLocaleString("uz-UZ")} so'm`,
      `${(item.inventory_cost_value || 0).toLocaleString("uz-UZ")} so'm`,
      item.stock_status === "out_of_stock"
        ? "Tugagan"
        : item.stock_status === "low_stock"
        ? "Kam qolgan"
        : "Mavjud",
      item.total_sold_ever,
      item.last_sale_date
        ? new Date(item.last_sale_date).toLocaleDateString("uz-UZ")
        : "Hech qachon",
    ]),
  ];

  downloadCSV(
    csvData,
    `ombor_hisoboti_${new Date().toISOString().split("T")[0]}.csv`
  );
}

// Helper function to download CSV
function downloadCSV(data, filename) {
  const csvContent = data
    .map((row) => row.map((cell) => `"${cell}"`).join(","))
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  showAlertSuccess("Hisobot muvaffaqiyatli eksport qilindi!");
}

// Alert functions
function showAlert(message, type = "error") {
  const alertBox = document.getElementById("custom-alert");
  if (!alertBox) return;

  alertBox.innerText = message;
  alertBox.className =
    type === "success"
      ? "custom-alert success"
      : type === "info"
      ? "custom-alert info"
      : "custom-alert";
  alertBox.style.display = "block";

  if (type !== "info") {
    setTimeout(() => {
      alertBox.style.display = "none";
    }, 3000);
  }
}

function showAlertSuccess(message) {
  showAlert(message, "success");
}

function hideAlert() {
  const alertBox = document.getElementById("custom-alert");
  if (alertBox) {
    alertBox.style.display = "none";
  }
}
