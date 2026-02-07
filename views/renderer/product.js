// Complete product.js with barcode integration
// Pagination and filtering state
let currentPage = 1;
let pageSize = 10;
let allProducts = [];
let filteredProducts = [];
let searchTerm = "";
let unitFilter = "";
let sortBy = "name";
let sortOrder = "asc";

// Barcode integration state
let selectedPrinter = null;
let autoPrintEnabled = false;
let autoGenerateBarcodes = true;

// Export functions for use in main.js
export { loadData, submitData, initializeProductPage };

// Initialize the product page with barcode functionality
function initializeProductPage() {
  initializePagination();
  initializeBarcodeIntegration();
  loadData();

  // Add form submit listener
  const form = document.getElementById("productForm");
  if (form) {
    form.addEventListener("submit", submitData);
  }

  // Add bulk operations event listeners
  setupBulkOperations();

  // Add barcode-specific event listeners
  setupBarcodeEventListeners();
}

async function checkDatabaseSchema() {
  try {
    console.log("🔍 Checking database schema...");

    // Test a basic query that uses barcode
    const testResult = await window.electronAPI.invoke("db:fetchData");

    if (Array.isArray(testResult) && testResult.length > 0) {
      const firstProduct = testResult[0];
      const hasBarcode = firstProduct.hasOwnProperty("barcode");

      if (!hasBarcode) {
        console.warn("⚠️ Database schema outdated - missing barcode support");
        showDatabaseUpdateNotice();
      } else {
        console.log("✅ Database schema up to date");
      }
    }
  } catch (error) {
    console.error("Schema check error:", error);
    if (error.message && error.message.includes("no such column")) {
      showDatabaseUpdateNotice();
    }
  }
}

async function initializeBarcodeIntegration() {
  try {
    console.log("🔄 Initializing barcode integration...");

    // Get available printers - USE CONSISTENT API
    const printersResult = await window.electronAPI.invoke(
      "barcode:getAvailablePrinters"
    );
    if (printersResult && printersResult.availablePrinters) {
      populatePrinterDropdown(printersResult.availablePrinters);
    }

    // Load saved preferences
    loadBarcodePreferences();

    // Update barcode status
    updateBarcodeStatus();

    console.log("✅ Barcode integration initialized");
  } catch (error) {
    console.error("❌ Failed to initialize barcode integration:", error);
  }
}

// Fix 2: Consistent API usage in onPrinterSelect
async function onPrinterSelect(event) {
  const printerName = event.target.value;

  if (!printerName) {
    selectedPrinter = null;
    localStorage.removeItem("selectedBarcodeP");
    showAlertSuccess("Printer tanlanmadi");
    return;
  }

  try {
    // USE CONSISTENT API
    const result = await window.electronAPI.invoke(
      "barcode:setupPrinter",
      printerName
    );
    if (result && result.success) {
      selectedPrinter = printerName;
      localStorage.setItem("selectedBarcodeP", printerName);
      showAlertSuccess(`Printer sozlandi: ${printerName}`);
    } else {
      throw new Error(result?.error || "Printer sozlashda xatolik");
    }
  } catch (error) {
    showAlert(`Printer sozlashda xatolik: ${error.message}`);
    event.target.value = "";
    selectedPrinter = null;
  }
}

// Load saved barcode preferences
function loadBarcodePreferences() {
  // Load saved printer preference
  const savedPrinter = localStorage.getItem("selectedBarcodeP");
  if (savedPrinter) {
    selectedPrinter = savedPrinter;
    const printerSelect = document.getElementById("printer-select");
    if (printerSelect) {
      printerSelect.value = savedPrinter;
    }
  }

  // Load auto-print preference
  autoPrintEnabled = localStorage.getItem("autoPrintBarcodes") === "true";
  const autoPrintCheckbox = document.getElementById("auto-print-checkbox");
  if (autoPrintCheckbox) {
    autoPrintCheckbox.checked = autoPrintEnabled;
  }

  // Load auto-generate preference
  autoGenerateBarcodes =
    localStorage.getItem("autoGenerateBarcodes") !== "false";
  const autoGenerateCheckbox = document.getElementById(
    "auto-generate-checkbox"
  );
  if (autoGenerateCheckbox) {
    autoGenerateCheckbox.checked = autoGenerateBarcodes;
  }
}

// Populate printer dropdown
function populatePrinterDropdown(printers) {
  const printerSelect = document.getElementById("printer-select");
  if (!printerSelect) return;

  printerSelect.innerHTML = '<option value="">Printer tanlang...</option>';

  if (printers && printers.length > 0) {
    printers.forEach((printer) => {
      const option = document.createElement("option");
      option.value = printer;
      option.textContent = printer;
      printerSelect.appendChild(option);
    });
  } else {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Printer topilmadi";
    option.disabled = true;
    printerSelect.appendChild(option);
  }
}

async function generateAllBarcodes() {
  try {
    if (!confirm("Barcha mahsulotlar uchun barkod yaratilsinmi?")) {
      return;
    }

    console.log("🔢 Generating barcodes for all products...");
    showAlert("Barkodlar yaratilmoqda...", "info");

    const result = await window.electronAPI.invoke(
      "barcode:generateForAllProducts"
    );

    if (result.success) {
      const message = `${result.generated} ta yangi barkod yaratildi. ${result.skipped} ta mahsulotda barkod mavjud edi.`;
      showAlert(message, "success");

      if (result.errors > 0) {
        showAlert(
          `${result.errors} ta mahsulotda xatolik yuz berdi.`,
          "warning"
        );
      }

      await loadProducts(); // Refresh to show new barcodes
    } else {
      if (result.error && result.error.includes("no such column")) {
        showAlert(
          "Barkod funksiyasi uchun ma'lumotlar bazasi yangilanishi kerak.",
          "warning"
        );
      } else {
        showAlert(`Barkodlar yaratishda xatolik: ${result.error}`, "error");
      }
    }
  } catch (error) {
    console.error("Generate all barcodes error:", error);
    showAlert(`Barkodlar yaratishda xatolik: ${error.message}`, "error");
  }
}

