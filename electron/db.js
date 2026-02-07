const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");
let db;

function init(databasePath) {
  if (db) {
    console.log("Database already initialized");
    return;
  }

  console.log(`Initializing database connection at: ${databasePath}`);

  try {
    // Ensure the directory exists
    const dbDir = path.dirname(databasePath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    // Initialize SQLite database
    db = new Database(databasePath, {
      verbose: console.log,
      fileMustExist: false,
      timeout: 10000,
    });

    // Set SQLite settings
    db.pragma("foreign_keys = ON");
    db.pragma("journal_mode = WAL");
    db.pragma("synchronous = NORMAL");

    console.log("✅ Database connection established successfully");

    // NOTE: Schema creation is handled by migration system
    // Don't create tables here - let runMigrations() handle it
  } catch (error) {
    console.error("❌ Failed to initialize database:", error);
    throw error;
  }
}

function createCompleteSchema() {
  try {
    console.log("🏗️ Creating complete database schema...");

    // Create products table WITH barcode columns from the start
    const createProductsTable = `
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        cost_price REAL DEFAULT 0,
        sell_price REAL NOT NULL,
        price REAL NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        min_stock_level REAL DEFAULT 5,
        barcode TEXT UNIQUE,
        barcode_printed BOOLEAN DEFAULT 0,
        barcode_print_count INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // Create sales table WITH barcode column from the start
    const createSalesTable = `
      CREATE TABLE IF NOT EXISTS sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        customer_id INTEGER,
        product_name TEXT NOT NULL,
        barcode TEXT,
        quantity_sold REAL NOT NULL,
        cost_price REAL DEFAULT 0,
        unit_price REAL NOT NULL,
        total_cost REAL NOT NULL,
        total_price REAL NOT NULL,
        profit REAL NOT NULL,
        sale_method TEXT DEFAULT 'manual',
        unit TEXT,
        sale_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (product_id) REFERENCES products(id),
        FOREIGN KEY (customer_id) REFERENCES customers(id)
      )
    `;

    // Create customers table
    const createCustomersTable = `
      CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone_number TEXT UNIQUE,
        email TEXT,
        address TEXT,
        current_debt REAL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // Create debts table
    const createDebtsTable = `
      CREATE TABLE IF NOT EXISTS debts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER NOT NULL,
        description TEXT NOT NULL,
        total_amount REAL NOT NULL,
        amount_paid REAL DEFAULT 0,
        due_date DATE,
        is_paid BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customer_id) REFERENCES customers(id)
      )
    `;

    // Create stock_movements table WITH barcode column from the start
    const createStockMovementsTable = `
      CREATE TABLE IF NOT EXISTS stock_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        barcode TEXT,
        movement_type TEXT NOT NULL,
        quantity_change REAL NOT NULL,
        old_quantity REAL,
        new_quantity REAL,
        cost_price REAL DEFAULT 0,
        unit_price REAL DEFAULT 0,
        reference_id INTEGER,
        notes TEXT,
        created_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (product_id) REFERENCES products(id)
      )
    `;

    // Create barcode_print_history table
    const createBarcodePrintHistoryTable = `
      CREATE TABLE IF NOT EXISTS barcode_print_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        barcode TEXT NOT NULL,
        quantity_printed INTEGER NOT NULL,
        printer_settings TEXT,
        notes TEXT,
        printed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (product_id) REFERENCES products(id)
      )
    `;

    // Create debt_transactions table
    const createDebtTransactionsTable = `
      CREATE TABLE IF NOT EXISTS debt_transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER NOT NULL,
        sale_id INTEGER,
        transaction_type TEXT NOT NULL,
        amount REAL NOT NULL,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customer_id) REFERENCES customers(id),
        FOREIGN KEY (sale_id) REFERENCES sales(id)
      )
    `;

    // Execute all table creation statements
    const tables = [
      { name: "products", sql: createProductsTable },
      { name: "customers", sql: createCustomersTable },
      { name: "sales", sql: createSalesTable },
      { name: "debts", sql: createDebtsTable },
      { name: "stock_movements", sql: createStockMovementsTable },
      { name: "barcode_print_history", sql: createBarcodePrintHistoryTable },
      { name: "debt_transactions", sql: createDebtTransactionsTable },
    ];

    for (const table of tables) {
      try {
        db.exec(table.sql);
        console.log(`✅ Created table: ${table.name}`);
      } catch (error) {
        console.error(`❌ Error creating table ${table.name}:`, error);
        throw error;
      }
    }

    // Create indexes for better performance
    createIndexes();

    console.log("✅ Complete database schema created successfully");
  } catch (error) {
    console.error("❌ Error creating complete schema:", error);
    throw error;
  }
}

function createIndexes() {
  try {
    const indexes = [
      "CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode)",
      "CREATE INDEX IF NOT EXISTS idx_products_name ON products(name)",
      "CREATE INDEX IF NOT EXISTS idx_sales_product_id ON sales(product_id)",
      "CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date)",
      "CREATE INDEX IF NOT EXISTS idx_sales_barcode ON sales(barcode)",
      "CREATE INDEX IF NOT EXISTS idx_stock_movements_product_id ON stock_movements(product_id)",
      "CREATE INDEX IF NOT EXISTS idx_stock_movements_date ON stock_movements(created_date)",
      "CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone_number)",
      "CREATE INDEX IF NOT EXISTS idx_debts_customer_id ON debts(customer_id)",
    ];

    for (const indexSql of indexes) {
      try {
        db.exec(indexSql);
      } catch (error) {
        console.warn("Index creation warning:", error.message);
      }
    }

    console.log("✅ Database indexes created");
  } catch (error) {
    console.warn("⚠️ Some indexes could not be created:", error.message);
  }
}

