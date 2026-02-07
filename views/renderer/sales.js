// Enhanced Sales Management Module with Barcode Support
let cart = [];
let availableProducts = [];
let allSales = [];
let filteredSales = [];
let currentTransaction = null;
let selectedReceiptPrinter = null;

// Export functions for use in main.js
export {
  initializeSalesPage,
  loadSalesData,
  processBarcode as handleBarcodeInput,
  processCheckout,
  clearCart,
};

// Initialize the sales page
function initializeSalesPage() {
  loadProducts();
  loadSalesData();
  loadStatistics();
  setupEventListeners();
  initializeCart();
  initializePrinters();
}

async function initializePrinters() {
  try {
    const result = await window.api.getAvailablePrinters();
    if (result.success && result.availablePrinters) {
      const printers = result.availablePrinters;
      const receiptSelect = document.getElementById("receipt-printer-select");

      if (receiptSelect) {
        receiptSelect.innerHTML =
          '<option value="">Printer tanlanmagan</option>';
        printers.forEach((printer) => {
          const option = document.createElement("option");
          option.value = printer;
          option.textContent = printer;
          receiptSelect.appendChild(option);
        });

        // Load saved receipt printer preference
        const savedPrinter = localStorage.getItem("selectedReceiptPrinter");
        if (savedPrinter && printers.includes(savedPrinter)) {
          receiptSelect.value = savedPrinter;
          selectedReceiptPrinter = savedPrinter;
        }
      }
    }
  } catch (error) {
    console.error("Failed to initialize printers:", error);
  }
}

// Setup all event listeners
function handleShortcuts(e) {
  // Prevent default for all function keys
  if (["F2", "F5", "F8"].includes(e.key)) {
    e.preventDefault();
  }

  switch (e.key) {
    case "F2":
      openProductModal();
      break;
    case "F5":
      clearCart();
      break;
    case "F8":
      const paymentInput = document.getElementById("payment-amount");
      if (paymentInput) paymentInput.focus();
      break;
    case "Escape":
      closeAllModals();
      const barcodeInput = document.getElementById("barcode-input");
      if (barcodeInput) barcodeInput.focus();
      break;
  }
}

function setupEventListeners() {
  const barcodeInput = document.getElementById("barcode-input");
  const paymentInput = document.getElementById("payment-amount");
  const cartContainer = document.getElementById("cart-items");
  const receiptSelect = document.getElementById("receipt-printer-select");

  if (barcodeInput) {
    barcodeInput.addEventListener("keypress", handleBarcodeKeypress);
    barcodeInput.addEventListener("paste", handleBarcodePaste);
    barcodeInput.focus();
  }

  if (paymentInput) {
    paymentInput.addEventListener("input", updateChangeDisplay);
    paymentInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        const checkoutBtn = document.getElementById("checkout-btn");
        if (checkoutBtn && !checkoutBtn.disabled) {
          processCheckout();
        }
      }
    });
  }

  if (cartContainer) {
    cartContainer.addEventListener("click", handleCartActions);
    cartContainer.addEventListener("change", handleCartActions);
  }

  if (receiptSelect) {
    receiptSelect.addEventListener("change", (event) => {
      selectedReceiptPrinter = event.target.value || null;
      if (selectedReceiptPrinter) {
        localStorage.setItem("selectedReceiptPrinter", selectedReceiptPrinter);
        showAlert(
          `Chek printeri sozlandi: ${selectedReceiptPrinter}`,
          "success"
        );
      } else {
        localStorage.removeItem("selectedReceiptPrinter");
      }
    });
  }

  // Add quick pay buttons event listeners
  const quickPayButtons = document.querySelectorAll(".quick-pay-btn");
  quickPayButtons.forEach((button) => {
    button.addEventListener("click", handleQuickPay);
  });

  document.addEventListener("keydown", handleShortcuts);
}

