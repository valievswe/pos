const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const fs = require("fs");
const path = require("path");
const os = require("os");
const util = require("util");
const dbModule = require("./db");

try {
  // We will NOT use app.getPath() here because it might not be ready.
  // We will construct the path manually. 'Dukondor' is your app's name.
  const logDir = path.join(
    os.homedir(),
    "AppData",
    "Roaming",
    "Dukondor",
    "logs"
  );

  // Ensure the log directory exists.
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  const logFile = fs.createWriteStream(path.join(logDir, "startup.log"), {
    flags: "a",
  });

  // Redirect console.log and console.error to the file and the original console.
  const originalLog = console.log;
  const originalError = console.error;

  console.log = function (...args) {
    const message = `[LOG] ${new Date().toISOString()}: ${util.format.apply(
      null,
      args
    )}\n`;
    if (logFile) logFile.write(message);
    originalLog.apply(console, args);
  };

  console.error = function (...args) {
    const message = `[ERROR] ${new Date().toISOString()}: ${util.format.apply(
      null,
      args
    )}\n`;
    if (logFile) logFile.write(message);
    originalError.apply(console, args);
  };

  process.on("uncaughtException", (error, origin) => {
    console.error("--- UNCAUGHT EXCEPTION ---");
    console.error("Origin:", origin);
    console.error(error);
    if (logFile) logFile.end(() => process.exit(1));
    else process.exit(1);
  });

  console.log("---------------------------------");
  console.log("Log system initialized successfully.");
} catch (e) {
  // If even this fails, something is deeply wrong with the system permissions.
}

// Import database functions

// Add this debug function to your main.js to check what's actually in the database

function debugDatabaseSchema() {
  console.log("🔍 Debugging database schema...");
  try {
    const db = dbModule.db;

    // Check all tables
    const tables = [
      "products",
      "sales",
      "customers",
      "debts",
      "stock_movements",
      "barcode_print_history",
    ];

    for (const tableName of tables) {
      console.log(`\n📋 Table: ${tableName}`);
      try {
        const tableInfo = db.prepare(`PRAGMA table_info(${tableName})`).all();
        console.log(
          `Columns in ${tableName}:`,
          tableInfo.map((col) => `${col.name} (${col.type})`).join(", ")
        );

        // Check if barcode column exists specifically
        const hasBarcode = tableInfo.some((col) => col.name === "barcode");
        console.log(`Has barcode column: ${hasBarcode}`);

        // For products table, check all columns
        if (tableName === "products") {
          console.log(`Products table structure:`, tableInfo);
        }
      } catch (error) {
        console.error(`Error checking ${tableName}:`, error.message);
      }
    }

    // Test a simple query on products
    try {
      console.log("\n🧪 Testing products query...");
      const testResult = db.prepare("SELECT name FROM products LIMIT 1").all();
      console.log("Basic products query works:", testResult.length);
    } catch (error) {
      console.error("Basic products query failed:", error.message);
    }

    // Test barcode column specifically
    try {
      console.log("🧪 Testing barcode column...");
      const barcodeTest = db
        .prepare("SELECT barcode FROM products LIMIT 1")
        .all();
      console.log("Barcode column query works:", barcodeTest.length);
    } catch (error) {
      console.error("Barcode column query failed:", error.message);
    }
  } catch (error) {
    console.error("Error in debug function:", error);
  }
}