function checkAndFixBarcodeColumns() {
  try {
    console.log(
      "🔍 Checking and fixing barcode columns for existing database..."
    );

    // Check if products table exists
    const tablesExist = db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type='table' AND name IN ('products', 'sales', 'stock_movements')`
      )
      .all();

    if (tablesExist.length === 0) {
      console.log("ℹ️ No tables exist yet, creating complete schema");
      createCompleteSchema();
      return;
    }

    // Add missing columns to existing tables
    const migrations = [
      {
        table: "products",
        columns: [
          { name: "barcode", type: "TEXT UNIQUE" },
          { name: "barcode_printed", type: "BOOLEAN DEFAULT 0" },
          { name: "barcode_print_count", type: "INTEGER DEFAULT 0" },
          { name: "cost_price", type: "REAL DEFAULT 0" },
          { name: "sell_price", type: "REAL" },
          { name: "min_stock_level", type: "REAL DEFAULT 5" },
          { name: "created_at", type: "DATETIME DEFAULT CURRENT_TIMESTAMP" },
          { name: "updated_at", type: "DATETIME DEFAULT CURRENT_TIMESTAMP" },
        ],
      },
      {
        table: "sales",
        columns: [
          { name: "barcode", type: "TEXT" },
          { name: "customer_id", type: "INTEGER" },
          { name: "cost_price", type: "REAL DEFAULT 0" },
          { name: "sale_method", type: 'TEXT DEFAULT "manual"' },
          { name: "unit", type: "TEXT" },
        ],
      },
      {
        table: "stock_movements",
        columns: [
          { name: "barcode", type: "TEXT" },
          { name: "cost_price", type: "REAL DEFAULT 0" },
          { name: "unit_price", type: "REAL DEFAULT 0" },
          { name: "reference_id", type: "INTEGER" },
          { name: "notes", type: "TEXT" },
        ],
      },
    ];

    for (const migration of migrations) {
      try {
        const tableInfo = db
          .prepare(`PRAGMA table_info(${migration.table})`)
          .all();
        const existingColumns = tableInfo.map((col) => col.name);

        for (const column of migration.columns) {
          if (!existingColumns.includes(column.name)) {
            const alterSql = `ALTER TABLE ${migration.table} ADD COLUMN ${column.name} ${column.type}`;
            db.exec(alterSql);
            console.log(`✅ Added column ${column.name} to ${migration.table}`);
          }
        }
      } catch (error) {
        console.warn(
          `⚠️ Could not migrate table ${migration.table}:`,
          error.message
        );
      }
    }

    // Create missing tables
    const existingTableNames = tablesExist.map((t) => t.name);

    if (!existingTableNames.includes("customers")) {
      db.exec(`
        CREATE TABLE customers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          phone_number TEXT UNIQUE,
          email TEXT,
          address TEXT,
          current_debt REAL DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);
      console.log("✅ Created customers table");
    }

    if (!existingTableNames.includes("debts")) {
      db.exec(`
        CREATE TABLE debts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          customer_id INTEGER NOT NULL,
          description TEXT NOT NULL,
          total_amount REAL NOT NULL,
          amount_paid REAL DEFAULT 0,
          due_date DATE,
          is_paid BOOLEAN DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (customer_id) REFERENCES customers(id)
        )
      `);
      console.log("✅ Created debts table");
    }

    if (!existingTableNames.includes("barcode_print_history")) {
      db.exec(`
        CREATE TABLE barcode_print_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          product_id INTEGER NOT NULL,
          product_name TEXT NOT NULL,
          barcode TEXT NOT NULL,
          quantity_printed INTEGER NOT NULL,
          printer_settings TEXT,
          notes TEXT,
          printed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (product_id) REFERENCES products(id)
        )
      `);
      console.log("✅ Created barcode_print_history table");
    }

    // Update sell_price from price for existing records
    try {
      const hasPrice = db
        .prepare("PRAGMA table_info(products)")
        .all()
        .some((col) => col.name === "price");
      const hasSellPrice = db
        .prepare("PRAGMA table_info(products)")
        .all()
        .some((col) => col.name === "sell_price");

      if (hasPrice && hasSellPrice) {
        db.exec(
          "UPDATE products SET sell_price = price WHERE sell_price IS NULL"
        );
        console.log("✅ Updated sell_price from price column");
      }
    } catch (error) {
      console.warn("⚠️ Could not update sell_price column:", error.message);
    }

    // Create indexes
    createIndexes();

    console.log("✅ Database migration completed successfully");
  } catch (error) {
    console.error("❌ Error during database migration:", error);
  }
}

// BARCODE UTILITY FUNCTIONS
function generateEAN8FromProductId(productId) {
  const paddedId = productId.toString().padStart(7, "0");
  let sum = 0;
  for (let i = 0; i < paddedId.length; i++) {
    const digit = parseInt(paddedId[i]);
    const weight = i % 2 === 0 ? 3 : 1;
    sum += digit * weight;
  }
  const checkDigit = ((10 - (sum % 10)) % 10).toString();
  return paddedId + checkDigit;
}