// Initialize cart from localStorage if available
function initializeCart() {
  const savedCart = localStorage.getItem("salesCart");
  if (savedCart) {
    try {
      cart = JSON.parse(savedCart);
      updateCartDisplay();
    } catch (error) {
      console.error("Error loading saved cart:", error);
      cart = [];
    }
  }
}

// Save cart to localStorage
function saveCart() {
  try {
    localStorage.setItem("salesCart", JSON.stringify(cart));
  } catch (error) {
    console.error("Error saving cart:", error);
  }
}

// Handle barcode keypress
async function handleBarcodeKeypress(event) {
  if (event.key === "Enter") {
    const barcode = event.target.value.trim();
    if (barcode) {
      await processBarcode(barcode);
      event.target.value = "";
    }
  }
}

// Handle barcode paste
async function handleBarcodePaste(event) {
  event.preventDefault();
  const pastedData = (event.clipboardData || window.clipboardData).getData(
    "text"
  );
  const barcode = pastedData.trim();
  if (barcode) {
    await processBarcode(barcode);
    event.target.value = "";
  }
}

// Process barcode input
async function processBarcode(barcode) {
  try {
    // Handle quantity modifier (*number)
    if (barcode.startsWith("*")) {
      const quantity = parseInt(barcode.substring(1));
      if (quantity > 0 && cart.length > 0) {
        updateLastItemQuantity(quantity);
        return;
      } else {
        showAlert("Noto'g'ri miqdor yoki savatcha bo'sh!", "error");
        return;
      }
    }

    // Find product by barcode
    const result = await window.api.findProductByBarcode(barcode);

    if (!result || !result.success) {
      showAlert(result?.error || `Mahsulot topilmadi: ${barcode}`, "error");
      return;
    }

    const product = result.data;
    if (product.quantity <= 0) {
      showAlert(`${product.name} omborda tugagan!`, "error");
      return;
    }

    addProductToCart(product);
  } catch (error) {
    console.error("Error processing barcode:", error);
    showAlert("Xatolik yuz berdi!", "error");
  }
}

// Add product to cart
function addProductToCart(product, quantity = 1) {
  try {
    const existingItem = cart.find((item) => item.productId === product.id);
    const unitPrice = product.sell_price || product.price || 0;

    if (existingItem) {
      const newQuantity = existingItem.quantity + quantity;
      if (newQuantity <= product.quantity) {
        existingItem.quantity = newQuantity;
        existingItem.total = existingItem.quantity * existingItem.unitPrice;
        showAlert(
          `${product.name} miqdori: ${existingItem.quantity} ${existingItem.unit}`,
          "info"
        );
      } else {
        showAlert(
          `Maksimal miqdor: ${product.quantity} ${product.unit}`,
          "error"
        );
        return;
      }
    } else {
      cart.push({
        productId: product.id,
        productName: product.name,
        barcode: product.barcode,
        quantity: quantity,
        unitPrice: unitPrice,
        total: quantity * unitPrice,
        maxQuantity: product.quantity,
        unit: product.unit,
        costPrice: product.cost_price || 0,
      });
      showAlert(`${product.name} savatchaga qo'shildi`, "success");
    }

    saveCart();
    updateCartDisplay();
  } catch (error) {
    console.error("Error adding product to cart:", error);
    showAlert("Mahsulotni qo'shishda xatolik!", "error");
  }
}

// Update last item quantity
function updateLastItemQuantity(quantity) {
  if (cart.length === 0) {
    showAlert("Savatcha bo'sh!", "error");
    return;
  }

  const lastItem = cart[cart.length - 1];
  if (quantity <= lastItem.maxQuantity) {
    lastItem.quantity = quantity;
    lastItem.total = lastItem.quantity * lastItem.unitPrice;
    saveCart();
    updateCartDisplay();
    showAlert(
      `${lastItem.productName} miqdori: ${quantity} ${lastItem.unit}`,
      "info"
    );
  } else {
    showAlert(
      `Maksimal miqdor: ${lastItem.maxQuantity} ${lastItem.unit}`,
      "error"
    );
  }
}