function runMigrations() {
  console.log("🔄 Ensuring database schema is up-to-date...");
  try {
    const db = dbModule.db;

    // Helper function to check if table exists
    function tableExists(tableName) {
      try {
        const result = db
          .prepare(
            `SELECT name FROM sqlite_master WHERE type='table' AND name=?`
          )
          .get(tableName);
        return !!result;
      } catch (error) {
        return false;
      }
    }

    // Helper function to check if column exists
    function columnExists(tableName, columnName) {
      try {
        const result = db.prepare(`PRAGMA table_info(${tableName})`).all();
        return result.some((col) => col.name === columnName);
      } catch (error) {
        return false;
      }
    }

    // Helper function to add missing column
    function addColumn(tableName, columnName, columnDefinition) {
      try {
        const sql = `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`;
        db.prepare(sql).run();
        console.log(`✅ Added column '${columnName}' to table '${tableName}'`);
        return true;
      } catch (error) {
        console.error(
          `❌ Failed to add column '${columnName}' to '${tableName}':`,
          error.message
        );
        return false;
      }
    }

    // Define all table creation statements
    const tableDefinitions = [
      {
        name: "products",
        sql: `
          CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            name TEXT NOT NULL, 
            barcode TEXT UNIQUE,
            cost_price REAL DEFAULT 0, 
            sell_price REAL NOT NULL, 
            quantity REAL DEFAULT 0, 
            unit TEXT NOT NULL CHECK (unit IN ('ta', 'kg', 'liter', 'm', 'm2', 'pack')),
            min_stock_level REAL DEFAULT 5, 
            barcode_printed BOOLEAN DEFAULT 0,
            barcode_print_count INTEGER DEFAULT 0, 
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `,
        requiredColumns: [
          { name: "barcode", definition: "TEXT UNIQUE" },
          { name: "cost_price", definition: "REAL DEFAULT 0" },
          { name: "min_stock_level", definition: "REAL DEFAULT 5" },
          { name: "barcode_printed", definition: "BOOLEAN DEFAULT 0" },
          { name: "barcode_print_count", definition: "INTEGER DEFAULT 0" },
          {
            name: "created_at",
            definition: "TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
          },
          {
            name: "updated_at",
            definition: "TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
          },
        ],
      },
      {
        name: "customers",
        sql: `
          CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            name TEXT NOT NULL, 
            phone_number TEXT UNIQUE,
            address TEXT, 
            current_debt REAL DEFAULT 0, 
            notes TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `,
        requiredColumns: [
          { name: "address", definition: "TEXT" },
          { name: "current_debt", definition: "REAL DEFAULT 0" },
          { name: "notes", definition: "TEXT" },
          {
            name: "created_at",
            definition: "TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
          },
        ],
      },
      {
        name: "sales",
        sql: `
          CREATE TABLE IF NOT EXISTS sales (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            product_id INTEGER, 
            customer_id INTEGER,
            product_name TEXT NOT NULL, 
            barcode TEXT, 
            quantity_sold REAL NOT NULL,
            cost_price REAL NOT NULL, 
            unit_price REAL NOT NULL, 
            total_cost REAL NOT NULL,
            total_price REAL NOT NULL, 
            profit REAL NOT NULL,
            sale_method TEXT DEFAULT 'manual' CHECK (sale_method IN ('manual', 'barcode')),
            sale_date DATETIME DEFAULT CURRENT_TIMESTAMP, 
            unit TEXT DEFAULT 'ta',
            FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
            FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL
          )
        `,
        requiredColumns: [
          { name: "customer_id", definition: "INTEGER" },
          { name: "barcode", definition: "TEXT" },
          { name: "sale_method", definition: "TEXT DEFAULT 'manual'" },
          { name: "unit", definition: "TEXT DEFAULT 'ta'" },
        ],
      },
      {
        name: "debts",
        sql: `
          CREATE TABLE IF NOT EXISTS debts (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            customer_id INTEGER NOT NULL,
            description TEXT NOT NULL, 
            total_amount REAL NOT NULL,
            amount_paid REAL DEFAULT 0, 
            due_date DATE, 
            is_paid BOOLEAN DEFAULT 0,
            notes TEXT, 
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE
          )
        `,
        requiredColumns: [],
      },
      {
        name: "stock_movements",
        sql: `
          CREATE TABLE IF NOT EXISTS stock_movements (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            product_id INTEGER NOT NULL,
            product_name TEXT NOT NULL, 
            barcode TEXT,
            movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase', 'sale', 'adjustment', 'initial')),
            quantity_change REAL NOT NULL, 
            old_quantity REAL NOT NULL, 
            new_quantity REAL NOT NULL,
            cost_price REAL DEFAULT 0, 
            unit_price REAL DEFAULT 0, 
            reference_id INTEGER,
            notes TEXT, 
            created_date DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
          )
        `,
        requiredColumns: [
          { name: "barcode", definition: "TEXT" },
          { name: "unit_price", definition: "REAL DEFAULT 0" },
          { name: "reference_id", definition: "INTEGER" },
          { name: "notes", definition: "TEXT" },
        ],
      },
      {
        name: "barcode_print_history",
        sql: `
          CREATE TABLE IF NOT EXISTS barcode_print_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            product_id INTEGER NOT NULL,
            product_name TEXT NOT NULL, 
            barcode TEXT NOT NULL, 
            quantity_printed INTEGER NOT NULL,
            print_date DATETIME DEFAULT CURRENT_TIMESTAMP, 
            printer_settings TEXT, 
            notes TEXT,
            FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
          )
        `,
        requiredColumns: [],
      },
    ];

    console.log("Checking and creating/updating database tables...");

    // Process each table
    for (const table of tableDefinitions) {
      try {
        if (!tableExists(table.name)) {
          console.log(`Creating missing table: ${table.name}`);
          db.prepare(table.sql).run();
          console.log(`✅ Table '${table.name}' created successfully`);
        } else {
          console.log(`✅ Table '${table.name}' already exists`);

          // Check and add missing columns
          for (const column of table.requiredColumns) {
            if (!columnExists(table.name, column.name)) {
              console.log(
                `   Adding missing column '${column.name}' to '${table.name}'`
              );
              addColumn(table.name, column.name, column.definition);
            } else {
              console.log(
                `   ✅ Column '${column.name}' exists in '${table.name}'`
              );
            }
          }

          // Check data count for existing tables
          const count = db
            .prepare(`SELECT COUNT(*) as count FROM ${table.name}`)
            .get();
          console.log(`   → Contains ${count.count} records`);
        }
      } catch (tableError) {
        console.error(`❌ Failed to handle table '${table.name}':`, tableError);
        throw new Error(
          `Table handling failed for '${table.name}': ${tableError.message}`
        );
      }
    }

    // Create indexes with error handling (only if they don't exist)
    console.log("Creating database indexes...");
    const indexes = [
      {
        name: "idx_products_barcode",
        sql: "CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode)",
      },
      {
        name: "idx_sales_date",
        sql: "CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date)",
      },
    ];

    for (const index of indexes) {
      try {
        db.prepare(index.sql).run();
        console.log(`✅ Index '${index.name}' created/verified successfully`);
      } catch (indexError) {
        console.warn(
          `⚠️ Index '${index.name}' creation failed:`,
          indexError.message
        );
        // Don't fail the entire migration for index errors
      }
    }

    console.log("✅ Database schema is up-to-date.");

    // Verify critical columns exist
    verifyCriticalColumns();

    // Show current data summary
    showDataSummary();
  } catch (error) {
    console.error("❌ FATAL: Database migration failed:", error);
    console.error("Error details:", {
      message: error.message,
      code: error.code,
      stack: error.stack,
    });

    dialog.showErrorBox(
      "Database Error",
      `Could not initialize or update the database: ${error.message}\n\nThe application will now close.`
    );
    app.quit();
  }
}