function validateEAN8(barcode) {
  if (!barcode || barcode.length !== 8) {
    return { valid: false, error: "EAN8 barcode must be exactly 8 digits" };
  }

  if (!/^\d+$/.test(barcode)) {
    return { valid: false, error: "EAN8 barcode must contain only numbers" };
  }

  try {
    const existing = db
      .prepare("SELECT id, name FROM products WHERE barcode = ?")
      .get(barcode);
    if (existing) {
      return {
        valid: false,
        error: `Barcode already exists for product: ${existing.name}`,
        existingProduct: existing,
      };
    }
  } catch (error) {
    console.error("Error validating barcode:", error);
    return { valid: false, error: "Database error during validation" };
  }

  return { valid: true };
}
function validateEAN8(barcode) {
  if (!barcode || barcode.length !== 8) {
    return { valid: false, error: "EAN8 barcode must be exactly 8 digits" };
  }

  if (!/^\d+$/.test(barcode)) {
    return { valid: false, error: "EAN8 barcode must contain only numbers" };
  }

  try {
    const existing = db
      .prepare("SELECT id, name FROM products WHERE barcode = ?")
      .get(barcode);
    if (existing) {
      return {
        valid: false,
        error: `Barcode already exists for product: ${existing.name}`,
        existingProduct: existing,
      };
    }
  } catch (error) {
    console.error("Error validating barcode:", error);
    return { valid: false, error: "Database error during validation" };
  }

  return { valid: true };
}

function fetchDataDB() {
  try {
    // First try with barcode column
    const stmt = db.prepare(`
      SELECT 
        id, name, barcode, cost_price, sell_price, 
        sell_price as price, quantity, unit, min_stock_level,
        barcode_printed, barcode_print_count, created_at, updated_at
      FROM products 
      ORDER BY name ASC
    `);
    return stmt.all();
  } catch (error) {
    console.error("Error fetching products with barcode:", error);

    // Fallback: try without problematic columns
    try {
      console.log("Trying fallback query without optional columns...");
      const fallbackStmt = db.prepare(`
        SELECT 
          id, name, cost_price, sell_price, 
          sell_price as price, quantity, unit
        FROM products 
        ORDER BY name ASC
      `);
      const results = fallbackStmt.all();

      // Add missing fields with default values
      return results.map((product) => ({
        ...product,
        barcode: null,
        min_stock_level: 5,
        barcode_printed: false,
        barcode_print_count: 0,
        created_at: null,
        updated_at: null,
      }));
    } catch (fallbackError) {
      console.error("Fallback query also failed:", fallbackError);
      return [];
    }
  }
}