// Setup barcode-specific event listeners
function setupBarcodeEventListeners() {
  // Printer selection
  const printerSelect = document.getElementById("printer-select");
  if (printerSelect) {
    printerSelect.addEventListener("change", onPrinterSelect);
  }

  // Refresh printers button
  const refreshPrintersBtn = document.getElementById("refresh-printers-btn");
  if (refreshPrintersBtn) {
    refreshPrintersBtn.addEventListener("click", refreshPrinters);
  }

  // Auto-print toggle
  const autoPrintCheckbox = document.getElementById("auto-print-checkbox");
  if (autoPrintCheckbox) {
    autoPrintCheckbox.addEventListener("change", onAutoPrintToggle);
  }

  // Auto-generate toggle
  const autoGenerateCheckbox = document.getElementById(
    "auto-generate-checkbox"
  );
  if (autoGenerateCheckbox) {
    autoGenerateCheckbox.addEventListener("change", onAutoGenerateToggle);
  }

  // Bulk barcode operations
  const generateAllBarcodesBtn = document.getElementById(
    "generate-all-barcodes-btn"
  );
  if (generateAllBarcodesBtn) {
    generateAllBarcodesBtn.addEventListener(
      "click",
      generateBarcodesForAllProducts
    );
  }

  const bulkPrintBtn = document.getElementById("bulk-print-barcodes-btn");
  if (bulkPrintBtn) {
    bulkPrintBtn.addEventListener("click", bulkPrintSelectedBarcodes);
  }

  const testPrintBtn = document.getElementById("test-barcode-btn");
  if (testPrintBtn) {
    testPrintBtn.addEventListener("click", testBarcodePrint);
  }

  const exportBarcodesBtn = document.getElementById("export-barcodes-btn");
  if (exportBarcodesBtn) {
    exportBarcodesBtn.addEventListener("click", exportBarcodes);
  }
}

// Refresh printers list
async function refreshPrinters() {
  try {
    // USE CONSISTENT API
    const result = await window.electronAPI.invoke(
      "barcode:getAvailablePrinters"
    );
    if (result && result.availablePrinters) {
      populatePrinterDropdown(result.availablePrinters);
      showAlertSuccess("Printerlar ro'yxati yangilandi");
    } else {
      showAlert("Printerlar ro'yxatini yangilashda xatolik");
    }
  } catch (error) {
    showAlert(`Printerlar ro'yxatini yangilashda xatolik: ${error.message}`);
  }
}

// Handle auto-print toggle
function onAutoPrintToggle(event) {
  autoPrintEnabled = event.target.checked;
  localStorage.setItem("autoPrintBarcodes", autoPrintEnabled.toString());

  const message = autoPrintEnabled
    ? "Avtomatik chop etish yoqildi"
    : "Avtomatik chop etish o'chirildi";
  showAlertSuccess(message);
}

// Handle auto-generate toggle
function onAutoGenerateToggle(event) {
  autoGenerateBarcodes = event.target.checked;
  localStorage.setItem("autoGenerateBarcodes", autoGenerateBarcodes.toString());

  const message = autoGenerateBarcodes
    ? "Avtomatik barcode yaratish yoqildi"
    : "Avtomatik barcode yaratish o'chirildi";
  showAlertSuccess(message);
}

// Replace the loadProducts function in product.js with this corrected version
async function loadProducts() {
  try {
    console.log("📦 Loading products...");

    const data = await window.electronAPI.invoke("db:fetchData");

    if (!Array.isArray(data)) {
      console.error("Invalid data received:", data);
      showAlert("Mahsulotlarni yuklashda xatolik!", "error");
      return;
    }

    // FIX: Use correct variable name
    allProducts = data; // Changed from 'products = data'
    console.log(`✅ Loaded ${allProducts.length} products`);

    // Check if products have barcode support
    const hasBarcode =
      allProducts.length > 0 && allProducts[0].hasOwnProperty("barcode");
    if (!hasBarcode && allProducts.length > 0) {
      console.warn("⚠️ Products loaded without barcode support");
      showAlert(
        "Barkod funksiyasi mavjud emas. Ma'lumotlar bazasi yangilanishi kerak.",
        "info"
      );
    }

    // FIX: Call correct functions
    filterAndPaginate(); // Changed from displayProducts()
    updateBarcodeStatus(); // This was missing
  } catch (error) {
    console.error("Error loading products:", error);

    if (error.message && error.message.includes("no such column")) {
      showAlert(
        "Ma'lumotlar bazasi yangilanmoqda. Sahifani yangilang.",
        "warning"
      );
      // Auto-refresh after 3 seconds
      setTimeout(() => {
        window.location.reload();
      }, 3000);
    } else {
      showAlert("Mahsulotlarni yuklashda xatolik!", "error");
    }
  }
}