// Load available products
async function loadProducts() {
  try {
    const result = await window.api.sales.getProducts();
    if (result.success) {
      availableProducts = result.data;
      updateProductsCache();
    } else {
      throw new Error(result.error || "Failed to load products");
    }
  } catch (error) {
    console.error("Error loading products:", error);
    showAlert("Mahsulotlarni yuklashda xatolik yuz berdi!", "error");
  }
}

// Update products cache for faster search
function updateProductsCache() {
  availableProducts.forEach((product) => {
    product.searchText = `${product.name} ${
      product.barcode || ""
    }`.toLowerCase();
  });
}

async function processCheckout() {
  if (cart.length === 0) {
    showAlert("Savatcha bo'sh!", "error");
    return;
  }

  const totalAmount = cart.reduce((sum, item) => sum + item.total, 0);
  const paymentAmount =
    parseFloat(document.getElementById("payment-amount").value) || 0;

  if (paymentAmount < totalAmount) {
    showAlert(
      `To'lov summasi yetarli emas! Kamida ${totalAmount.toLocaleString(
        "uz-UZ"
      )} so'm`,
      "error"
    );
    return;
  }

  const checkoutBtn = document.getElementById("checkout-btn");
  if (checkoutBtn) checkoutBtn.disabled = true;

  try {
    // Process the cart sale
    const result = await window.api.sales.processCart(cart);

    if (!result.success) {
      throw new Error(result.error);
    }

    const change = paymentAmount - totalAmount;

    showAlert(
      `Sotuv muvaffaqiyatli! Qaytim: ${change.toLocaleString("uz-UZ")} so'm`,
      "success",
      5000
    );

    // Auto-print receipt if enabled
    const autoPrintCheckbox = document.getElementById("auto-print-receipt");
    if (autoPrintCheckbox && autoPrintCheckbox.checked) {
      await printReceipt(cart, totalAmount, paymentAmount, change);
    }

    clearCart();

    // Reload data
    await Promise.all([loadProducts(), loadStatistics(), loadSalesData()]);
  } catch (error) {
    console.error("Checkout error:", error);
    showAlert(`Xatolik: ${error.message}`, "error");
  } finally {
    if (checkoutBtn) checkoutBtn.disabled = false;
    const barcodeInput = document.getElementById("barcode-input");
    if (barcodeInput) barcodeInput.focus();
  }
}

// Clear cart
function clearCart() {
  if (cart.length > 0 && !confirm("Savatchani tozalashni tasdiqlaysizmi?")) {
    return;
  }

  cart = [];
  localStorage.removeItem("salesCart");
  updateCartDisplay();

  const paymentInput = document.getElementById("payment-amount");
  if (paymentInput) paymentInput.value = "";

  const changeDisplay = document.getElementById("change-display");
  if (changeDisplay) changeDisplay.style.display = "none";

  showAlert("Savatcha tozalandi", "info");
}

function handleCartActions(event) {
  const target = event.target;
  const action = target.dataset.action;

  if (!action) return;

  const index = parseInt(target.dataset.index, 10);
  const item = cart[index];

  if (!item) return;

  switch (action) {
    case "increase":
      if (item.quantity < item.maxQuantity) {
        item.quantity++;
        item.total = item.quantity * item.unitPrice;
        saveCart();
        updateCartDisplay();
      } else {
        showAlert(`Maksimal miqdorga yetildi: ${item.productName}`, "error");
      }
      break;

    case "decrease":
      if (item.quantity > 1) {
        item.quantity--;
        item.total = item.quantity * item.unitPrice;
        saveCart();
        updateCartDisplay();
      } else {
        removeFromCart(index);
      }
      break;

    case "remove":
      removeFromCart(index);
      break;

    case "update-qty":
      if (event.type === "change") {
        let newQuantity = parseFloat(target.value);
        if (isNaN(newQuantity) || newQuantity <= 0) {
          removeFromCart(index);
        } else if (newQuantity > item.maxQuantity) {
          showAlert(`Maksimal miqdor: ${item.maxQuantity}`, "error");
          target.value = item.maxQuantity;
          item.quantity = item.maxQuantity;
          item.total = item.quantity * item.unitPrice;
          saveCart();
          updateCartDisplay();
        } else {
          item.quantity = newQuantity;
          item.total = item.quantity * item.unitPrice;
          saveCart();
          updateCartDisplay();
        }
      }
      break;
  }
}