function insertData(name, costPrice, sellPrice, quantity, unit) {
  const transaction = db.transaction(() => {
    const tashkentTime = getTashkentDateTime();

    const stmt = db.prepare(`
      INSERT INTO products (name, cost_price, sell_price, quantity, unit, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(
      name,
      costPrice || 0,
      sellPrice,
      quantity,
      unit,
      tashkentTime,
      tashkentTime
    );

    if (info.changes === 0) {
      throw new Error("Insert failed");
    }

    const productId = info.lastInsertRowid;

    // Record stock movement with Tashkent time
    const movementStmt = db.prepare(`
      INSERT INTO stock_movements 
      (product_id, product_name, movement_type, quantity_change, old_quantity, new_quantity, cost_price, notes, created_date)
      VALUES (?, ?, 'initial', ?, 0, ?, ?, 'Initial stock entry', ?)
    `);
    movementStmt.run(
      productId,
      name,
      quantity,
      quantity,
      costPrice || 0,
      tashkentTime
    );

    return { id: productId };
  });

  try {
    return transaction();
  } catch (err) {
    console.error("Error inserting product:", err);
    return { error: err.message };
  }
}

function updateProduct(
  id,
  name,
  costPrice,
  sellPrice,
  quantity,
  unit,
  barcode = null
) {
  const transaction = db.transaction(() => {
    try {
      const oldProduct = db
        .prepare("SELECT * FROM products WHERE id = ?")
        .get(id);
      if (!oldProduct) {
        throw new Error("Product not found");
      }

      // Check if barcode column exists before using it
      const tableInfo = db.prepare("PRAGMA table_info(products)").all();
      const hasBarcodeColumn = tableInfo.some((col) => col.name === "barcode");

      let updateQuery;
      let updateParams;

      if (hasBarcodeColumn) {
        // Update with barcode
        updateQuery = `
          UPDATE products 
          SET name = ?, cost_price = ?, sell_price = ?, quantity = ?, unit = ?, barcode = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `;
        updateParams = [
          name,
          costPrice || 0,
          sellPrice,
          quantity,
          unit,
          barcode,
          id,
        ];
      } else {
        // Update without barcode
        updateQuery = `
          UPDATE products 
          SET name = ?, cost_price = ?, sell_price = ?, quantity = ?, unit = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `;
        updateParams = [name, costPrice || 0, sellPrice, quantity, unit, id];
        console.warn("⚠️ Updating product without barcode column");
      }

      const stmt = db.prepare(updateQuery);
      stmt.run(...updateParams);

      // Record stock movement if quantity changed
      if (oldProduct.quantity !== quantity) {
        const quantityChange = quantity - oldProduct.quantity;

        // Check if stock_movements table has barcode column
        const movementsInfo = db
          .prepare("PRAGMA table_info(stock_movements)")
          .all();
        const movementsHasBarcode = movementsInfo.some(
          (col) => col.name === "barcode"
        );

        if (movementsHasBarcode) {
          const movementStmt = db.prepare(`
            INSERT INTO stock_movements 
            (product_id, product_name, barcode, movement_type, quantity_change, old_quantity, new_quantity, cost_price, notes)
            VALUES (?, ?, ?, 'adjustment', ?, ?, ?, ?, 'Manual adjustment')
          `);
          movementStmt.run(
            id,
            name,
            barcode,
            quantityChange,
            oldProduct.quantity,
            quantity,
            costPrice || 0
          );
        } else {
          const movementStmt = db.prepare(`
            INSERT INTO stock_movements 
            (product_id, product_name, movement_type, quantity_change, old_quantity, new_quantity, cost_price, notes)
            VALUES (?, ?, 'adjustment', ?, ?, ?, ?, 'Manual adjustment')
          `);
          movementStmt.run(
            id,
            name,
            quantityChange,
            oldProduct.quantity,
            quantity,
            costPrice || 0
          );
        }
      }

      return { success: true, id: id };
    } catch (err) {
      throw err;
    }
  });

  try {
    return transaction();
  } catch (err) {
    console.error("Error updating product:", err);
    return { error: err.message };
  }
}

function deleteProduct(id) {
  const transaction = db.transaction(() => {
    try {
      const product = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
      if (!product) {
        throw new Error("Product not found");
      }

      const salesCount = db
        .prepare("SELECT COUNT(*) as count FROM sales WHERE product_id = ?")
        .get(id);
      if (salesCount.count > 0) {
        throw new Error(
          `Cannot delete product '${product.name}'. It has ${salesCount.count} sales record(s).`
        );
      }

      // Delete related records
      db.prepare("DELETE FROM stock_movements WHERE product_id = ?").run(id);
      db.prepare("DELETE FROM barcode_print_history WHERE product_id = ?").run(
        id
      );

      const stmt = db.prepare("DELETE FROM products WHERE id = ?");
      const info = stmt.run(id);

      if (info.changes === 0) {
        throw new Error(
          "Delete failed - product may have been already deleted"
        );
      }

      return {
        success: true,
        message: `Product '${product.name}' deleted successfully`,
      };
    } catch (err) {
      throw err;
    }
  });

  try {
    return transaction();
  } catch (err) {
    console.error("Error deleting product:", err);
    return { error: err.message };
  }
}

function findProductByBarcode(barcode) {
  try {
    console.log(`🔍 Looking for product with barcode: ${barcode}`);

    // Check if barcode column exists
    const tableInfo = db.prepare("PRAGMA table_info(products)").all();
    const hasBarcodeColumn = tableInfo.some((col) => col.name === "barcode");

    if (!hasBarcodeColumn) {
      console.error("❌ Barcode column not found in products table");
      // Try to add the column if it's missing
      try {
        db.exec("ALTER TABLE products ADD COLUMN barcode TEXT UNIQUE");
        console.log("✅ Added missing barcode column");
      } catch (alterError) {
        console.error("❌ Could not add barcode column:", alterError);
        return {
          success: false,
          error: "Barcode column not available and could not be added",
        };
      }
    }

    const query = `
      SELECT id, name, barcode, cost_price, sell_price, sell_price as price, quantity, unit, min_stock_level
      FROM products WHERE barcode = ?
    `;
    const product = db.prepare(query).get(barcode);

    if (!product) {
      console.log(`⚠️ No product found with barcode: ${barcode}`);
      return { success: false, error: "Product not found with this barcode" };
    }

    console.log(`✅ Found product: ${product.name}`);
    return {
      success: true,
      data: {
        id: product.id,
        name: product.name,
        cost_price: product.cost_price || 0,
        sell_price: product.sell_price,
        price: product.sell_price,
        quantity: product.quantity,
        unit: product.unit,
        barcode: product.barcode,
      },
    };
  } catch (err) {
    console.error("Error finding product by barcode:", err);
    return { error: err.message };
  }
}

function generateBarcodeForProduct(productId) {
  const transaction = db.transaction(() => {
    try {
      const product = db
        .prepare("SELECT * FROM products WHERE id = ?")
        .get(productId);
      if (!product) {
        throw new Error("Product not found");
      }

      if (product.barcode) {
        return {
          success: true,
          productId: productId,
          productName: product.name,
          ean8Code: product.barcode,
          message: `Product already has barcode: ${product.barcode}`,
        };
      }

      const ean8Code = generateEAN8FromProductId(productId);
      const validation = validateEAN8(ean8Code);

      if (!validation.valid) {
        throw new Error(validation.error);
      }

      const updateStmt = db.prepare(
        "UPDATE products SET barcode = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      );
      updateStmt.run(ean8Code, productId);

      return {
        success: true,
        productId: productId,
        productName: product.name,
        ean8Code: ean8Code,
        message: `EAN8 barcode generated: ${ean8Code}`,
      };
    } catch (error) {
      throw error;
    }
  });

  try {
    return transaction();
  } catch (error) {
    console.error("Error generating barcode for product:", error);
    return { success: false, error: error.message };
  }
}

function generateBarcodesForAllProducts() {
  const transaction = db.transaction(() => {
    try {
      const productsWithoutBarcodes = db
        .prepare(
          "SELECT id, name FROM products WHERE barcode IS NULL OR barcode = ''"
        )
        .all();

      let generated = 0;
      let errors = 0;

      for (const product of productsWithoutBarcodes) {
        try {
          const ean8Code = generateEAN8FromProductId(product.id);
          const validation = validateEAN8(ean8Code);

          if (!validation.valid) {
            errors++;
            continue;
          }

          const updateStmt = db.prepare(
            "UPDATE products SET barcode = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          );
          updateStmt.run(ean8Code, product.id);
          generated++;
        } catch (error) {
          console.error(
            `Error generating barcode for product ${product.id}:`,
            error
          );
          errors++;
        }
      }

      const productsWithBarcodes = db
        .prepare(
          "SELECT COUNT(*) as count FROM products WHERE barcode IS NOT NULL AND barcode != ''"
        )
        .get();

      const skipped = productsWithBarcodes.count - generated;

      return {
        success: true,
        total: productsWithoutBarcodes.length + skipped,
        generated: generated,
        skipped: skipped,
        errors: errors,
      };
    } catch (error) {
      throw error;
    }
  });

  try {
    return transaction();
  } catch (error) {
    console.error("Error generating barcodes for all products:", error);
    return { success: false, error: error.message };
  }
}

function getProductsForSale() {
  try {
    const query = `
      SELECT id, name, barcode, cost_price, sell_price, sell_price as price, quantity, unit 
      FROM products 
      WHERE quantity > 0 
      ORDER BY name ASC
    `;
    const stmt = db.prepare(query);
    const products = stmt.all();
    return { success: true, data: products };
  } catch (err) {
    console.error("Error fetching products for sale:", err);

    // Fallback query without barcode
    try {
      console.log("Trying fallback query for products for sale...");
      const fallbackQuery = `
        SELECT id, name, cost_price, sell_price, sell_price as price, quantity, unit 
        FROM products 
        WHERE quantity > 0 
        ORDER BY name ASC
      `;
      const fallbackStmt = db.prepare(fallbackQuery);
      const products = fallbackStmt.all();
      // Add empty barcode field
      const productsWithBarcode = products.map((product) => ({
        ...product,
        barcode: null,
      }));
      return { success: true, data: productsWithBarcode };
    } catch (fallbackError) {
      console.error("Fallback query for products also failed:", fallbackError);
      return { error: fallbackError.message };
    }
  }
}

function getTashkentDateTime() {
  const now = new Date();
  // Tashkent is UTC+5
  const tashkentTime = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  return tashkentTime.toISOString().slice(0, 19).replace("T", " ");
}

function processSale(productId, quantitySold, unitPrice) {
  const transaction = db.transaction(() => {
    try {
      const getProductQuery = `SELECT * FROM products WHERE id = ?`;
      const product = db.prepare(getProductQuery).get(productId);

      if (!product) {
        throw new Error("Mahsulot topilmadi");
      }

      if (product.quantity < quantitySold) {
        throw new Error(
          `Yetarli mahsulot yo'q. Mavjud: ${product.quantity} ${product.unit}`
        );
      }

      const totalCost = quantitySold * (product.cost_price || 0);
      const totalPrice = quantitySold * unitPrice;
      const profit = totalPrice - totalCost;

      const insertSaleQuery = `
        INSERT INTO sales (product_id, product_name, barcode, quantity_sold, cost_price, unit_price, total_cost, total_price, profit, sale_method, unit)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?)
      `;
      const saleResult = db
        .prepare(insertSaleQuery)
        .run(
          productId,
          product.name,
          product.barcode,
          quantitySold,
          product.cost_price || 0,
          unitPrice,
          totalCost,
          totalPrice,
          profit,
          product.unit
        );

      const newQuantity = product.quantity - quantitySold;
      const updateProductQuery = `UPDATE products SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
      db.prepare(updateProductQuery).run(newQuantity, productId);

      const movementStmt = db.prepare(`
        INSERT INTO stock_movements 
        (product_id, product_name, barcode, movement_type, quantity_change, old_quantity, new_quantity, cost_price, unit_price, reference_id, notes)
        VALUES (?, ?, ?, 'sale', ?, ?, ?, ?, ?, ?, 'Manual sale')
      `);
      movementStmt.run(
        productId,
        product.name,
        product.barcode,
        -quantitySold,
        product.quantity,
        newQuantity,
        product.cost_price || 0,
        unitPrice,
        saleResult.lastInsertRowid
      );

      return {
        success: true,
        saleId: saleResult.lastInsertRowid,
        remainingQuantity: newQuantity,
        totalPrice: totalPrice,
        totalCost: totalCost,
        profit: profit,
      };
    } catch (err) {
      throw err;
    }
  });

  try {
    return transaction();
  } catch (err) {
    console.error("Error processing sale:", err);
    return { error: err.message };
  }
}

function processCartSale(cart, customerId = null, debtAmount = 0) {
  const transaction = db.transaction(() => {
    let totalSalePrice = 0;
    const saleIds = [];
    const tashkentTime = getTashkentDateTime();

    for (const item of cart) {
      const product = db
        .prepare("SELECT * FROM products WHERE id = ?")
        .get(item.productId);
      if (!product || product.quantity < item.quantity) {
        throw new Error(`Stokda yetarli mahsulot yo'q: ${item.productName}`);
      }

      const salePrice = item.unitPrice;
      const totalCost = item.quantity * (product.cost_price || 0);
      const totalPrice = item.quantity * salePrice;
      const profit = totalPrice - totalCost;
      totalSalePrice += totalPrice;

      // Insert into sales table with Tashkent time
      const saleResult = db
        .prepare(
          `
        INSERT INTO sales (product_id, customer_id, product_name, barcode, quantity_sold, cost_price, unit_price, total_cost, total_price, profit, sale_method, unit, sale_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'barcode', ?, ?)
      `
        )
        .run(
          product.id,
          customerId,
          product.name,
          product.barcode,
          item.quantity,
          product.cost_price || 0,
          salePrice,
          totalCost,
          totalPrice,
          profit,
          product.unit,
          tashkentTime // Add Tashkent time here
        );

      const saleId = saleResult.lastInsertRowid;
      saleIds.push(saleId);

      // Update product stock
      const newQuantity = product.quantity - item.quantity;
      db.prepare(
        "UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?"
      ).run(newQuantity, tashkentTime, product.id);

      // Record stock movement with Tashkent time
      db.prepare(
        `
        INSERT INTO stock_movements (product_id, product_name, barcode, movement_type, quantity_change, old_quantity, new_quantity, cost_price, unit_price, reference_id, created_date)
        VALUES (?, ?, ?, 'sale', ?, ?, ?, ?, ?, ?, ?)
      `
      ).run(
        product.id,
        product.name,
        product.barcode,
        -item.quantity,
        product.quantity,
        newQuantity,
        product.cost_price || 0,
        salePrice,
        saleId,
        tashkentTime // Add Tashkent time here
      );
    }

    // Handle debt if specified (with Tashkent time if needed)
    if (customerId && debtAmount > 0) {
      const firstSaleId = saleIds.length > 0 ? saleIds[0] : null;

      try {
        db.prepare(
          `
          INSERT INTO debt_transactions (customer_id, sale_id, transaction_type, amount, notes, created_at) 
          VALUES (?, ?, 'debt_added', ?, ?, ?)
        `
        ).run(
          customerId,
          firstSaleId,
          debtAmount,
          `Jami ${cart.length} mahsulot uchun`,
          tashkentTime
        );

        db.prepare(
          "UPDATE customers SET current_debt = current_debt + ? WHERE id = ?"
        ).run(debtAmount, customerId);
      } catch (debtError) {
        console.warn("Debt handling failed:", debtError.message);
      }
    }

    return {
      success: true,
      totalAmount: totalSalePrice,
      itemsSold: cart.length,
    };
  });

  try {
    return transaction();
  } catch (err) {
    console.error("Error processing cart sale:", err);
    return { error: err.message };
  }
}