function initializeAndMigrateDatabase() {
  console.log("🚀 Initializing database...");

  let dbPath; // Declare dbPath outside the try block

  try {
    const userDataPath = app.getPath("userData");
    dbPath = path.join(userDataPath, "app.db"); // Assign value here

    // Ensure the directory exists
    if (!fs.existsSync(userDataPath)) {
      fs.mkdirSync(userDataPath, { recursive: true });
      console.log("Created user data directory:", userDataPath);
    }

    console.log(`Database will be created/opened at: ${dbPath}`);

    // Check if database already exists
    if (fs.existsSync(dbPath)) {
      const stats = fs.statSync(dbPath);
      console.log(`📄 Existing database found:`);
      console.log(`   Size: ${stats.size} bytes`);
      console.log(`   Modified: ${stats.mtime}`);
    } else {
      console.log("📄 Creating new database file");
    }

    // Initialize the database module
    dbModule.init(dbPath);

    // Run migrations (this will preserve existing data)
    runMigrations();

    // Set up data monitoring - now dbPath is accessible
    setupDataPersistenceMonitoring(dbPath);
  } catch (error) {
    console.error("CRITICAL: Could not initialize database file.", error);

    // Create a fallback path if dbPath is still undefined
    const fallbackPath = dbPath || path.join(app.getPath("userData"), "app.db");

    dialog.showErrorBox(
      "Fatal Error",
      `Could not create the database file: ${error.message}\nPath: ${fallbackPath}`
    );
    app.quit();
  }
}
// Add this function to show current data summary
function showDataSummary() {
  try {
    console.log("\n📊 Current Database Summary:");
    const db = dbModule.db;

    const tables = ["products", "sales", "customers", "debts"];

    for (const tableName of tables) {
      try {
        const count = db
          .prepare(`SELECT COUNT(*) as count FROM ${tableName}`)
          .get();
        console.log(`   ${tableName}: ${count.count} records`);
      } catch (error) {
        console.log(`   ${tableName}: Error reading (${error.message})`);
      }
    }
    console.log("");
  } catch (error) {
    console.error("Error showing data summary:", error);
  }
}

function verifyCriticalColumns() {
  try {
    console.log("\n🔍 Verifying critical columns...");
    const db = dbModule.db;

    // Test barcode column in products table
    try {
      const testBarcode = db
        .prepare("SELECT barcode FROM products LIMIT 1")
        .all();
      console.log("✅ Products.barcode column verified");
    } catch (barcodeError) {
      console.error("❌ Products.barcode column missing or invalid");

      // Try to add it
      try {
        db.prepare("ALTER TABLE products ADD COLUMN barcode TEXT UNIQUE").run();
        console.log("✅ Added missing barcode column to products table");
      } catch (addError) {
        console.error("❌ Failed to add barcode column:", addError.message);
      }
    }

    // Test other critical columns
    const criticalTests = [
      {
        table: "sales",
        column: "barcode",
        sql: "SELECT barcode FROM sales LIMIT 1",
      },
      {
        table: "sales",
        column: "customer_id",
        sql: "SELECT customer_id FROM sales LIMIT 1",
      },
      {
        table: "stock_movements",
        column: "barcode",
        sql: "SELECT barcode FROM stock_movements LIMIT 1",
      },
    ];

    for (const test of criticalTests) {
      try {
        db.prepare(test.sql).all();
        console.log(`✅ ${test.table}.${test.column} column verified`);
      } catch (error) {
        console.warn(
          `⚠️ ${test.table}.${test.column} column issue:`,
          error.message
        );
      }
    }
  } catch (error) {
    console.error("Error verifying critical columns:", error);
  }
}