// Update cart display
function updateCartDisplay() {
  const cartContainer = document.getElementById("cart-items");
  const checkoutBtn = document.getElementById("checkout-btn");

  if (!cartContainer) return;

  if (cart.length === 0) {
    cartContainer.innerHTML = `
      <div class="empty-cart">
        <i class="cart-icon">🛒</i>
        <p>Savatcha bo'sh</p>
        <small>Mahsulot qo'shish uchun barkodni skanerlang</small>
      </div>`;
    if (checkoutBtn) checkoutBtn.disabled = true;
  } else {
    cartContainer.innerHTML = cart
      .map((item, index) => {
        const itemTotal = item.quantity * item.unitPrice;
        return `
          <div class="cart-item" data-index="${index}">
            <div class="item-info">
              <div class="item-name">${item.productName}</div>
              <div class="item-barcode">${item.barcode || "N/A"}</div>
            </div>
            <div class="item-quantity">
              <button data-action="decrease" data-index="${index}">➖</button>
              <input 
                type="number" 
                value="${item.quantity}" 
                min="0.01" 
                max="${item.maxQuantity}"
                step="0.01"
                data-action="update-qty"
                data-index="${index}"
              />
              <button data-action="increase" data-index="${index}">➕</button>
              <span class="unit">${item.unit}</span>
            </div>
            <div class="item-price">${item.unitPrice.toLocaleString(
              "uz-UZ"
            )} so'm</div>
            <div class="item-total">${itemTotal.toLocaleString(
              "uz-UZ"
            )} so'm</div>
            <button class="remove-btn" data-action="remove" data-index="${index}">×</button>
          </div>`;
      })
      .join("");
    if (checkoutBtn) checkoutBtn.disabled = false;
  }
  updateSummary();
}

// Remove from cart
function removeFromCart(index) {
  const item = cart[index];

  if (
    item &&
    confirm(`${item.productName}ni savatchadan o'chirishni tasdiqlaysizmi?`)
  ) {
    cart.splice(index, 1);
    saveCart();
    updateCartDisplay();
    showAlert(`${item.productName} o'chirildi`, "info");
  }
}

// Load sales data
async function loadSalesData() {
  try {
    const result = await window.api.sales.getAllSales();
    if (result.success) {
      allSales = result.data;
      filteredSales = [...allSales];
      displayRecentSales();
    } else {
      throw new Error(result.error || "Failed to load sales data");
    }
  } catch (error) {
    console.error("Error loading sales:", error);
  }
}

// Load statistics
async function loadStatistics() {
  try {
    const result = await window.api.sales.getStatistics();
    if (result.success) {
      const stats = result.data;

      const updateElement = (id, value) => {
        const element = document.getElementById(id);
        if (element) {
          element.textContent = value;
        }
      };

      updateElement("total-sales-count", stats.totalSales || 0);
      updateElement(
        "total-revenue",
        `${(stats.totalRevenue || 0).toLocaleString("uz-UZ")} so'm`
      );
      updateElement("today-sales", stats.todaySales || 0);
      updateElement(
        "today-revenue",
        `${(stats.todayRevenue || 0).toLocaleString("uz-UZ")} so'm`
      );

      if (stats.todayProfit !== undefined) {
        updateElement(
          "today-profit",
          `${stats.todayProfit.toLocaleString("uz-UZ")} so'm`
        );
      }
    } else {
      throw new Error(result.error || "Failed to load statistics");
    }
  } catch (error) {
    console.error("Error loading statistics:", error);
  }
}

