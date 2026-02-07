// Enhanced runMigrations function that can add missing columns
function runMigrations() {
  console.log("🔄 Ensuring database schema is up-to-date...");
  try {
    const db = dbModule.db;

    // Helper function to check if column exists
    function columnExists(tableName, columnName) {
      try {
        const result = db.prepare(`PRAGMA table_info(${tableName})`).all();
        return result.some((col) => col.name === columnName);
      } catch (error) {
        return false;
      }
    }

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
            price REAL,                            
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
          "barcode",
          "cost_price",
          "sell_price",
          "price",
          "quantity",
          "unit",
          "min_stock_level",
          "barcode_printed",
          "barcode_print_count",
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
          "name",
          "phone_number",
          "address",
          "current_debt",
          "notes",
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
          "product_id",
          "customer_id",
          "product_name",
          "barcode",
          "quantity_sold",
          "cost_price",
          "unit_price",
          "total_cost",
          "total_price",
          "profit",
          "sale_method",
          "unit",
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
        requiredColumns: [
          "customer_id",
          "description",
          "total_amount",
          "amount_paid",
          "due_date",
          "is_paid",
          "notes",
        ],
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
          "product_id",
          "product_name",
          "barcode",
          "movement_type",
          "quantity_change",
          "old_quantity",
          "new_quantity",
          "cost_price",
          "unit_price",
          "reference_id",
          "notes",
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
        requiredColumns: [
          "product_id",
          "product_name",
          "barcode",
          "quantity_printed",
          "printer_settings",
          "notes",
        ],
      },
    ];

    console.log("Creating/updating database tables...");

    // Check each table and its columns
    for (const table of tableDefinitions) {
      try {
        console.log(`Checking table: ${table.name}`);

        if (!tableExists(table.name)) {
          console.log(`Creating table: ${table.name}`);
          db.prepare(table.sql).run();
          console.log(`✅ Table '${table.name}' created successfully`);
        } else {
          console.log(`Table '${table.name}' exists, checking columns...`);

          // Check if all required columns exist
          const missingColumns = table.requiredColumns.filter(
            (col) => !columnExists(table.name, col)
          );

          if (missingColumns.length > 0) {
            console.warn(
              `⚠️ Table '${
                table.name
              }' is missing columns: ${missingColumns.join(", ")}`
            );
            console.log(
              `🔄 Recreating table '${table.name}' with correct schema...`
            );

            // Drop and recreate table (be careful - this loses data!)
            db.prepare(`DROP TABLE IF EXISTS ${table.name}`).run();
            db.prepare(table.sql).run();
            console.log(
              `✅ Table '${table.name}' recreated with correct schema`
            );
          } else {
            console.log(`✅ Table '${table.name}' schema is up-to-date`);
          }
        }
      } catch (tableError) {
        console.error(
          `❌ Failed to process table '${table.name}':`,
          tableError
        );
        throw new Error(
          `Table processing failed for '${table.name}': ${tableError.message}`
        );
      }
    }

    // Create indexes with error handling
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
        console.log(`✅ Index '${index.name}' created successfully`);
      } catch (indexError) {
        console.warn(
          `⚠️ Index '${index.name}' creation failed:`,
          indexError.message
        );
        // Don't fail the entire migration for index errors
      }
    }

    console.log("✅ Database schema is up-to-date.");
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