async function submitData(event) {
  console.log("📝 submitData called");

  if (event) {
    event.preventDefault();
    console.log("✅ Default form submission prevented");
  }

  // FIX 1: Correct submit button ID (your HTML has "submit-btn", not "submitData")
  const submitButton = document.getElementById("submit-btn");
  const form = document.getElementById("productForm");

  if (!form) {
    console.error("❌ Form not found!");
    showAlert("Forma topilmadi!", "error");
    return;
  }

  console.log("✅ Form found");

  // Disable submit button to prevent double submission
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Saqlanmoqda...";
    console.log("✅ Submit button disabled");
  } else {
    console.warn("⚠️ Submit button not found with ID 'submit-btn'");
  }

  try {
    // FIX 2: FormData field names must match HTML input 'name' attributes
    // Your HTML inputs have these IDs, so we need to get values directly
    const name = document.getElementById("name")?.value?.trim();
    const costPrice =
      parseFloat(document.getElementById("cost-price")?.value) || 0;
    const sellPrice = parseFloat(document.getElementById("sell-price")?.value);
    const quantity = parseFloat(document.getElementById("quantity")?.value);
    const unit = document.getElementById("unit")?.value;

    console.log("📊 Form data collected:", {
      name,
      costPrice,
      sellPrice,
      quantity,
      unit,
    });

    // Validate required fields
    if (!name || !sellPrice || !quantity || !unit) {
      console.warn("⚠️ Validation failed: missing required fields");
      showAlert("Barcha majburiy maydonlarni to'ldiring!", "error");
      return;
    }

    if (sellPrice <= 0 || quantity < 0) {
      console.warn("⚠️ Validation failed: invalid price or quantity");
      showAlert("Narx va miqdor musbat son bo'lishi kerak!", "error");
      return;
    }

    console.log("✅ Validation passed");
    console.log("📤 Submitting to database...");

    // Submit to database
    const result = await window.electronAPI.invoke(
      "db:insertData",
      name,
      costPrice,
      sellPrice,
      quantity,
      unit
    );

    console.log("📥 Database result:", result);

    if (result && result.error) {
      console.error("❌ Database error:", result.error);

      // Handle database errors gracefully
      if (result.error.includes("no such column")) {
        showAlert(
          "Ma'lumotlar bazasi yangilanmoqda. Iltimos, dasturni qayta ishga tushiring.",
          "warning"
        );
      } else {
        showAlert(`Mahsulot qo'shishda xatolik: ${result.error}`, "error");
      }
      return;
    }

    // Success
    console.log("✅ Product added successfully");
    showAlert(`${name} muvaffaqiyatli qo'shildi!`, "success");

    // Clear form
    form.reset();
    console.log("✅ Form cleared");

    // FIX 3: Call the correct function name
    await loadData(); // Changed from loadProducts() to loadData()
    console.log("✅ Data reloaded");

    // FIX 4: Check for correct auto-print checkbox ID
    const printAfterCreate = document.getElementById("print-after-create");
    if (result && result.id && printAfterCreate && printAfterCreate.checked) {
      console.log("🖨️ Auto-printing barcode for new product...");

      try {
        const printCopies =
          parseInt(document.getElementById("form-print-copies")?.value) || 1;
        const printResult = await printBarcodeForProduct(
          result.id,
          printCopies
        );

        if (printResult && printResult.success) {
          console.log("✅ Auto-print successful");
        } else {
          console.warn(
            "⚠️ Auto-print failed, but product was created successfully"
          );
        }
      } catch (printError) {
        console.error("Print error during auto-print:", printError);
        // Don't show error for auto-print failure since product was created successfully
      }
    }
  } catch (error) {
    console.error("❌ Submit error:", error);

    // Handle different error types
    if (error.message && error.message.includes("no such column")) {
      showAlert(
        "Ma'lumotlar bazasi sxemasi muammosi. Dasturni qayta ishga tushiring.",
        "error"
      );
    } else {
      showAlert(`Xatolik yuz berdi: ${error.message}`, "error");
    }
  } finally {
    // Re-enable submit button
    if (submitButton) {
      submitButton.disabled = false;
      // FIX 5: Use correct button text from HTML
      submitButton.textContent = "➕ Mahsulot qo'shish";
      console.log("✅ Submit button re-enabled");
    }
  }
}

// Print barcode for a product
async function printBarcodeForProduct(productId, copies = 1) {
  try {
    console.log(
      `🖨️ Attempting to print barcode for product ${productId}, copies: ${copies}`
    );

    // First check if barcode functionality is available
    const availabilityCheck = await window.electronAPI.invoke(
      "barcode:getAvailablePrinters"
    );

    if (!availabilityCheck.success) {
      showAlert("Barkod printer mavjud emas!", "warning");
      return { success: false, error: "Barcode printer not available" };
    }

    // Try to print the barcode
    const result = await window.electronAPI.invoke(
      "barcode:printProduct",
      productId,
      copies
    );

    if (result.success) {
      showAlert(
        `${result.productName} uchun barkod chop etildi: ${result.ean8Code}`,
        "success"
      );
      return result;
    } else {
      // Handle specific database errors
      if (result.error && result.error.includes("no such column")) {
        console.warn("Database schema issue detected:", result.error);
        showAlert(
          "Ma'lumotlar bazasi yangilanmoqda. Iltimos qayta urinib ko'ring.",
          "warning"
        );

        // Try to refresh the page after a short delay
        setTimeout(() => {
          window.location.reload();
        }, 2000);

        return { success: false, error: "Database schema needs update" };
      } else {
        showAlert(`Barkod chop etishda xatolik: ${result.error}`, "error");
        return result;
      }
    }
  } catch (error) {
    console.error("Print barcode error:", error);

    // Handle different types of errors
    if (error.message && error.message.includes("no such column")) {
      showAlert(
        "Ma'lumotlar bazasi sxemasi yangilanishi kerak. Dasturni qayta ishga tushiring.",
        "error"
      );
    } else {
      showAlert(`Barkod chop etishda xatolik: ${error.message}`, "error");
    }

    return { success: false, error: error.message };
  }
}