function getAllSales() {
  try {
    const query = `
      SELECT s.*, c.name as customer_name, p.unit
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      LEFT JOIN products p ON s.product_id = p.id
      ORDER BY s.sale_date DESC
    `;
    const sales = db.prepare(query).all();
    return { success: true, data: sales };
  } catch (err) {
    console.error("Error fetching all sales:", err);

    // Fallback query without customer join
    try {
      console.log("Trying fallback query for sales...");
      const fallbackQuery = `
        SELECT s.*, p.unit
        FROM sales s
        LEFT JOIN products p ON s.product_id = p.id
        ORDER BY s.sale_date DESC
      `;
      const sales = db.prepare(fallbackQuery).all();
      // Add empty customer_name field
      const salesWithCustomer = sales.map((sale) => ({
        ...sale,
        customer_name: null,
      }));
      return { success: true, data: salesWithCustomer };
    } catch (fallbackError) {
      console.error("Fallback query for sales also failed:", fallbackError);
      return { error: fallbackError.message };
    }
  }
}

function testDatabaseSchema() {
  try {
    console.log("🧪 Testing database schema...");

    // Test products table
    const productsTest = db
      .prepare("SELECT COUNT(*) as count FROM products")
      .get();
    console.log("✅ Products table accessible:", productsTest.count, "records");

    // Test sales table
    const salesTest = db.prepare("SELECT COUNT(*) as count FROM sales").get();
    console.log("✅ Sales table accessible:", salesTest.count, "records");

    // Test customers table
    const customersTest = db
      .prepare("SELECT COUNT(*) as count FROM customers")
      .get();
    console.log(
      "✅ Customers table accessible:",
      customersTest.count,
      "records"
    );

    return { success: true };
  } catch (error) {
    console.error("❌ Database schema test failed:", error);
    return { error: error.message };
  }
}