// Add monitoring to ensure data persists
function setupDataPersistenceMonitoring(dbPath) {
  console.log("🛡️ Setting up data persistence monitoring...");

  // Check database every 30 seconds
  setInterval(() => {
    try {
      if (fs.existsSync(dbPath)) {
        const stats = fs.statSync(dbPath);

        // Only log if there's significant activity
        if (stats.size > 1000) {
          const db = dbModule.db;
          const productCount = db
            .prepare("SELECT COUNT(*) as count FROM products")
            .get();
          const salesCount = db
            .prepare("SELECT COUNT(*) as count FROM sales")
            .get();

          // Only log changes
          if (
            global.lastProductCount !== productCount.count ||
            global.lastSalesCount !== salesCount.count
          ) {
            console.log(
              `📊 Data status - Products: ${productCount.count}, Sales: ${salesCount.count}`
            );
            console.log(
              `📄 DB file: ${(stats.size / 1024).toFixed(
                1
              )}KB, modified: ${stats.mtime.toLocaleTimeString()}`
            );

            global.lastProductCount = productCount.count;
            global.lastSalesCount = salesCount.count;
          }
        }
      } else {
        console.error("🚨 DATABASE FILE MISSING!");
      }
    } catch (error) {
      console.error("Monitoring error:", error);
    }
  }, 30000); // Check every 30 seconds

  // Create backup every 10 minutes if there's data
  setInterval(() => {
    try {
      if (fs.existsSync(dbPath)) {
        const stats = fs.statSync(dbPath);
        if (stats.size > 1000) {
          // Only backup if there's actual data
          const backupPath = dbPath.replace(".db", `-backup-${Date.now()}.db`);
          fs.copyFileSync(dbPath, backupPath);
          console.log(`💾 Backup created: ${path.basename(backupPath)}`);

          // Keep only last 3 backups
          cleanOldBackups(path.dirname(dbPath));
        }
      }
    } catch (error) {
      console.error("Backup error:", error);
    }
  }, 10 * 60 * 1000); // Every 10 minutes
}

// Clean old backup files
function cleanOldBackups(dbDir) {
  try {
    const files = fs.readdirSync(dbDir);
    const backups = files
      .filter((file) => file.includes("-backup-") && file.endsWith(".db"))
      .map((file) => ({
        name: file,
        path: path.join(dbDir, file),
        time: fs.statSync(path.join(dbDir, file)).mtime,
      }))
      .sort((a, b) => b.time - a.time);

    // Keep only the 3 most recent backups
    backups.slice(3).forEach((backup) => {
      fs.unlinkSync(backup.path);
      console.log(`🗑️ Removed old backup: ${backup.name}`);
    });
  } catch (error) {
    console.error("Error cleaning backups:", error);
  }
}

// NEW (safer with error handling):
let printReceipt;
let getAvailablePrinters;
try {
  const receiptModule = require(path.join(
    __dirname,
    "..",
    "electron",
    "receiptPrinter"
  ));
  printReceipt = receiptModule.printReceipt;
  getAvailablePrinters = receiptModule.getAvailablePrinters;
  console.log("✅ Thermal receipt printer loaded successfully");
} catch (error) {
  console.error("❌ Failed to load thermal receipt printer:", error.message);
  printReceipt = async () => ({
    success: false,
    error: "Thermal printer not available",
  });
  getAvailablePrinters = async () => [];
}
// Initialize barcode printer
let SimpleBarcodeEAN8Printer;
let barcodeP;

try {
  SimpleBarcodeEAN8Printer = require("../barcode/barcode");
  barcodeP = new SimpleBarcodeEAN8Printer();
  console.log("✅ Barcode printer initialized");
} catch (error) {
  console.warn("⚠️ Barcode printer not available:", error.message);
  SimpleBarcodeEAN8Printer = null;
  barcodeP = null;
}