// Enhanced product display with barcode information
function displayProducts() {
  const list = document.getElementById("product-list");
  if (!list) return;

  list.innerHTML = "";

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredProducts.length);
  const currentProducts = filteredProducts.slice(startIndex, endIndex);

  if (currentProducts.length === 0) {
    list.innerHTML =
      '<div style="text-align: center; padding: 20px; color: #666;">Hech qanday mahsulot topilmadi</div>';
    return;
  }

  currentProducts.forEach((product) => {
    const item = document.createElement("div");
    item.classList.add("product-item");

    const price = Number(product.price);
    const quantity = Number(product.quantity);
    const totalPrice = price * quantity;
    const hasBarcode = product.barcode && product.barcode.length === 8;

    const formattedUnitPrice = price.toLocaleString("uz-UZ") + " so'm";
    const formattedTotalPrice = totalPrice.toLocaleString("uz-UZ") + " so'm";

    item.innerHTML = `
      <input type="checkbox" class="select-product" data-id="${product.id}" />
      <div class="product-info">
        <div class="product-name">Nomi: <strong>${product.name}</strong></div>
        <div>Miqdori: <strong>${quantity} ${product.unit}</strong></div>
        <div>Bir birlik narxi: <strong>${formattedUnitPrice}</strong></div>
        <div>Jami narxi: <strong>${formattedTotalPrice}</strong></div>
        <div class="barcode-info">
          ${
            hasBarcode
              ? `<span class="barcode-exists">📱 EAN8: <strong>${product.barcode}</strong></span>`
              : `<span class="barcode-missing">⚠️ Barcode yo'q</span>`
          }
          ${
            product.barcode_printed
              ? `<span class="barcode-printed">✅ Chop etilgan (${
                  product.barcode_print_count || 0
                } marta)</span>`
              : ""
          }
        </div>
        <div class="product-actions">
          <button class="delete-button" data-id="${
            product.id
          }">O'chirish</button>
          <button class="edit-button" data-id="${
            product.id
          }">O'zgartirish</button>
          ${
            hasBarcode
              ? `<button class="print-barcode-button" data-id="${product.id}">🖨️ Chop etish</button>`
              : `<button class="generate-barcode-button" data-id="${product.id}">📱 Barcode yaratish</button>`
          }
        </div>
      </div>
    `;

    list.appendChild(item);

    // Add existing event listeners
    const deleteBtn = item.querySelector(".delete-button");
    if (deleteBtn) {
      deleteBtn.addEventListener("click", () => deleteProduct(product.id));
    }

    const editBtn = item.querySelector(".edit-button");
    if (editBtn) {
      editBtn.addEventListener("click", () => editProduct(product.id));
    }

    // Add barcode-specific event listeners
    const printBarcodeBtn = item.querySelector(".print-barcode-button");
    if (printBarcodeBtn) {
      printBarcodeBtn.addEventListener("click", () => {
        showCopyPrompt((copies) => {
          if (copies && copies > 0) {
            handlePrintBarcode(product.id, copies);
          }
        });
      });
    }

    const generateBarcodeBtn = item.querySelector(".generate-barcode-button");
    if (generateBarcodeBtn) {
      generateBarcodeBtn.addEventListener("click", () => {
        handleGenerateBarcode(product.id);
      });
    }
  });
}

async function generateBarcodeForProduct(productId) {
  try {
    console.log(`🔢 Generating barcode for product ${productId}`);

    const result = await window.electronAPI.invoke(
      "barcode:generateForProduct",
      productId
    );

    if (result.success) {
      showAlert(`Barkod yaratildi: ${result.ean8Code}`, "success");
      await loadProducts(); // Refresh to show new barcode
      return result;
    } else {
      if (result.error && result.error.includes("no such column")) {
        showAlert(
          "Barkod funksiyasi uchun ma'lumotlar bazasi yangilanishi kerak.",
          "warning"
        );
      } else {
        showAlert(`Barkod yaratishda xatolik: ${result.error}`, "error");
      }
      return result;
    }
  } catch (error) {
    console.error("Generate barcode error:", error);
    showAlert(`Barkod yaratishda xatolik: ${error.message}`, "error");
    return { success: false, error: error.message };
  }
}

async function handleGenerateBarcode(productId) {
  try {
    // USE CONSISTENT API
    const result = await window.electronAPI.invoke(
      "barcode:generateForProduct",
      productId
    );

    if (result && result.success) {
      showAlertSuccess(`EAN8 barcode yaratildi: ${result.ean8Code}`);
      await loadData();
      updateBarcodeStatus();
    } else {
      showAlert(result?.error || "Barcode yaratishda xatolik");
    }
  } catch (error) {
    showAlert(`Barcode yaratishda xatolik: ${error.message}`);
    console.error("Generate barcode error:", error);
  }
}

// Handle barcode printing for existing product
async function handlePrintBarcode(productId, copies = 1) {
  if (!selectedPrinter) {
    showAlert("Iltimos, avval printer tanlang!");
    return;
  }

  try {
    await printBarcodeForProduct(productId, copies);
  } catch (error) {
    showAlert(`Chop etishda xatolik: ${error.message}`);
    console.error("Print barcode error:", error);
  }
}

async function generateBarcodesForAllProducts() {
  if (!confirm("Barcha mahsulotlar uchun barcode yaratilsinmi?")) {
    return;
  }

  try {
    setFormLoading(true);

    // USE CONSISTENT API
    const result = await window.electronAPI.invoke(
      "barcode:generateForAllProducts"
    );

    if (result && result.success) {
      showAlertSuccess(`${result.generated} ta yangi barcode yaratildi!`);
      await loadData();
      updateBarcodeStatus();
    } else {
      showAlert(result?.error || "Barcode yaratishda xatolik");
    }
  } catch (error) {
    showAlert(`Barcode yaratishda xatolik: ${error.message}`);
    console.error("Bulk generate error:", error);
  } finally {
    setFormLoading(false);
  }
}

function showInputDialog(message, defaultValue = "") {
  return new Promise((resolve) => {
    // Create modal dialog
    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      justify-content: center;
      align-items: center;
      z-index: 1000;
    `;

    const dialog = document.createElement("div");
    dialog.className = "input-dialog";
    dialog.style.cssText = `
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
      min-width: 300px;
      max-width: 500px;
    `;

    dialog.innerHTML = `
      <h3 style="margin-top: 0; margin-bottom: 15px;">${message}</h3>
      <input type="number" id="dialog-input" value="${defaultValue}" 
             style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 15px;">
      <div style="text-align: right;">
        <button id="dialog-cancel" style="margin-right: 10px; padding: 8px 15px; background: #6c757d; color: white; border: none; border-radius: 4px; cursor: pointer;">Bekor qilish</button>
        <button id="dialog-ok" style="padding: 8px 15px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;">OK</button>
      </div>
    `;

    modal.appendChild(dialog);
    document.body.appendChild(modal);

    const input = dialog.querySelector("#dialog-input");
    const okButton = dialog.querySelector("#dialog-ok");
    const cancelButton = dialog.querySelector("#dialog-cancel");

    input.focus();
    input.select();

    function closeDialog(value) {
      document.body.removeChild(modal);
      resolve(value);
    }

    okButton.addEventListener("click", () => {
      closeDialog(input.value);
    });

    cancelButton.addEventListener("click", () => {
      closeDialog(null);
    });

    input.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        closeDialog(input.value);
      } else if (e.key === "Escape") {
        closeDialog(null);
      }
    });

    // Close on outside click
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeDialog(null);
      }
    });
  });
}
async function bulkPrintSelectedBarcodes() {
  const checkboxes = document.querySelectorAll(
    'input[name="product-select"]:checked'
  );

  if (checkboxes.length === 0) {
    showAlert("Iltimos, kamida bitta mahsulotni tanlang.", "warning");
    return;
  }

  // Replace prompt() with a custom input dialog
  const copies = await showInputDialog("Necha nusxa chop etish kerak?", "1");

  if (!copies || isNaN(copies) || copies < 1) {
    showAlert("Yaroqli nusxa sonini kiriting.", "error");
    return;
  }

  const productIds = Array.from(checkboxes).map((cb) => parseInt(cb.value));

  try {
    showAlert("Barkodlar chop etilmoqda...", "info");

    const result = await window.electronAPI.invoke(
      "barcode:bulkPrint",
      productIds,
      parseInt(copies)
    );

    if (result.success) {
      showAlert(
        `${result.successful}/${result.total} ta barkod muvaffaqiyatli chop etildi.`,
        "success"
      );

      if (result.successful < result.total) {
        console.warn(
          "Some prints failed:",
          result.results.filter((r) => !r.success)
        );
      }
    } else {
      showAlert(`Chop etishda xatolik: ${result.error}`, "error");
    }
  } catch (error) {
    console.error("Bulk print error:", error);
    showAlert("Barkodlarni chop etishda xatolik yuz berdi.", "error");
  }
}