function getSalesStatistics() {
  try {
    const queries = {
      totalSales: `SELECT COUNT(*) as count FROM sales`,
      totalRevenue: `SELECT SUM(total_price) as revenue, SUM(total_cost) as cost, SUM(profit) as profit FROM sales`,
      todaySales: `
        SELECT COUNT(*) as count, SUM(total_price) as revenue, SUM(total_cost) as cost, SUM(profit) as profit
        FROM sales 
        WHERE DATE(sale_date) = DATE('now')
      `,
      topProducts: `
        SELECT 
          product_name,
          SUM(quantity_sold) as total_sold,
          SUM(total_price) as total_revenue,
          SUM(profit) as total_profit,
          COUNT(*) as sale_count
        FROM sales 
        GROUP BY product_id, product_name 
        ORDER BY total_sold DESC 
        LIMIT 5
      `,
    };

    const stats = {};
    stats.totalSales = db.prepare(queries.totalSales).get().count;

    const revenueResult = db.prepare(queries.totalRevenue).get();
    stats.totalRevenue = revenueResult.revenue || 0;
    stats.totalCost = revenueResult.cost || 0;
    stats.totalProfit = revenueResult.profit || 0;

    const todayResult = db.prepare(queries.todaySales).get();
    stats.todaySales = todayResult.count || 0;
    stats.todayRevenue = todayResult.revenue || 0;
    stats.todayCost = todayResult.cost || 0;
    stats.todayProfit = todayResult.profit || 0;

    stats.topProducts = db.prepare(queries.topProducts).all();

    return { success: true, data: stats };
  } catch (err) {
    console.error("Error getting sales statistics:", err);
    return { error: err.message };
  }
}

function deleteSale(saleId) {
  const transaction = db.transaction(() => {
    try {
      const getSaleQuery = `SELECT * FROM sales WHERE id = ?`;
      const sale = db.prepare(getSaleQuery).get(saleId);

      if (!sale) {
        throw new Error("Sotuv yozuvi topilmadi");
      }

      const updateProductQuery = `
        UPDATE products 
        SET quantity = quantity + ?, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `;
      db.prepare(updateProductQuery).run(sale.quantity_sold, sale.product_id);

      const deleteSaleQuery = `DELETE FROM sales WHERE id = ?`;
      db.prepare(deleteSaleQuery).run(saleId);

      const deleteMovementQuery = `DELETE FROM stock_movements WHERE reference_id = ? AND movement_type = 'sale'`;
      db.prepare(deleteMovementQuery).run(saleId);

      return { success: true };
    } catch (err) {
      throw err;
    }
  });

  try {
    return transaction();
  } catch (err) {
    console.error("Error deleting sale:", err);
    return { error: err.message };
  }
}