// Development mode setup
if (!app.isPackaged) {
  try {
    require("electron-reload")(__dirname, {
      electron: path.join(__dirname, "..", "node_modules", ".bin", "electron"),
      hardResetMethod: "exit",
    });
    console.log("Development mode: electron-reload enabled");
  } catch (err) {
    console.log("electron-reload not available:", err.message);
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    icon: path.join(__dirname, "..", "assets", "images", "D.png"),
    title: "Do'kondor",
    fullscreenable: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      // Add these for better accessibility and focus
      enableRemoteModule: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
    },
    autoHideMenuBar: true,
    show: false,
    // Add these window options for better focus behavior
    skipTaskbar: false,
    alwaysOnTop: false,
    focusable: true,
    minimizable: true,
    maximizable: true,
    closable: true,
    // Windows-specific focus options
    ...(process.platform === "win32" && {
      titleBarStyle: "default",
      frame: true,
    }),
  });

  // Fix focus issues
  win.once("ready-to-show", () => {
    win.show();
    // Ensure window gets proper focus
    win.focus();

    // Fix for input focus issues
    win.webContents.on("before-input-event", (event, input) => {
      // Allow all keyboard input to pass through properly
      if (input.type === "keyDown") {
        // Handle tab navigation properly
        if (input.key === "Tab") {
          return; // Let default tab behavior work
        }
      }
    });

    // Force focus to the window content
    setTimeout(() => {
      win.webContents.focus();
    }, 100);
  });

  // Handle window focus events
  win.on("focus", () => {
    console.log("Window focused");
    // Ensure web contents also get focus
    win.webContents.focus();
  });

  win.on("blur", () => {
    console.log("Window lost focus");
  });

  // Handle web contents focus
  win.webContents.on("dom-ready", () => {
    // Inject focus management CSS and JavaScript
    win.webContents.insertCSS(`
      /* Fix focus outline issues */
      *:focus {
        outline: 2px solid #007bff !important;
        outline-offset: 1px !important;
      }
      
      /* Ensure input fields are properly focusable */
      input, button, select, textarea {
        -webkit-user-select: text !important;
        user-select: text !important;
      }
      
      /* Fix button focus issues */
      button:focus, 
      input[type="button"]:focus,
      input[type="submit"]:focus {
        outline: 2px solid #007bff !important;
        outline-offset: 1px !important;
      }
      
      /* Ensure form elements are accessible */
      input:disabled,
      button:disabled {
        pointer-events: none !important;
        opacity: 0.6 !important;
      }
    `);

    // Inject focus management JavaScript
    win.webContents.executeJavaScript(`
      // Fix focus and keyboard navigation issues
      // Replace the focus management section in your main.js with this corrected version

// Fix focus and keyboard navigation issues
(function() {
  console.log('Initializing focus management...');
  
  // Ensure document has proper focus
  document.addEventListener('DOMContentLoaded', function() {
    // Set initial focus to first input or button
    const firstFocusable = document.querySelector('input, button, select, textarea');
    if (firstFocusable) {
      setTimeout(() => firstFocusable.focus(), 100);
    }
  });

  // Fix tab navigation
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Tab') {
      // Let browser handle tab navigation naturally
      return true;
    }
    
    // Fix Enter key on buttons
    if (e.key === 'Enter' && e.target.tagName === 'BUTTON') {
      e.target.click();
      return false;
    }
  });

  // Ensure clicks work properly
  document.addEventListener('click', function(e) {
    // Force focus on clicked element if it's focusable
    if (e.target.matches('input, button, select, textarea')) {
      e.target.focus();
    }
  });

  // Fix input field focus issues - CORRECTED VERSION
  document.addEventListener('mousedown', function(e) {
    if (e.target.matches('input, textarea')) {
      // Prevent default to avoid focus conflicts
      e.preventDefault();
      e.target.focus();
      
      // ONLY set cursor position for text inputs that support selection
      if (e.target.type === 'text' || 
          e.target.type === 'email' || 
          e.target.type === 'password' || 
          e.target.type === 'search' || 
          e.target.type === 'url' || 
          e.target.type === 'tel') {
        setTimeout(() => {
          try {
            e.target.setSelectionRange(e.target.value.length, e.target.value.length);
          } catch (error) {
            // Silently ignore errors for input types that don't support selection
            console.debug('Selection not supported for input type:', e.target.type);
          }
        }, 0);
      }
      // For number inputs and others, just focus without trying to set selection
      else {
        // Number inputs, date inputs, etc. don't support setSelectionRange
        // Just focus them without trying to set cursor position
        setTimeout(() => {
          e.target.focus();
        }, 0);
      }
    }
  });

  // Debug focus issues (optional)
  let debugMode = false; // Set to true for debugging
  if (debugMode) {
    document.addEventListener('focusin', function(e) {
      console.log('Focus IN:', e.target.tagName, e.target.type, e.target.id || e.target.className);
    });
    
    document.addEventListener('focusout', function(e) {
      console.log('Focus OUT:', e.target.tagName, e.target.type, e.target.id || e.target.className);
    });
  }

  console.log('Focus management initialized successfully');
})();
    `);
  });

  win.loadFile(path.join(__dirname, "..", "views", "index.html"));

  // Open DevTools in development
  if (!app.isPackaged) {
    win.webContents.openDevTools();
  }

  return win;
}

function setupGlobalShortcuts() {
  const { globalShortcut } = require("electron");

  // Register global shortcuts that work even when window loses focus
  globalShortcut.register("Alt+Tab", () => {
    const focusedWindow = BrowserWindow.getFocusedWindow();
    if (focusedWindow) {
      focusedWindow.focus();
      focusedWindow.webContents.focus();
    }
  });

  // Refresh shortcut
  globalShortcut.register("F5", () => {
    const focusedWindow = BrowserWindow.getFocusedWindow();
    if (focusedWindow) {
      focusedWindow.webContents.reload();
    }
  });
}

app.whenReady().then(() => {
  initializeAndMigrateDatabase();
  const mainWindow = createWindow();
  setupGlobalShortcuts();

  // Ensure proper focus when app becomes active
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      initializeAndMigrateDatabase();
      createWindow();
    } else {
      // Focus existing window
      const windows = BrowserWindow.getAllWindows();
      if (windows.length > 0) {
        windows[0].focus();
        windows[0].webContents.focus();
      }
    }
  });
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    initializeAndMigrateDatabase(); // Also call it here
    createWindow();
  }
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("will-quit", () => {
  const { globalShortcut } = require("electron");
  globalShortcut.unregisterAll();
});

// Basic IPC handlers
ipcMain.handle("loadHtml", (event, filename) => {
  try {
    return fs.readFileSync(
      path.join(__dirname, "..", "views", "parts", filename),
      "utf8"
    );
  } catch (error) {
    console.error("Error loading HTML file:", error);
    throw error;
  }
});

ipcMain.handle("db:fetchData", async () => {
  try {
    const data = await dbModule.fetchDataDB();
    return data;
  } catch (err) {
    console.error("DB error:", err);
    throw err;
  }
});