async function testBarcodePrint() {
  if (!selectedPrinter) {
    showAlert("Iltimos, avval printer tanlang!");
    return;
  }

  // Give user feedback that something is happening
  showAlertSuccess("Test yorlig'i printerga yuborilmoqda...");

  try {
    // USE CONSISTENT API
    const result = await window.electronAPI.invoke("barcode:printTestLabel");

    if (result && result.success) {
      showAlertSuccess("Test yorlig'i muvaffaqiyatli chop etildi!");
      console.log("Test print successful:", result);
    } else {
      // This will show the error from the main process
      throw new Error(
        result?.error || "Test yorlig'ini chop etishda noma'lum xatolik"
      );
    }
  } catch (error) {
    showAlert(`Test chop etish xatoligi: ${error.message}`);
    console.error("Test print error:", error);
  }
}

// Export barcodes to CSV
function exportBarcodes() {
  const productsWithBarcodes = filteredProducts.filter((p) => p.barcode);

  if (productsWithBarcodes.length === 0) {
    showAlert("Barcode'li mahsulotlar yo'q!");
    return;
  }

  const headers = ["Nomi", "EAN8 Barcode", "Miqdori", "Narxi", "Chop etilgan"];
  const csvContent = [
    headers.join(","),
    ...productsWithBarcodes.map((product) => {
      return [
        `"${product.name}"`,
        product.barcode,
        product.quantity,
        product.price,
        product.barcode_printed ? "Ha" : "Yo'q",
      ].join(",");
    }),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `barcode_royxati_${new Date().toISOString().split("T")[0]}.csv`
  );
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  showAlertSuccess("Barcode ro'yxati CSV formatda yuklab olindi!");
}

// Update barcode status display
function updateBarcodeStatus() {
  const withBarcode = allProducts.filter((p) => p.barcode).length;
  const withoutBarcode = allProducts.filter((p) => !p.barcode).length;
  const printed = allProducts.filter((p) => p.barcode_printed).length;

  const withBarcodeEl = document.getElementById("barcode-count-with");
  const withoutBarcodeEl = document.getElementById("barcode-count-without");
  const printedEl = document.getElementById("barcode-count-printed");

  if (withBarcodeEl) withBarcodeEl.textContent = withBarcode;
  if (withoutBarcodeEl) withoutBarcodeEl.textContent = withoutBarcode;
  if (printedEl) printedEl.textContent = printed;
}

// Utility functions
function setFormLoading(loading) {
  const submitBtn = document.getElementById("submit-btn");
  const form = document.getElementById("productForm");

  if (loading) {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Qo'shilmoqda...";
    }
    if (form) {
      form.style.opacity = "0.7";
    }
  } else {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Qo'shish";
    }
    if (form) {
      form.style.opacity = "1";
    }
  }
}

function clearProductForm() {
  const fields = ["name", "cost-price", "sell-price", "quantity", "unit"];

  fields.forEach((fieldId) => {
    const field = document.getElementById(fieldId);
    if (field) {
      if (fieldId === "unit") {
        field.value = "ta";
      } else {
        field.value = "";
      }
    }
  });

  // Reset print copies to 1
  const printCopiesField = document.getElementById("form-print-copies");
  if (printCopiesField) {
    printCopiesField.value = "1";
  }
}

// Keep all existing functions from original product.js
function initializePagination() {
  // Search input
  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      searchTerm = e.target.value.toLowerCase();
      filterAndPaginate();
    });
  }

  // Unit filter
  const unitFilterEl = document.getElementById("unit-filter");
  if (unitFilterEl) {
    unitFilterEl.addEventListener("change", (e) => {
      unitFilter = e.target.value;
      filterAndPaginate();
    });
  }

  // Sort by
  const sortByEl = document.getElementById("sort-by");
  if (sortByEl) {
    sortByEl.addEventListener("change", (e) => {
      sortBy = e.target.value;
      filterAndPaginate();
    });
  }

  // Sort order
  const sortOrderEl = document.getElementById("sort-order");
  if (sortOrderEl) {
    sortOrderEl.addEventListener("change", (e) => {
      sortOrder = e.target.value;
      filterAndPaginate();
    });
  }

  // Page size selectors (both top and bottom)
  ["page-size", "page-size-bottom"].forEach((id) => {
    const element = document.getElementById(id);
    if (element) {
      element.addEventListener("change", (e) => {
        pageSize = parseInt(e.target.value);
        currentPage = 1;
        // Sync both selectors
        ["page-size", "page-size-bottom"].forEach((syncId) => {
          const syncEl = document.getElementById(syncId);
          if (syncEl) {
            syncEl.value = pageSize;
          }
        });
        filterAndPaginate();
      });
    }
  });

  // Pagination buttons (both top and bottom)
  setupPaginationButtons("");
  setupPaginationButtons("-bottom");
}

