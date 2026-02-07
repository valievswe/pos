const { contextBridge, ipcRenderer } = require("electron");

// Your existing API structure (keep this as is)
contextBridge.exposeInMainWorld("api", {
  // Product Management API
  loadHtml: (filename) => ipcRenderer.invoke("loadHtml", filename),
  fetchData: () => ipcRenderer.invoke("db:fetchData"),
  insertData: (name, costPrice, sellPrice, quantity, unit) =>
    ipcRenderer.invoke(
      "db:insertData",
      name,
      costPrice,
      sellPrice,
      quantity,
      unit
    ),
  deleteProduct: (id) => ipcRenderer.invoke("db:deleteProduct", id),
  updateProduct: (id, name, costPrice, sellPrice, quantity, unit) =>
    ipcRenderer.invoke(
      "db:updateProduct",
      id,
      name,
      costPrice,
      sellPrice,
      quantity,
      unit
    ),

  // Sales API methods (FIXED: Added missing thermal receipt functions)
  sales: {
    getProducts: () => ipcRenderer.invoke("sales:getProducts"),
    processSale: (productId, quantitySold, unitPrice) =>
      ipcRenderer.invoke(
        "sales:processSale",
        productId,
        quantitySold,
        unitPrice
      ),
    getAllSales: () => ipcRenderer.invoke("sales:getAllSales"),
    getStatistics: () => ipcRenderer.invoke("sales:getStatistics"),
    deleteSale: (saleId) => ipcRenderer.invoke("sales:deleteSale", saleId),
    getSalesByDateRange: (startDate, endDate) =>
      ipcRenderer.invoke("sales:getSalesByDateRange", startDate, endDate),
    processCart: (cart) => ipcRenderer.invoke("sales:processCart", cart),

    // FIXED: Thermal receipt printing functions
    printReceipt: (receiptData, printerName) =>
      ipcRenderer.invoke("sales:printReceipt", receiptData, printerName),
    getAvailablePrinters: () =>
      ipcRenderer.invoke("sales:getAvailablePrinters"),
  },

  // Reports API methods
  reports: {
    getFinancialReport: (startDate, endDate) =>
      ipcRenderer.invoke("reports:getFinancialReport", startDate, endDate),
    getInventoryReport: () => ipcRenderer.invoke("reports:getInventoryReport"),
    getStockMovements: (productId, startDate, endDate) =>
      ipcRenderer.invoke(
        "reports:getStockMovements",
        productId,
        startDate,
        endDate
      ),
  },

  // Customer Management API
  customers: {
    add: (name, phone, address, notes) =>
      ipcRenderer.invoke("customers:add", name, phone, address, notes),
    getAll: () => ipcRenderer.invoke("customers:getAll"),
    find: (searchTerm) => ipcRenderer.invoke("customers:find", searchTerm),
    getDebtHistory: (customerId) =>
      ipcRenderer.invoke("customers:getDebtHistory", customerId),
    recordPayment: (customerId, amount, notes) =>
      ipcRenderer.invoke("customers:recordPayment", customerId, amount, notes),
  },

  // Debt Management API
  debts: {
    add: (customerName, customerPhone, description, totalAmount, dueDate) =>
      ipcRenderer.invoke(
        "debts:add",
        customerName,
        customerPhone,
        description,
        totalAmount,
        dueDate
      ),
    getAll: () => ipcRenderer.invoke("debts:getAll"),
    pay: (debtId, amount) => ipcRenderer.invoke("debts:pay", debtId, amount),
    delete: (debtId) => ipcRenderer.invoke("debts:delete", debtId),
  },

  // Barcode & Printer API methods (for barcode labels, not receipts)
  getAvailablePrinters: () =>
    ipcRenderer.invoke("barcode:getAvailablePrinters"),
  setupPrinter: (printerName) =>
    ipcRenderer.invoke("barcode:setupPrinter", printerName),

  // Barcode generation
  generateBarcodeForProduct: (productId) =>
    ipcRenderer.invoke("barcode:generateForProduct", productId),
  generateBarcodesForAllProducts: () =>
    ipcRenderer.invoke("barcode:generateForAllProducts"),

  // Barcode printing
  printProductBarcode: (productId, copies = 1) =>
    ipcRenderer.invoke("barcode:printProduct", productId, copies),
  bulkPrintBarcodes: (productIds, copies = 1) =>
    ipcRenderer.invoke("barcode:bulkPrint", productIds, copies),
  printTestBarcode: () => ipcRenderer.invoke("barcode:printTestLabel"),

  // Barcode utilities
  generateSampleBarcode: (productId, productName) =>
    ipcRenderer.invoke("barcode:generateSample", productId, productName),
  findProductByBarcode: (barcode) =>
    ipcRenderer.invoke("barcode:findProduct", barcode),

  // Enhanced insert function with barcode generation
  insertDataWithBarcode: async (name, costPrice, sellPrice, quantity, unit) => {
    try {
      const result = await ipcRenderer.invoke(
        "db:insertData",
        name,
        costPrice,
        sellPrice,
        quantity,
        unit
      );

      if (result && result.success !== false && result.id) {
        // Try to generate barcode for the new product
        try {
          const barcodeResult = await ipcRenderer.invoke(
            "barcode:generateForProduct",
            result.id
          );
          if (barcodeResult && barcodeResult.success) {
            result.barcode = barcodeResult.ean8Code;
          }
        } catch (error) {
          console.warn("Failed to generate barcode for new product:", error);
        }
      }

      return result;
    } catch (error) {
      console.error("Error in insertDataWithBarcode:", error);
      return { error: error.message };
    }
  },
});