function getSalesByDateRange(startDate, endDate) {
  try {
    const query = `
      SELECT 
        s.id, s.product_name, s.barcode, s.quantity_sold, s.cost_price,
        s.unit_price, s.total_cost, s.total_price, s.profit, s.sale_method, s.sale_date,
        p.unit
      FROM sales s
      LEFT JOIN products p ON s.product_id = p.id
      WHERE DATE(s.sale_date) BETWEEN ? AND ?
      ORDER BY s.sale_date DESC
    `;
    const stmt = db.prepare(query);
    const sales = stmt.all(startDate, endDate);
    return { success: true, data: sales };
  } catch (err) {
    console.error("Error fetching sales by date range:", err);
    return { error: err.message };
  }
}

function recordBarcodeLabel(
  productId,
  quantityPrinted,
  printerSettings = null,
  notes = null
) {
  try {
    const product = db
      .prepare("SELECT * FROM products WHERE id = ?")
      .get(productId);
    if (!product) {
      return { error: "Product not found" };
    }

    // Record print history
    const stmt = db.prepare(`
      INSERT INTO barcode_print_history (product_id, product_name, barcode, quantity_printed, printer_settings, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      productId,
      product.name,
      product.barcode,
      quantityPrinted,
      printerSettings ? JSON.stringify(printerSettings) : null,
      notes
    );

    // Update product barcode print status
    const updateStmt = db.prepare(`
      UPDATE products SET 
      barcode_printed = TRUE, 
      barcode_print_count = barcode_print_count + ?,
      updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);
    updateStmt.run(quantityPrinted, productId);

    return { success: true, barcode: product.barcode };
  } catch (err) {
    console.error("Error recording barcode print:", err);
    return { error: err.message };
  }
}

// REPORTS FUNCTIONS
function getFinancialReport(startDate, endDate) {
  try {
    const dateFilter =
      startDate && endDate
        ? `WHERE DATE(sale_date) BETWEEN '${startDate}' AND '${endDate}'`
        : "";

    const queries = {
      summary: `
        SELECT 
          COUNT(*) as total_transactions,
          SUM(quantity_sold) as total_quantity_sold,
          SUM(total_cost) as total_cost,
          SUM(total_price) as total_revenue,
          SUM(profit) as total_profit,
          AVG(profit) as avg_profit_per_sale,
          MIN(sale_date) as first_sale,
          MAX(sale_date) as last_sale
        FROM sales 
        ${dateFilter}
      `,
      byProduct: `
        SELECT 
          product_name,
          COUNT(*) as sale_count,
          SUM(quantity_sold) as total_quantity,
          SUM(total_cost) as total_cost,
          SUM(total_price) as total_revenue,
          SUM(profit) as total_profit,
          AVG(unit_price) as avg_sell_price,
          AVG(cost_price) as avg_cost_price
        FROM sales 
        ${dateFilter}
        GROUP BY product_id, product_name
        ORDER BY total_profit DESC
      `,
      dailySummary: `
        SELECT 
          DATE(sale_date) as sale_date,
          COUNT(*) as transaction_count,
          SUM(total_cost) as daily_cost,
          SUM(total_price) as daily_revenue,
          SUM(profit) as daily_profit
        FROM sales 
        ${dateFilter}
        GROUP BY DATE(sale_date)
        ORDER BY sale_date DESC
      `,
    };

    const report = {
      summary: db.prepare(queries.summary).get(),
      byProduct: db.prepare(queries.byProduct).all(),
      dailySummary: db.prepare(queries.dailySummary).all(),
    };

    return { success: true, data: report };
  } catch (err) {
    console.error("Error generating financial report:", err);
    return { error: err.message };
  }
}

function getInventoryReport() {
  try {
    const query = `
      SELECT 
        p.id, p.name, p.barcode, p.cost_price, p.sell_price, p.quantity, p.unit, p.min_stock_level,
        p.barcode_printed, p.barcode_print_count,
        (p.quantity * p.cost_price) as inventory_cost_value,
        (p.quantity * p.sell_price) as inventory_sell_value,
        CASE 
          WHEN p.quantity <= 0 THEN 'out_of_stock'
          WHEN p.quantity <= p.min_stock_level THEN 'low_stock'
          ELSE 'in_stock'
        END as stock_status,
        COALESCE(sold.total_sold, 0) as total_sold_ever,
        COALESCE(sold.last_sale_date, '') as last_sale_date
      FROM products p
      LEFT JOIN (
        SELECT 
          product_id, 
          SUM(quantity_sold) as total_sold,
          MAX(sale_date) as last_sale_date
        FROM sales 
        GROUP BY product_id
      ) sold ON p.id = sold.product_id
      ORDER BY 
        CASE 
          WHEN p.quantity <= 0 THEN 1
          WHEN p.quantity <= p.min_stock_level THEN 2
          ELSE 3
        END,
        p.name ASC
    `;

    const inventory = db.prepare(query).all();

    const totals = {
      totalProducts: inventory.length,
      outOfStock: inventory.filter((p) => p.stock_status === "out_of_stock")
        .length,
      lowStock: inventory.filter((p) => p.stock_status === "low_stock").length,
      totalCostValue: inventory.reduce(
        (sum, p) => sum + (p.inventory_cost_value || 0),
        0
      ),
      totalSellValue: inventory.reduce(
        (sum, p) => sum + (p.inventory_sell_value || 0),
        0
      ),
      productsWithBarcodes: inventory.filter((p) => p.barcode).length,
      productsPrinted: inventory.filter((p) => p.barcode_printed).length,
    };

    return { success: true, data: { inventory, totals } };
  } catch (err) {
    console.error("Error generating inventory report:", err);
    return { error: err.message };
  }
}