function setupPaginationButtons(suffix) {
  const firstPage = document.getElementById(`first-page${suffix}`);
  const prevPage = document.getElementById(`prev-page${suffix}`);
  const nextPage = document.getElementById(`next-page${suffix}`);
  const lastPage = document.getElementById(`last-page${suffix}`);

  if (firstPage) {
    firstPage.addEventListener("click", () => {
      currentPage = 1;
      filterAndPaginate();
    });
  }

  if (prevPage) {
    prevPage.addEventListener("click", () => {
      if (currentPage > 1) {
        currentPage--;
        filterAndPaginate();
      }
    });
  }

  if (nextPage) {
    nextPage.addEventListener("click", () => {
      const totalPages = Math.ceil(filteredProducts.length / pageSize);
      if (currentPage < totalPages) {
        currentPage++;
        filterAndPaginate();
      }
    });
  }

  if (lastPage) {
    lastPage.addEventListener("click", () => {
      const totalPages = Math.ceil(filteredProducts.length / pageSize);
      currentPage = totalPages;
      filterAndPaginate();
    });
  }
}

async function loadData() {
  try {
    // USE CONSISTENT API
    const data = await window.electronAPI.invoke("db:fetchData");
    allProducts = [...data].reverse();
    filterAndPaginate();
    updateBarcodeStatus();
  } catch (error) {
    console.error("Error loading data:", error);
    showAlert("Ma'lumotlarni yuklashda xatolik yuz berdi!");
  }
}

function filterAndPaginate() {
  // Filter products
  filteredProducts = allProducts.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(searchTerm);
    const matchesUnit = !unitFilter || product.unit === unitFilter;
    return matchesSearch && matchesUnit;
  });

  // Sort products
  filteredProducts.sort((a, b) => {
    let aValue, bValue;

    switch (sortBy) {
      case "name":
        aValue = a.name.toLowerCase();
        bValue = b.name.toLowerCase();
        break;
      case "price":
        aValue = Number(a.price);
        bValue = Number(b.price);
        break;
      case "quantity":
        aValue = Number(a.quantity);
        bValue = Number(b.quantity);
        break;
      case "total":
        aValue = Number(a.price) * Number(a.quantity);
        bValue = Number(b.price) * Number(b.quantity);
        break;
      default:
        aValue = a.name.toLowerCase();
        bValue = b.name.toLowerCase();
    }

    if (typeof aValue === "string") {
      return sortOrder === "asc"
        ? aValue.localeCompare(bValue)
        : bValue.localeCompare(aValue);
    } else {
      return sortOrder === "asc" ? aValue - bValue : bValue - aValue;
    }
  });

  // Reset to first page if current page is beyond available pages
  const totalPages = Math.ceil(filteredProducts.length / pageSize);
  if (currentPage > totalPages && totalPages > 0) {
    currentPage = 1;
  }

  displayProducts();
  updatePaginationControls();
}

function updatePaginationControls() {
  const totalItems = filteredProducts.length;
  const totalPages = Math.ceil(totalItems / pageSize);
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  // Update pagination info (both top and bottom)
  const infoText = `${startItem} dan ${endItem} gacha, jami ${totalItems} ta`;
  const infoEl = document.getElementById("pagination-info-text");
  const infoBottomEl = document.getElementById("pagination-info-text-bottom");

  if (infoEl) infoEl.textContent = infoText;
  if (infoBottomEl) infoBottomEl.textContent = infoText;

  // Update navigation buttons (both top and bottom)
  ["", "-bottom"].forEach((suffix) => {
    const firstBtn = document.getElementById(`first-page${suffix}`);
    const prevBtn = document.getElementById(`prev-page${suffix}`);
    const nextBtn = document.getElementById(`next-page${suffix}`);
    const lastBtn = document.getElementById(`last-page${suffix}`);

    if (firstBtn) firstBtn.disabled = currentPage <= 1;
    if (prevBtn) prevBtn.disabled = currentPage <= 1;
    if (nextBtn) nextBtn.disabled = currentPage >= totalPages;
    if (lastBtn) lastBtn.disabled = currentPage >= totalPages;

    // Update page numbers
    updatePageNumbers(suffix, totalPages);
  });
}

function updatePageNumbers(suffix, totalPages) {
  const pageNumbersContainer = document.getElementById(`page-numbers${suffix}`);
  if (!pageNumbersContainer) return;

  pageNumbersContainer.innerHTML = "";

  if (totalPages <= 1) return;

  // Calculate which page numbers to show
  let startPage = Math.max(1, currentPage - 2);
  let endPage = Math.min(totalPages, currentPage + 2);

  // Adjust if we're near the beginning or end
  if (currentPage <= 3) {
    endPage = Math.min(5, totalPages);
  }
  if (currentPage >= totalPages - 2) {
    startPage = Math.max(1, totalPages - 4);
  }

  // Add first page and ellipsis if needed
  if (startPage > 1) {
    addPageButton(1, suffix, totalPages);
    if (startPage > 2) {
      const ellipsis = document.createElement("span");
      ellipsis.textContent = "...";
      ellipsis.style.padding = "8px 4px";
      ellipsis.style.color = "#6c757d";
      pageNumbersContainer.appendChild(ellipsis);
    }
  }

  // Add page numbers
  for (let i = startPage; i <= endPage; i++) {
    addPageButton(i, suffix, totalPages);
  }

  // Add ellipsis and last page if needed
  if (endPage < totalPages) {
    if (endPage < totalPages - 1) {
      const ellipsis = document.createElement("span");
      ellipsis.textContent = "...";
      ellipsis.style.padding = "8px 4px";
      ellipsis.style.color = "#6c757d";
      pageNumbersContainer.appendChild(ellipsis);
    }
    addPageButton(totalPages, suffix, totalPages);
  }
}

function addPageButton(pageNum, suffix, totalPages) {
  const pageNumbersContainer = document.getElementById(`page-numbers${suffix}`);
  if (!pageNumbersContainer) return;

  const button = document.createElement("button");
  button.textContent = pageNum;
  button.className = pageNum === currentPage ? "active" : "";
  button.addEventListener("click", () => {
    currentPage = pageNum;
    filterAndPaginate();
  });
  pageNumbersContainer.appendChild(button);
}