// Product Management IPC handlers
ipcMain.handle(
  "db:insertData",
  async (event, name, costPrice, sellPrice, quantity, unit) => {
    try {
      const insertResult = await dbModule.insertData(
        name,
        costPrice,
        sellPrice,
        quantity,
        unit
      );

      if (!insertResult || !insertResult.id) {
        throw new Error("Failed to create product or get its ID");
      }

      const newProductId = insertResult.id;
      let generatedEan8Code = null;

      // Generate EAN-8 barcode if barcode printer is available
      if (barcodeP) {
        try {
          generatedEan8Code = barcodeP.generateEAN8FromProductId(newProductId);

          // Update product with barcode - USE dbModule.updateProduct instead of updateProduct
          await dbModule.updateProduct(
            newProductId,
            name,
            costPrice,
            sellPrice,
            quantity,
            unit,
            generatedEan8Code
          );

          // Update stock movement record with barcode
          const db = dbModule.db;
          const movementUpdateStmt = db.prepare(
            "UPDATE stock_movements SET barcode = ? WHERE product_id = ? AND movement_type = 'initial'"
          );
          movementUpdateStmt.run(generatedEan8Code, newProductId);
        } catch (barcodeError) {
          console.warn("Failed to generate barcode:", barcodeError.message);
        }
      }

      return {
        id: newProductId,
        barcode: generatedEan8Code,
        message: "Product created successfully",
      };
    } catch (err) {
      console.error("Error in insertData:", err);
      return { error: err.message };
    }
  }
);

ipcMain.handle("db:deleteProduct", async (event, id) => {
  try {
    const result = dbModule.deleteProduct(id);
    return result;
  } catch (err) {
    console.error("Error deleting product:", err);
    return { error: err.message };
  }
});

ipcMain.handle(
  "db:updateProduct",
  async (event, id, name, costPrice, sellPrice, quantity, unit) => {
    try {
      const result = dbModule.updateProduct(
        id,
        name,
        costPrice,
        sellPrice,
        quantity,
        unit
      );
      return result;
    } catch (err) {
      console.error("Error updating product:", err);
      return { error: err.message };
    }
  }
);

// Sales IPC handlers
ipcMain.handle("sales:getProducts", async (event) => {
  try {
    const result = dbModule.getProductsForSale();
    if (result.error) {
      return result;
    }
    return { success: true, data: result.data };
  } catch (err) {
    console.error("Error getting products for sale:", err);
    return { error: err.message };
  }
});

ipcMain.handle(
  "sales:processSale",
  async (event, productId, quantitySold, unitPrice) => {
    try {
      const result = dbModule.processSale(productId, quantitySold, unitPrice);
      return result;
    } catch (err) {
      console.error("Error processing sale:", err);
      return { error: err.message };
    }
  }
);

ipcMain.handle("sales:processCart", async (event, cart) => {
  try {
    if (!cart || cart.length === 0) {
      return { success: false, error: "Cart is empty" };
    }
    const result = dbModule.processCartSale(cart);
    return result;
  } catch (err) {
    console.error("Error processing cart sale:", err);
    return { error: err.message };
  }
});

ipcMain.handle("sales:getAllSales", async (event) => {
  try {
    const result = dbModule.getAllSales();
    if (result.error) {
      return result;
    }
    return { success: true, data: result.data };
  } catch (err) {
    console.error("Error getting sales:", err);
    return { error: err.message };
  }
});

ipcMain.handle("sales:getStatistics", async (event) => {
  try {
    const result = dbModule.getSalesStatistics();
    if (result.error) {
      return result;
    }
    return { success: true, data: result.data };
  } catch (err) {
    console.error("Error getting sales statistics:", err);
    return { error: err.message };
  }
});

ipcMain.handle("sales:deleteSale", async (event, saleId) => {
  try {
    const result = dbModule.deleteSale(saleId);
    return result;
  } catch (err) {
    console.error("Error deleting sale:", err);
    return { error: err.message };
  }
});

ipcMain.handle(
  "sales:getSalesByDateRange",
  async (event, startDate, endDate) => {
    try {
      const result = dbModule.getSalesByDateRange(startDate, endDate);
      if (result.error) {
        return result;
      }
      return { success: true, data: result.data };
    } catch (err) {
      console.error("Error getting sales by date range:", err);
      return { error: err.message };
    }
  }
);

ipcMain.handle(
  "sales:printReceipt",
  async (event, receiptData, printerName) => {
    console.log("🖨️ ===== THERMAL RECEIPT PRINT START =====");
    console.log("📋 Printer name:", printerName);
    console.log("📋 Receipt data exists:", !!receiptData);
    console.log("📋 printReceipt function type:", typeof printReceipt);

    if (receiptData) {
      console.log("📋 Receipt items count:", receiptData.cart?.length || 0);
      console.log("📋 Receipt total:", receiptData.total);
      console.log("📋 Receipt data:", JSON.stringify(receiptData, null, 2));
    }

    try {
      if (typeof printReceipt !== "function") {
        console.error("❌ printReceipt is not a function!");
        return {
          success: false,
          error: "Thermal receipt printing function not available",
        };
      }

      if (
        !receiptData ||
        !receiptData.cart ||
        !Array.isArray(receiptData.cart)
      ) {
        console.error("❌ Invalid receipt data format");
        return {
          success: false,
          error: "Invalid receipt data format - cart array required",
        };
      }

      if (!printerName) {
        console.error("❌ No printer name provided");
        return {
          success: false,
          error: "Printer name is required",
        };
      }

      console.log("✅ All validations passed for thermal printer");
      console.log("🖨️ Calling thermal printReceipt function...");

      const result = await printReceipt(receiptData, printerName);

      console.log("✅ Thermal print operation completed");
      console.log("📄 Print result:", JSON.stringify(result, null, 2));
      console.log("🖨️ ===== THERMAL RECEIPT PRINT END =====");

      return result;
    } catch (error) {
      console.error("❌ ===== THERMAL RECEIPT PRINT ERROR =====");
      console.error("❌ Error message:", error.message);
      console.error("❌ Error stack:", error.stack);
      console.log("🖨️ ===== THERMAL RECEIPT PRINT END (ERROR) =====");

      return {
        success: false,
        error: `Thermal print failed: ${error.message}`,
      };
    }
  }
);