// Display sales
function displayRecentSales() {
  const salesContainer = document.getElementById("recent-sales-list");
  if (!salesContainer) {
    console.error("Could not find element with ID 'recent-sales-list'");
    return;
  }

  const recentSales = allSales.slice(0, 10);

  if (recentSales.length === 0) {
    salesContainer.innerHTML =
      '<div class="no-sales">Hozircha sotuvlar yo\'q</div>';
    return;
  }

  salesContainer.innerHTML = `
    <div class="sales-list-header">
      <div>Vaqt</div>
      <div>Mahsulot</div>
      <div>Miqdor</div>
      <div>Narx</div>
      <div>Amal</div>
    </div>
    ${recentSales
      .map(
        (sale) => `
        <div class="sales-item">
          <div>${new Date(sale.sale_date).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}</div>
          <div>${sale.product_name}</div>
          <div>${sale.quantity_sold} ${sale.unit || ""}</div>
          <div>${sale.total_price.toLocaleString("uz-UZ")} so'm</div>
          <div class="sales-actions">
            <button onclick="deleteSale(${sale.id})">Bekor qilish</button>
          </div>
        </div>
      `
      )
      .join("")}
  `;
}

// Delete sale
window.deleteSale = async function (saleId) {
  if (
    !confirm(
      "Bu sotuvni bekor qilishni tasdiqlaysizmi? Mahsulot miqdori qaytariladi."
    )
  ) {
    return;
  }

  try {
    const result = await window.api.sales.deleteSale(saleId);
    if (result.success) {
      showAlert(
        "Sotuv bekor qilindi va mahsulot miqdori qaytarildi!",
        "success"
      );
      await Promise.all([loadProducts(), loadSalesData(), loadStatistics()]);
    } else {
      throw new Error(result.error || "Failed to delete sale");
    }
  } catch (error) {
    console.error("Error deleting sale:", error);
    showAlert("Sotuvni bekor qilishda xatolik: " + error.message, "error");
  }
};

// Update summary
function updateSummary() {
  let totalItems = 0;
  let totalQuantity = 0;
  let totalAmount = 0;

  // Recalculate everything
  for (const item of cart) {
    item.total = item.quantity * item.unitPrice;
    totalItems++;
    totalQuantity += item.quantity;
    totalAmount += item.total;
  }

  const updateElement = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };

  updateElement("total-items", `${totalItems} ta`);
  updateElement("total-quantity", totalQuantity.toFixed(2));
  updateElement("total-amount", `${totalAmount.toLocaleString("uz-UZ")} so'm`);
  updateElement("cart-items-count", totalItems);
  updateElement("cart-total", `${totalAmount.toLocaleString("uz-UZ")} so'm`);

  updateChangeDisplay();
}

// Update change display
function updateChangeDisplay() {
  const totalAmount = cart.reduce((sum, item) => sum + item.total, 0);
  const paymentInput = document.getElementById("payment-amount");
  const paymentAmount = parseFloat(paymentInput?.value || 0) || 0;
  const changeDisplay = document.getElementById("change-display");
  const changeAmount = document.getElementById("change-amount");

  if (changeDisplay && changeAmount) {
    if (paymentAmount > 0 && paymentAmount >= totalAmount) {
      const change = paymentAmount - totalAmount;
      changeAmount.textContent = `${change.toLocaleString("uz-UZ")} so'm`;
      changeDisplay.style.display = "block";
    } else {
      changeDisplay.style.display = "none";
    }
  }
}

// Quick pay buttons
function handleQuickPay(event) {
  const amount = parseInt(event.target.dataset.amount);
  const paymentInput = document.getElementById("payment-amount");
  if (paymentInput) {
    paymentInput.value = amount;
    updateChangeDisplay();
  }
}

// Product search modal functions
window.openProductModal = function () {
  const modal = document.getElementById("product-modal");
  if (modal) {
    modal.style.display = "block";
    loadProductList();
    const searchInput = document.getElementById("product-search");
    if (searchInput) searchInput.focus();
  }
};