// FIXED: Enhanced electronAPI with thermal receipt support
contextBridge.exposeInMainWorld("electronAPI", {
  // Generic invoke method
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),

  // Specific methods for commonly used functions
  fetchData: () => ipcRenderer.invoke("db:fetchData"),
  insertData: (name, costPrice, sellPrice, quantity, unit) =>
    ipcRenderer.invoke(
      "db:insertData",
      name,
      costPrice,
      sellPrice,
      quantity,
      unit
    ),
  updateProduct: (id, name, costPrice, sellPrice, quantity, unit) =>
    ipcRenderer.invoke(
      "db:updateProduct",
      id,
      name,
      costPrice,
      sellPrice,
      quantity,
      unit
    ),
  deleteProduct: (id) => ipcRenderer.invoke("db:deleteProduct", id),

  // FIXED: Added thermal receipt printing support to electronAPI
  printReceipt: (receiptData, printerName) =>
    ipcRenderer.invoke("sales:printReceipt", receiptData, printerName),
  getAvailablePrinters: () => ipcRenderer.invoke("sales:getAvailablePrinters"),
});

// Keep your existing barcodeUtils (unchanged)
contextBridge.exposeInMainWorld("barcodeUtils", {
  validateEAN8: (barcode) => {
    if (!barcode || barcode.length !== 8) {
      return { valid: false, error: "EAN8 barcode must be exactly 8 digits" };
    }

    if (!/^\d+$/.test(barcode)) {
      return { valid: false, error: "EAN8 barcode must contain only numbers" };
    }

    return { valid: true };
  },

  generateEAN8FromId: (productId) => {
    const paddedId = productId.toString().padStart(7, "0");

    // Calculate EAN8 check digit
    let sum = 0;
    for (let i = 0; i < paddedId.length; i++) {
      const digit = parseInt(paddedId[i]);
      const weight = i % 2 === 0 ? 3 : 1;
      sum += digit * weight;
    }
    const checkDigit = ((10 - (sum % 10)) % 10).toString();

    return paddedId + checkDigit;
  },

  formatBarcode: (barcode) => {
    if (barcode && barcode.length === 8) {
      return `${barcode.slice(0, 4)}-${barcode.slice(4)}`;
    }
    return barcode;
  },
});

console.log(
  "✅ Preload script loaded - Thermal receipt printing support added"
);
console.log("📋 Available APIs:");
console.log("- window.api.sales.printReceipt()");
console.log("- window.api.sales.getAvailablePrinters()");
console.log("- window.electronAPI.printReceipt()");
console.log("- window.electronAPI.getAvailablePrinters()");

// FIXED: Add quick debug function for receipt printing
window.debugReceiptAPI = function () {
  console.log("🔍 Debugging receipt API availability:");
  console.log(
    "window.api.sales.printReceipt:",
    typeof window.api?.sales?.printReceipt
  );
  console.log(
    "window.api.sales.getAvailablePrinters:",
    typeof window.api?.sales?.getAvailablePrinters
  );
  console.log(
    "window.electronAPI.printReceipt:",
    typeof window.electronAPI?.printReceipt
  );
  console.log(
    "window.electronAPI.getAvailablePrinters:",
    typeof window.electronAPI?.getAvailablePrinters
  );
};