function showAlert(message) {
  const alertBox = document.getElementById("custom-alert");
  if (!alertBox) return;

  alertBox.innerText = message;
  alertBox.style.display = "block";
  alertBox.style.backgroundColor = "red";
  alertBox.style.color = "white";
  setTimeout(() => {
    alertBox.style.display = "none";
  }, 3000);
}

function showCopyPrompt(callback) {
  // Prevent creating multiple modals
  if (document.getElementById("copy-prompt-modal")) return;

  // Create the modal background
  const modal = document.createElement("div");
  modal.id = "copy-prompt-modal";
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    background: rgba(0,0,0,0.5); z-index: 1050;
    display: flex; align-items: center; justify-content: center;
  `;

  // Create the modal content box
  modal.innerHTML = `
    <div style="background: white; padding: 25px; border-radius: 8px; box-shadow: 0 5px 15px rgba(0,0,0,0.3); text-align: center;">
      <h4>Chop etish nusxalari soni</h4>
      <input type="number" id="copy-prompt-input" value="1" min="1" max="100" style="padding: 10px; font-size: 1.2em; text-align: center; width: 100px; margin: 15px 0;">
      <div>
        <button id="copy-prompt-cancel" style="padding: 10px 20px; margin-right: 10px; border: 1px solid #ccc; border-radius: 4px; cursor: pointer;">Bekor qilish</button>
        <button id="copy-prompt-ok" style="padding: 10px 20px; border: none; background: #007bff; color: white; border-radius: 4px; cursor: pointer;">OK</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  // Focus the input field
  const input = document.getElementById("copy-prompt-input");
  input.focus();
  input.select();

  // Function to close the modal
  const closeModal = () => {
    document.body.removeChild(modal);
  };

  // Event listeners
  document.getElementById("copy-prompt-ok").addEventListener("click", () => {
    const copies = parseInt(input.value, 10) || 1;
    closeModal();
    callback(copies); // Send the value back
  });

  document
    .getElementById("copy-prompt-cancel")
    .addEventListener("click", () => {
      closeModal();
      callback(null); // Indicate cancellation
    });

  // Allow pressing Enter to confirm
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      document.getElementById("copy-prompt-ok").click();
    }
  });
}

function showAlertSuccess(message) {
  const alertBox = document.getElementById("custom-alert");
  if (!alertBox) return;

  alertBox.innerText = message;
  alertBox.style.display = "block";
  alertBox.style.backgroundColor = "green";
  alertBox.style.color = "white";
  alertBox.style.opacity = "0.7";
  setTimeout(() => {
    alertBox.style.display = "none";
  }, 3000);
}

async function deleteProduct(id) {
  try {
    // Get product name for confirmation
    const product = allProducts.find((p) => p.id == id);
    const productName = product ? product.name : "bu mahsulot";

    // Show confirmation dialog - same style as bulk delete
    if (!confirm(`"${productName}" mahsulotini o'chirishni tasdiqlaysizmi?`)) {
      return;
    }

    // USE CONSISTENT API
    await window.electronAPI.invoke("db:deleteProduct", id);
    showAlertSuccess("Mahsulot muvaffaqiyatli o'chirildi!");
    await loadData();
  } catch (error) {
    showAlert("O'chirishda xatolik: " + error.message);
    console.error("Delete Error:", error);
  }
}

function editProduct(productId) {
  const item = document
    .querySelector(`.edit-button[data-id="${productId}"]`)
    ?.closest(".product-item");

  if (!item) return;

  const name = item.querySelector(".product-name strong")?.textContent;
  const quantityText = item.querySelector(
    ".product-info div:nth-child(2) strong"
  )?.textContent;
  const unitMatch = quantityText?.match(/[a-zA-Z]+$/);
  const unit = unitMatch ? unitMatch[0] : "";
  const quantity = parseFloat(quantityText || "0");

  // Find current product data from allProducts array
  const currentProduct = allProducts.find((p) => p.id == productId);
  const costPrice = currentProduct?.cost_price || 0;
  const sellPrice = currentProduct?.sell_price || currentProduct?.price || 0;

  // Replace item content with inline form
  item.innerHTML = `
        <form class="edit-form">
            <input type="text" name="name" value="${name}" required />
            <input type="number" name="cost-price" value="${costPrice}" step="0.01" placeholder="Tan narxi" />
            <input type="number" name="sell-price" value="${sellPrice}" step="0.01" required placeholder="Sotuv narxi" />
            <input type="number" name="quantity" value="${quantity}" step="0.01" required />
            <select name="unit" required>
                ${["ta", "kg", "liter", "m", "m2", "pack"]
                  .map(
                    (u) =>
                      `<option value="${u}" ${
                        u === unit ? "selected" : ""
                      }>${u}</option>`
                  )
                  .join("")}
            </select>
            <button type="submit">Saqlash</button>
            <button type="button" class="cancel-edit">Bekor qilish</button>
        </form>
    `;

  // Handle submit
  const form = item.querySelector(".edit-form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const formData = new FormData(form);
      const updatedName = formData.get("name")?.toString().trim();
      const updatedCostPrice = Number(formData.get("cost-price")) || 0;
      const updatedSellPrice = Number(formData.get("sell-price"));
      const updatedQuantity = Number(formData.get("quantity"));
      const updatedUnit = formData.get("unit")?.toString();

      if (
        !updatedName ||
        isNaN(updatedSellPrice) ||
        isNaN(updatedQuantity) ||
        !updatedUnit ||
        updatedSellPrice <= 0 ||
        updatedQuantity < 0
      ) {
        showAlert("Barcha maydonlar to'g'ri to'ldirilishi kerak");
        return;
      }

      try {
        // USE CONSISTENT API
        const result = await window.electronAPI.invoke(
          "db:updateProduct",
          productId,
          updatedName,
          updatedCostPrice,
          updatedSellPrice,
          updatedQuantity,
          updatedUnit
        );

        if (result.error) {
          showAlert("Ma'lumotni yangilashda xatolik: " + result.error);
          return;
        }

        showAlertSuccess("Mahsulot muvaffaqiyatli yangilandi!");
        await loadData();
      } catch (error) {
        showAlert("Yangilashda xatolik: " + error.message);
        console.error("Update Error:", error);
      }
    });
  }

  // Handle cancel
  const cancelBtn = item.querySelector(".cancel-edit");
  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => {
      loadData(); // Reload data to restore original view
    });
  }
}