// Reports IPC handlers
ipcMain.handle(
  "reports:getFinancialReport",
  async (event, startDate, endDate) => {
    try {
      const result = dbModule.getFinancialReport(startDate, endDate);
      if (result.error) {
        return result;
      }
      return { success: true, data: result.data };
    } catch (err) {
      console.error("Error getting financial report:", err);
      return { error: err.message };
    }
  }
);

ipcMain.handle("reports:getInventoryReport", async (event) => {
  try {
    const result = dbModule.getInventoryReport();
    if (result.error) {
      return result;
    }
    return { success: true, data: result.data };
  } catch (err) {
    console.error("Error getting inventory report:", err);
    return { error: err.message };
  }
});

ipcMain.handle(
  "reports:getStockMovements",
  async (event, productId, startDate, endDate) => {
    try {
      const result = dbModule.getStockMovements(productId, startDate, endDate);
      if (result.error) {
        return result;
      }
      return { success: true, data: result.data };
    } catch (err) {
      console.error("Error getting stock movements:", err);
      return { error: err.message };
    }
  }
);

// Barcode IPC handlers
ipcMain.handle("barcode:getAvailablePrinters", async () => {
  try {
    if (!barcodeP) {
      return {
        success: false,
        error: "Barcode printer not available",
        availablePrinters: [],
      };
    }

    const printers = await barcodeP.getAvailablePrinters();
    return {
      success: true,
      availablePrinters: printers,
    };
  } catch (error) {
    console.error("Error getting printers:", error);
    return {
      success: false,
      error: error.message,
      availablePrinters: [],
    };
  }
});