window.closeProductModal = function () {
  const modal = document.getElementById("product-modal");
  if (modal) {
    modal.style.display = "none";
  }
  const searchInput = document.getElementById("product-search");
  if (searchInput) searchInput.value = "";
  const barcodeInput = document.getElementById("barcode-input");
  if (barcodeInput) barcodeInput.focus();
};

function loadProductList() {
  const productList = document.getElementById("product-list");
  if (!productList) return;

  productList.innerHTML = availableProducts
    .filter((p) => p.quantity > 0)
    .map((product) => {
      const price = product.sell_price || product.price || 0;
      return `
        <div class="product-item" onclick="addProductFromModal(${product.id})">
          <div>
            <div class="product-name">${product.name}</div>
            <div class="product-details">
              <span>Mavjud: ${product.quantity} ${product.unit}</span>
              <span>Barkod: ${product.barcode || "N/A"}</span>
            </div>
          </div>
          <div class="product-price">${price.toLocaleString("uz-UZ")} so'm</div>
        </div>
      `;
    })
    .join("");
}

window.filterProducts = function () {
  const searchInput = document.getElementById("product-search");
  const searchTerm = searchInput?.value.toLowerCase() || "";
  const productList = document.getElementById("product-list");
  if (!productList) return;

  const filtered = availableProducts.filter(
    (p) =>
      p.quantity > 0 &&
      (p.searchText || p.name.toLowerCase()).includes(searchTerm)
  );

  productList.innerHTML = filtered
    .map((product) => {
      const price = product.sell_price || product.price || 0;
      return `
        <div class="product-item" onclick="addProductFromModal(${product.id})">
          <div>
            <div class="product-name">${product.name}</div>
            <div class="product-details">
              <span>Mavjud: ${product.quantity} ${product.unit}</span>
              <span>Barkod: ${product.barcode || "N/A"}</span>
            </div>
          </div>
          <div class="product-price">${price.toLocaleString("uz-UZ")} so'm</div>
        </div>
      `;
    })
    .join("");
};

window.addProductFromModal = function (productId) {
  const product = availableProducts.find((p) => p.id === productId);
  if (product) {
    addProductToCart(product);
    closeProductModal();
  }
};

// Close all modals
function closeAllModals() {
  const modals = document.querySelectorAll(".modal");
  modals.forEach((modal) => {
    modal.style.display = "none";
  });
}

// Alert functions
function showAlert(message, type = "error", duration = 3000) {
  const alertBox = document.getElementById("custom-alert");
  if (!alertBox) {
    console.log(`Alert: ${message} (${type})`);
    return;
  }

  alertBox.textContent = message;
  alertBox.className = `custom-alert ${type}`;
  alertBox.style.display = "block";

  setTimeout(() => {
    alertBox.style.display = "none";
  }, duration);
}

async function printReceipt(cartData, total, payment, change) {
  if (!selectedReceiptPrinter) {
    showAlert(
      "Chekni chop etish uchun avval chek printerini tanlang!",
      "error"
    );
    return;
  }

  const receiptData = {
    cart: cartData.map((item) => ({
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
    total: total,
    payment: payment,
    change: change,
    shopName: "Mening Do'konim",
    date: new Date().toLocaleString("uz-UZ"),
  };

  try {
    const result = await window.api.sales.printReceipt(
      receiptData,
      selectedReceiptPrinter
    );

    if (result.success) {
      console.log("Receipt sent to printer successfully");
    } else {
      showAlert(`Chekni chop etishda xatolik: ${result.error}`, "error");
    }
  } catch (error) {
    console.error("Print receipt error:", error);
    showAlert(`Chekni chop etishda xatolik: ${error.message}`, "error");
  }
}

// Export barcode handler for external use
window.handleBarcodeInput = processBarcode;
window.processCheckout = processCheckout;