// Setup bulk operations
function setupBulkOperations() {
  const selectAllCheckbox = document.getElementById("select-all-checkbox");
  if (selectAllCheckbox) {
    selectAllCheckbox.addEventListener("change", selectAllProducts);
  }

  const deleteSelectedBtn = document.getElementById("delete-selected-btn");
  if (deleteSelectedBtn) {
    deleteSelectedBtn.addEventListener("click", deleteSelectedProducts);
  }

  const exportCsvBtn = document.getElementById("export-csv-btn");
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener("click", exportToCSV);
  }

  const showStatsBtn = document.getElementById("show-stats-btn");
  if (showStatsBtn) {
    showStatsBtn.addEventListener("click", displayStatistics);
  }
}

// Bulk operations
function selectAllProducts() {
  const checkboxes = document.querySelectorAll(".select-product");
  const selectAllCheckbox = document.getElementById("select-all-checkbox");
  const shouldCheck = selectAllCheckbox.checked;

  checkboxes.forEach((cb) => {
    cb.checked = shouldCheck;
  });
}

function getSelectedProductIds() {
  const checkboxes = document.querySelectorAll(".select-product:checked");
  return Array.from(checkboxes).map((cb) => cb.dataset.id);
}

async function deleteSelectedProducts() {
  const selectedIds = getSelectedProductIds();

  if (selectedIds.length === 0) {
    showAlert("Bironta mahsulot tanlanmagan!");
    return;
  }

  if (
    !confirm(`${selectedIds.length} ta mahsulotni o'chirishni tasdiqlaysizmi?`)
  ) {
    return;
  }

  try {
    for (const id of selectedIds) {
      // USE CONSISTENT API
      await window.electronAPI.invoke("db:deleteProduct", id);
    }
    showAlertSuccess(
      `${selectedIds.length} ta mahsulot muvaffaqiyatli o'chirildi!`
    );
    await loadData();
  } catch (error) {
    showAlert("O'chirishda xatolik: " + error.message);
    console.error("Bulk Delete Error:", error);
  }
}

// Export data functionality
function exportToCSV() {
  if (filteredProducts.length === 0) {
    showAlert("Export qilish uchun mahsulotlar yo'q!");
    return;
  }

  const headers = [
    "Nomi",
    "Miqdori",
    "Birlik",
    "Bir birlik narxi",
    "Jami narxi",
    "Barcode",
  ];
  const csvContent = [
    headers.join(","),
    ...filteredProducts.map((product) => {
      const price = Number(product.price);
      const quantity = Number(product.quantity);
      const total = price * quantity;

      return [
        `"${product.name}"`,
        quantity,
        product.unit,
        price,
        total,
        product.barcode || "Yo'q",
      ].join(",");
    }),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `mahsulotlar_${new Date().toISOString().split("T")[0]}.csv`
  );
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  showAlertSuccess("Ma'lumotlar CSV formatda yuklab olindi!");
}

// Statistics
function calculateStatistics() {
  if (filteredProducts.length === 0) return null;

  const totalProducts = filteredProducts.length;
  const totalValue = filteredProducts.reduce((sum, product) => {
    return sum + Number(product.price) * Number(product.quantity);
  }, 0);

  const averagePrice =
    filteredProducts.reduce((sum, product) => {
      return sum + Number(product.price);
    }, 0) / totalProducts;

  const unitStats = filteredProducts.reduce((stats, product) => {
    stats[product.unit] = (stats[product.unit] || 0) + 1;
    return stats;
  }, {});

  // Add barcode statistics
  const productsWithBarcodes = filteredProducts.filter((p) => p.barcode).length;
  const productsWithoutBarcodes = totalProducts - productsWithBarcodes;
  const printedBarcodes = filteredProducts.filter(
    (p) => p.barcode_printed
  ).length;

  return {
    totalProducts,
    totalValue,
    averagePrice,
    unitStats,
    productsWithBarcodes,
    productsWithoutBarcodes,
    printedBarcodes,
  };
}

function displayStatistics() {
  const stats = calculateStatistics();
  if (!stats) {
    showAlert("Statistika ko'rsatish uchun mahsulotlar yo'q!");
    return;
  }

  const statsHtml = `
        <div class="statistics">
            <h3>📊 Statistika</h3>
            <p>Jami mahsulotlar: ${stats.totalProducts} ta</p>
            <p>Jami qiymat: ${stats.totalValue.toLocaleString("uz-UZ")} so'm</p>
            <p>O'rtacha narx: ${stats.averagePrice.toLocaleString(
              "uz-UZ"
            )} so'm</p>
            
            <h4>📱 Barcode statistikasi:</h4>
            <p>Barcode bor: ${stats.productsWithBarcodes} ta</p>
            <p>Barcode yo'q: ${stats.productsWithoutBarcodes} ta</p>
            <p>Chop etilgan: ${stats.printedBarcodes} ta</p>
            
            <h4>📦 Birliklar bo'yicha:</h4>
            ${Object.entries(stats.unitStats)
              .map(([unit, count]) => `<p>${unit}: ${count} ta</p>`)
              .join("")}
        </div>
    `;

  // Create modal or display in designated area
  const statsContainer = document.getElementById("statistics-container");
  if (statsContainer) {
    statsContainer.innerHTML = statsHtml;
    statsContainer.style.display = "block";
  } else {
    // Create temporary modal
    const modal = document.createElement("div");
    modal.style.cssText =
      "position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 1000; display: flex; align-items: center; justify-content: center;";

    modal.innerHTML = `
            <div style="background: white; padding: 20px; border-radius: 8px; max-width: 400px; width: 90%;">
                ${statsHtml}
                <button class="close-modal-btn" style="margin-top: 15px; padding: 8px 16px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;">Yopish</button>
            </div>
        `;

    // Add event listener to close button
    modal.querySelector(".close-modal-btn").addEventListener("click", () => {
      document.body.removeChild(modal);
    });

    // Close on background click
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        document.body.removeChild(modal);
      }
    });

    document.body.appendChild(modal);
  }
}