function getStockMovements(productId = null, startDate = null, endDate = null) {
  try {
    let query = `
      SELECT sm.*, p.unit
      FROM stock_movements sm
      LEFT JOIN products p ON sm.product_id = p.id
      WHERE 1=1
    `;

    const params = [];

    if (productId) {
      query += ` AND sm.product_id = ?`;
      params.push(productId);
    }

    if (startDate && endDate) {
      query += ` AND DATE(sm.created_date) BETWEEN ? AND ?`;
      params.push(startDate, endDate);
    }

    query += ` ORDER BY sm.created_date DESC`;

    const movements = db.prepare(query).all(...params);
    return { success: true, data: movements };
  } catch (err) {
    console.error("Error fetching stock movements:", err);
    return { error: err.message };
  }
}

// CUSTOMER AND DEBT FUNCTIONS
function addOrFindCustomer(name, phone) {
  const transaction = db.transaction(() => {
    let customer = db
      .prepare("SELECT * FROM customers WHERE phone_number = ?")
      .get(phone);
    if (customer) {
      return customer;
    }
    const info = db
      .prepare("INSERT INTO customers (name, phone_number) VALUES (?, ?)")
      .run(name, phone);
    return { id: info.lastInsertRowid, name, phone_number: phone };
  });
  return transaction();
}

function addDebt(customerId, description, totalAmount, dueDate) {
  try {
    const stmt = db.prepare(
      "INSERT INTO debts (customer_id, description, total_amount, due_date) VALUES (?, ?, ?, ?)"
    );
    const info = stmt.run(customerId, description, totalAmount, dueDate);
    return { success: true, debtId: info.lastInsertRowid };
  } catch (err) {
    console.error("Error adding debt:", err);
    return { error: err.message };
  }
}

function getAllDebts() {
  try {
    const query = `
      SELECT 
        d.id, d.customer_id, d.description, d.total_amount, d.amount_paid, d.due_date, d.is_paid, d.created_at,
        c.name as customer_name, c.phone_number as customer_phone
      FROM debts d
      JOIN customers c ON d.customer_id = c.id
      WHERE d.is_paid = FALSE
      ORDER BY d.due_date ASC
    `;
    const debts = db.prepare(query).all();
    return { success: true, data: debts };
  } catch (err) {
    console.error("Error getting all debts:", err);
    return { error: err.message };
  }
}

function payDebt(debtId, paymentAmount) {
  const transaction = db.transaction(() => {
    const debt = db.prepare("SELECT * FROM debts WHERE id = ?").get(debtId);
    if (!debt) {
      throw new Error("Qarz topilmadi.");
    }

    const newAmountPaid = debt.amount_paid + paymentAmount;
    const isPaid = newAmountPaid >= debt.total_amount;

    const stmt = db.prepare(
      "UPDATE debts SET amount_paid = ?, is_paid = ? WHERE id = ?"
    );
    stmt.run(newAmountPaid, isPaid ? 1 : 0, debtId);

    return { success: true, isFullyPaid: isPaid };
  });

  try {
    return transaction();
  } catch (err) {
    console.error("Error paying debt:", err);
    return { error: err.message };
  }
}

function deleteDebt(debtId) {
  try {
    const stmt = db.prepare("DELETE FROM debts WHERE id = ?");
    const info = stmt.run(debtId);
    if (info.changes === 0)
      throw new Error("Qarz topilmadi yoki allaqachon o'chirilgan.");
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
}

function checkDatabaseSchema() {
  try {
    console.log("\n🔍 Database Schema Check:");

    const tables = [
      "products",
      "sales",
      "customers",
      "debts",
      "stock_movements",
      "barcode_print_history",
    ];

    for (const tableName of tables) {
      try {
        const tableInfo = db.prepare(`PRAGMA table_info(${tableName})`).all();
        const columns = tableInfo.map((col) => col.name);
        console.log(`${tableName}: ${columns.join(", ")}`);

        // Check for barcode column specifically
        if (["products", "sales", "stock_movements"].includes(tableName)) {
          const hasBarcode = columns.includes("barcode");
          console.log(
            `   Barcode column: ${hasBarcode ? "✅ Present" : "❌ Missing"}`
          );
        }
      } catch (error) {
        console.log(
          `${tableName}: Table doesn't exist or error: ${error.message}`
        );
      }
    }
  } catch (error) {
    console.error("Error checking database schema:", error);
  }
}

// Complete module.exports for db.js

module.exports = {
  init,
  get db() {
    if (!db) throw new Error("Database not initialized.");
    return db;
  },

  // Product functions
  fetchDataDB,
  insertData,
  deleteProduct,
  updateProduct,

  // Sales functions
  getProductsForSale,
  processSale,
  processCartSale,
  getAllSales,
  getSalesStatistics,
  deleteSale,
  getSalesByDateRange,

  // Reports functions
  getFinancialReport,
  getInventoryReport,
  getStockMovements,

  // Barcode functions
  generateEAN8FromProductId,
  validateEAN8,
  findProductByBarcode,
  generateBarcodeForProduct,
  generateBarcodesForAllProducts,
  recordBarcodeLabel,

  // Customer and debt functions
  addOrFindCustomer,
  addDebt,
  getAllDebts,
  payDebt,
  deleteDebt,
};