ipcMain.handle("barcode:setupPrinter", async (event, printerName) => {
  try {
    if (!barcodeP) {
      return { success: false, error: "Barcode printer not available" };
    }

    barcodeP.setPrinter(printerName);
    return {
      success: true,
      message: `Printer set to: ${printerName}`,
      printerName: printerName,
    };
  } catch (error) {
    console.error("Error setting up printer:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("barcode:generateForProduct", async (event, productId) => {
  try {
    if (!barcodeP) {
      return { success: false, error: "Barcode printer not available" };
    }

    const products = dbModule.fetchDataDB();
    const product = products.find((p) => p.id === productId);

    if (!product) {
      return { success: false, error: "Product not found" };
    }

    const ean8Code = barcodeP.generateEAN8FromProductId(productId);
    const validation = barcodeP.validateEAN8(ean8Code);

    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    // Use dbModule.updateProduct instead of updateProduct
    const updateResult = dbModule.updateProduct(
      productId,
      product.name,
      product.cost_price,
      product.sell_price,
      product.quantity,
      product.unit,
      ean8Code
    );

    if (updateResult.error) {
      return { success: false, error: updateResult.error };
    }

    return {
      success: true,
      productId: productId,
      productName: product.name,
      ean8Code: ean8Code,
      message: `EAN8 barcode ${ean8Code} generated for ${product.name}`,
    };
  } catch (error) {
    console.error("Error generating barcode:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("barcode:generateForAllProducts", async () => {
  try {
    if (!barcodeP) {
      return { success: false, error: "Barcode printer not available" };
    }

    const products = dbModule.fetchDataDB();
    let generated = 0;
    let skipped = 0;
    let errors = 0;

    for (const product of products) {
      if (!product.barcode) {
        try {
          const ean8Code = barcodeP.generateEAN8FromProductId(product.id);
          const validation = barcodeP.validateEAN8(ean8Code);

          if (!validation.valid) {
            errors++;
            continue;
          }

          // Use dbModule.updateProduct instead of updateProduct
          const updateResult = dbModule.updateProduct(
            product.id,
            product.name,
            product.cost_price,
            product.sell_price,
            product.quantity,
            product.unit,
            ean8Code
          );

          if (updateResult.error) {
            errors++;
          } else {
            generated++;
          }
        } catch (error) {
          errors++;
        }
      } else {
        skipped++;
      }
    }

    return {
      success: true,
      total: products.length,
      generated: generated,
      skipped: skipped,
      errors: errors,
    };
  } catch (error) {
    console.error("Error generating barcodes for all products:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("barcode:printProduct", async (event, productId, copies = 1) => {
  try {
    if (!barcodeP) {
      return { success: false, error: "Barcode printer not available" };
    }

    const products = dbModule.fetchDataDB();
    const product = products.find((p) => p.id === productId);

    if (!product) {
      return { success: false, error: "Product not found" };
    }

    let barcode = product.barcode;
    if (!barcode) {
      barcode = barcodeP.generateEAN8FromProductId(productId);

      // Use dbModule.updateProduct instead of updateProduct
      const updateResult = dbModule.updateProduct(
        productId,
        product.name,
        product.cost_price,
        product.sell_price,
        product.quantity,
        product.unit,
        barcode
      );

      if (updateResult.error) {
        return { success: false, error: updateResult.error };
      }
    }

    const validation = barcodeP.validateEAN8(barcode);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const printResult = await barcodeP.printEAN8(barcode, product.name, copies);

    // Record print history if function exists
    try {
      const recordResult = dbModule.recordBarcodeLabel(
        productId,
        copies,
        { printer: barcodeP.printerName, format: "EAN8" },
        `Printed ${copies} copies`
      );
      if (recordResult.error) {
        console.warn("Failed to record print history:", recordResult.error);
      }
    } catch (recordError) {
      console.warn("Failed to record print history:", recordError.message);
    }

    return {
      success: true,
      productId: productId,
      productName: product.name,
      ean8Code: barcode,
      copies: copies,
      printResult: printResult,
    };
  } catch (error) {
    console.error("Error printing product barcode:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("barcode:bulkPrint", async (event, productIds, copies = 1) => {
  try {
    if (!barcodeP) {
      return { success: false, error: "Barcode printer not available" };
    }

    const results = [];
    let successful = 0;

    for (const productId of productIds) {
      try {
        const result = await new Promise((resolve) => {
          ipcMain.handleOnce("barcode:printProduct", () =>
            ipcMain.handle("barcode:printProduct", async (event, id, count) => {
              return await ipcMain.invoke(
                "barcode:printProduct",
                event,
                id,
                count
              );
            })
          );
          resolve(
            ipcMain.invoke("barcode:printProduct", event, productId, copies)
          );
        });

        if (result && result.success) {
          successful++;
        }

        results.push({
          productId: productId,
          success: result ? result.success : false,
          error: result ? result.error : "Unknown error",
        });

        if (productIds.length > 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      } catch (error) {
        results.push({
          productId: productId,
          success: false,
          error: error.message,
        });
      }
    }

    return {
      success: true,
      total: productIds.length,
      successful: successful,
      results: results,
    };
  } catch (error) {
    console.error("Error bulk printing barcodes:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle(
  "barcode:generateSample",
  async (event, productId = 1, productName = "Test Product") => {
    try {
      if (!barcodeP) {
        return { success: false, error: "Barcode printer not available" };
      }

      const result = await barcodeP.generateSample(productId, productName);
      return {
        success: true,
        samplePath: result.outputPath,
        ean8Code: result.ean8Code,
        productId: result.productId,
      };
    } catch (error) {
      console.error("Error generating sample barcode:", error);
      return { success: false, error: error.message };
    }
  }
);

ipcMain.handle("barcode:printTestLabel", async (event) => {
  try {
    if (!barcodeP) {
      return { success: false, error: "Barcode printer not available" };
    }
    if (!barcodeP.printerName) {
      return { success: false, error: "No printer has been selected" };
    }

    const testEan8Code = "00009997";
    const testProductName = "Test Mahsulot";
    const copies = 1;

    console.log(`🖨️ Executing test print for "${testProductName}"`);

    const printResult = await barcodeP.printEAN8(
      testEan8Code,
      testProductName,
      copies
    );

    return {
      success: true,
      message: "Test label sent to printer successfully",
      printResult: printResult,
    };
  } catch (error) {
    console.error("Error printing test label:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("barcode:findProduct", async (event, barcode) => {
  try {
    if (!barcode) {
      return { success: false, error: "Barcode not provided" };
    }
    const result = dbModule.findProductByBarcode(barcode);
    return result;
  } catch (err) {
    console.error("Error finding product by barcode:", err);
    return { success: false, error: err.message };
  }
});

// Debt Management IPC handlers
ipcMain.handle(
  "debts:add",
  async (
    event,
    customerName,
    customerPhone,
    description,
    totalAmount,
    dueDate
  ) => {
    try {
      const customer = dbModule.addOrFindCustomer(customerName, customerPhone);
      return dbModule.addDebt(customer.id, description, totalAmount, dueDate);
    } catch (err) {
      return { error: err.message };
    }
  }
);

ipcMain.handle("debts:getAll", async () => {
  return dbModule.getAllDebts();
});

ipcMain.handle("debts:pay", async (event, debtId, amount) => {
  return dbModule.payDebt(debtId, amount);
});

ipcMain.handle("debts:delete", async (event, debtId) => {
  return dbModule.deleteDebt(debtId);
});
ipcMain.handle("sales:getAvailablePrinters", async () => {
  console.log("🖨️ Getting available thermal printers...");

  try {
    if (typeof getAvailablePrinters !== "function") {
      console.warn(
        "⚠️ getAvailablePrinters function not available, using fallback"
      );

      // Fallback method using direct PowerShell
      const { exec } = require("child_process");

      return new Promise((resolve) => {
        const command =
          'powershell "Get-Printer | Select-Object Name | ForEach-Object { $_.Name }"';

        exec(command, (error, stdout, stderr) => {
          if (error) {
            console.error("❌ Error getting printers via fallback:", error);
            resolve([]);
            return;
          }

          const printers = stdout
            .split("\n")
            .map((line) => line.trim())
            .filter((line) => line && line !== "Name");

          console.log("✅ Fallback printers found:", printers);
          resolve(printers);
        });
      });
    }

    console.log("✅ Using thermal printer getAvailablePrinters function");
    const printers = await getAvailablePrinters();
    console.log("✅ Thermal printers found:", printers);
    return printers;
  } catch (error) {
    console.error("❌ Error getting thermal printers:", error);
    return [];
  }
});
