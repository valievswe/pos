const { createCanvas } = require("canvas");
const JsBarcode = require("jsbarcode");
const fs = require("fs");
const path = require("path");
const { spawn, exec } = require("child_process");
const os = require("os");

class SimpleBarcodeEAN8Printer {
  constructor() {
    this.platform = process.platform;
    this.printerName = null;
    this.labelWidth = 40; // mm
    this.labelHeight = 30; // mm
    // FIXED: Reduced resolution for reasonable file sizes
    this.dpi = 300; // Standard thermal printer DPI
    this.scaleFactor = 1; // No additional scaling needed
  }

  // Calculate dimensions for EAN8
  calculateDimensions() {
    // Convert mm to pixels at given DPI
    const width = Math.round((this.labelWidth / 25.4) * this.dpi);
    const height = Math.round((this.labelHeight / 25.4) * this.dpi);

    console.log(
      `📏 Label size: ${width}x${height}px (${this.labelWidth}x${this.labelHeight}mm at ${this.dpi} DPI)`
    );
    return { width, height };
  }

  // Generate EAN8 barcode from product ID
  generateEAN8FromProductId(productId) {
    // Convert product ID to 7-digit base
    const paddedId = productId.toString().padStart(7, "0");
    // Calculate EAN8 check digit
    const checkDigit = this.calculateEAN8CheckDigit(paddedId);
    return paddedId + checkDigit;
  }

  // Calculate EAN8 check digit
  calculateEAN8CheckDigit(code) {
    let sum = 0;
    for (let i = 0; i < code.length; i++) {
      const digit = parseInt(code[i]);
      const weight = i % 2 === 0 ? 3 : 1;
      sum += digit * weight;
    }
    return ((10 - (sum % 10)) % 10).toString();
  }

  // Validate EAN8 barcode
  validateEAN8(barcode) {
    if (!barcode || barcode.length !== 8) {
      return { valid: false, error: "EAN8 barcode must be exactly 8 digits" };
    }

    if (!/^\d+$/.test(barcode)) {
      return { valid: false, error: "EAN8 barcode must contain only numbers" };
    }

    // Verify check digit
    const baseCode = barcode.substring(0, 7);
    const providedCheckDigit = barcode[7];
    const calculatedCheckDigit = this.calculateEAN8CheckDigit(baseCode);

    if (providedCheckDigit !== calculatedCheckDigit) {
      return {
        valid: false,
        error: `Invalid check digit. Expected: ${calculatedCheckDigit}, got: ${providedCheckDigit}`,
      };
    }

    return { valid: true };
  }

  // Create EAN8 barcode image with optimal settings
  createEAN8Image(ean8Code, productName = "") {
    const { width, height } = this.calculateDimensions();

    console.log(`🏷️  Creating EAN8 barcode: ${ean8Code}`);

    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");

    // White background
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);

    // Calculate sizes in pixels
    const marginMM = 2; // 2mm margins
    const marginPx = Math.round((marginMM / 25.4) * this.dpi);

    // Reserve space for product name at top if provided
    const nameSectionHeight = productName ? Math.round(height * 0.15) : 0;

    // Calculate barcode dimensions
    const barcodeWidth = width - marginPx * 2;
    const barcodeHeight = height - marginPx * 2 - nameSectionHeight;

    // EAN8 specific settings
    const barWidth = 2; // 2px per module for clear scanning
    const fontSize = 14; // Readable font size

    try {
      // Position barcode in center of available space
      const barcodeY = marginPx + nameSectionHeight;

      JsBarcode(canvas, ean8Code, {
        format: "EAN8",
        width: barWidth,
        height: Math.round(barcodeHeight * 0.6), // 60% of available height
        displayValue: true,
        fontSize: fontSize,
        font: "Arial", // Use standard font
        textAlign: "center",
        textPosition: "bottom",
        margin: marginPx,
        marginTop: barcodeY,
        marginBottom: marginPx,
        marginLeft: marginPx,
        marginRight: marginPx,
        background: "#FFFFFF",
        lineColor: "#000000",
      });

      // Add product name if provided
      if (productName) {
        ctx.font = "bold 12px Arial";
        ctx.fillStyle = "#000000";
        ctx.textAlign = "center";

        // Truncate name if too long
        let displayName = productName;
        const maxWidth = width - marginPx * 2;
        const textWidth = ctx.measureText(displayName).width;

        if (textWidth > maxWidth) {
          const charWidth = textWidth / displayName.length;
          const maxChars = Math.floor(maxWidth / charWidth) - 3;
          displayName = displayName.substring(0, maxChars) + "...";
        }

        ctx.fillText(displayName, width / 2, marginPx + 12);
      }
    } catch (error) {
      console.error(`❌ EAN8 generation failed: ${error.message}`);
      throw new Error(`Invalid EAN8 barcode: ${error.message}`);
    }

    return canvas;
  }

  // Save image file with proper path handling
  saveImage(canvas, filename, outputDir = null) {
    const buffer = canvas.toBuffer("image/png", {
      compressionLevel: 3, // Moderate compression
    });

    // Determine output directory
    let baseDir;
    if (outputDir) {
      baseDir = outputDir;
    } else {
      // Use app's user data directory in production, or temp in development
      try {
        const { app } = require("electron");
        baseDir = app.getPath("userData");
      } catch (e) {
        baseDir = os.tmpdir();
      }
    }

    // Create barcodes subdirectory
    const barcodesDir = path.join(baseDir, "barcodes");
    if (!fs.existsSync(barcodesDir)) {
      fs.mkdirSync(barcodesDir, { recursive: true });
    }

    const outputPath = path.join(
      barcodesDir,
      filename || `ean8_${Date.now()}.png`
    );
    fs.writeFileSync(outputPath, buffer);

    const fileSizeKB = (buffer.length / 1024).toFixed(1);
    console.log(`💾 Saved: ${outputPath} (${fileSizeKB}KB)`);

    return outputPath;
  }

  // Get available printers
  async getAvailablePrinters() {
    return new Promise((resolve, reject) => {
      let command;

      switch (this.platform) {
        case "win32":
          command = "wmic printer get name /format:list";
          break;
        case "darwin":
        case "linux":
          command = "lpstat -p";
          break;
        default:
          reject(new Error("Unsupported platform"));
          return;
      }

      exec(command, (error, stdout, stderr) => {
        if (error) {
          console.warn("Failed to get printers:", error.message);
          resolve([]); // Return empty array instead of rejecting
          return;
        }

        const printers = this.parsePrinterList(stdout);
        resolve(printers);
      });
    });
  }

  // Parse printer list from system output
  parsePrinterList(output) {
    const printers = [];
    const lines = output.split("\n");

    switch (this.platform) {
      case "win32":
        lines.forEach((line) => {
          if (line.startsWith("Name=")) {
            const name = line.substring(5).trim();
            if (name && name !== "") {
              printers.push(name);
            }
          }
        });
        break;
      case "darwin":
      case "linux":
        lines.forEach((line) => {
          const match = line.match(/printer (.+) is/);
          if (match) {
            printers.push(match[1]);
          }
        });
        break;
    }

    return printers;
  }

  // Print on Windows
  async printWindows(imagePath, copies = 1) {
    const psScript = `
      Add-Type -AssemblyName System.Drawing
      Add-Type -AssemblyName System.Windows.Forms
      
      try {
        $image = [System.Drawing.Image]::FromFile("${imagePath.replace(
          /\\/g,
          "\\\\"
        )}")
        $printDocument = New-Object System.Drawing.Printing.PrintDocument
        
        $printDocument.PrinterSettings.PrinterName = "${this.printerName}"
        $printDocument.PrinterSettings.Copies = ${copies}
        
        # Set paper size to 40x30mm
        $paperSize = New-Object System.Drawing.Printing.PaperSize("Custom", 157, 118)
        $printDocument.DefaultPageSettings.PaperSize = $paperSize
        $printDocument.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
        
        $printDocument.add_PrintPage({
          param($sender, $e)
          $e.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
          $e.Graphics.DrawImage($image, 0, 0, $e.PageSettings.PaperSize.Width, $e.PageSettings.PaperSize.Height)
        })
        
        $printDocument.Print()
        $image.Dispose()
        Write-Host "SUCCESS: Printed ${copies} copies"
      }
      catch {
        Write-Error $_.Exception.Message
        exit 1
      }
    `;

    return new Promise((resolve, reject) => {
      const psProcess = spawn("powershell", ["-Command", psScript], {
        stdio: ["ignore", "pipe", "pipe"],
      });

      let output = "";
      let error = "";

      psProcess.stdout.on("data", (data) => {
        output += data.toString();
      });

      psProcess.stderr.on("data", (data) => {
        error += data.toString();
      });

      psProcess.on("close", (code) => {
        if (code === 0) {
          resolve(output);
        } else {
          reject(new Error(`Print failed: ${error || "Unknown error"}`));
        }
      });

      psProcess.on("error", (err) => {
        reject(new Error(`Failed to start PowerShell: ${err.message}`));
      });
    });
  }

  // Print on Unix systems
  async printUnix(imagePath, copies = 1) {
    const args = [
      "-d",
      this.printerName,
      "-n",
      copies.toString(),
      "-o",
      "media=Custom.40x30mm",
      "-o",
      "fit-to-page",
      imagePath,
    ];

    return new Promise((resolve, reject) => {
      const lpProcess = spawn("lp", args, {
        stdio: ["ignore", "pipe", "pipe"],
      });

      let output = "";
      let error = "";

      lpProcess.stdout.on("data", (data) => {
        output += data.toString();
      });

      lpProcess.stderr.on("data", (data) => {
        error += data.toString();
      });

      lpProcess.on("close", (code) => {
        if (code === 0) {
          resolve(output || `Printed ${copies} copies successfully`);
        } else {
          reject(new Error(`lp error: ${error || "Unknown error"}`));
        }
      });

      lpProcess.on("error", (err) => {
        reject(new Error(`Failed to start lp: ${err.message}`));
      });
    });
  }

  // Set printer
  setPrinter(printerName) {
    this.printerName = printerName;
    console.log(`🖨️  Printer set to: ${printerName}`);
  }

  // Main print method for EAN8
  async printEAN8(ean8Code, productName = "", copies = 1, savePath = null) {
    console.log(`\n🏷️  Printing EAN8 label:`);
    console.log(`   Barcode: ${ean8Code}`);
    console.log(`   Product: ${productName || "No name"}`);
    console.log(`   Copies: ${copies}`);
    console.log(`   Printer: ${this.printerName || "None selected"}`);

    if (!this.printerName) {
      throw new Error("No printer selected. Use setPrinter() first.");
    }

    // Validate EAN8
    const validation = this.validateEAN8(ean8Code);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    // Create image
    const canvas = this.createEAN8Image(ean8Code, productName);

    // Save to temp for printing
    const tempFilename = `print_ean8_${ean8Code}_${Date.now()}.png`;
    const tempPath = this.saveImage(canvas, tempFilename);

    // Save permanent copy if requested
    if (savePath) {
      const dir = path.dirname(savePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const buffer = canvas.toBuffer("image/png");
      fs.writeFileSync(savePath, buffer);
      console.log(`💾 Saved permanent copy: ${savePath}`);
    }

    try {
      let result;

      switch (this.platform) {
        case "win32":
          result = await this.printWindows(tempPath, copies);
          break;
        case "darwin":
        case "linux":
          result = await this.printUnix(tempPath, copies);
          break;
        default:
          throw new Error("Unsupported platform");
      }

      console.log(`✅ Print successful: ${result.trim()}`);
      return { success: true, result, ean8Code, copies };
    } catch (error) {
      console.error(`❌ Print failed: ${error.message}`);
      throw error;
    } finally {
      // Clean up temp file
      try {
        if (fs.existsSync(tempPath)) {
          fs.unlinkSync(tempPath);
        }
      } catch (e) {
        console.warn("Failed to clean up temp file:", e.message);
      }
    }
  }

  // Generate sample EAN8
  async generateSample(
    productId = 1,
    productName = "Sample Product",
    outputDir = null
  ) {
    const ean8Code = this.generateEAN8FromProductId(productId);
    const canvas = this.createEAN8Image(ean8Code, productName);

    const filename = `sample_ean8_${ean8Code}.png`;
    const outputPath = this.saveImage(canvas, filename, outputDir);

    console.log(`\n🏷️  EAN8 Sample Generated:`);
    console.log(`   Product ID: ${productId}`);
    console.log(`   EAN8 Code: ${ean8Code}`);
    console.log(`   Product Name: ${productName}`);
    console.log(`   File: ${outputPath}`);

    return { ean8Code, outputPath, productId, productName };
  }

  // Batch print multiple products
  async batchPrint(products, copies = 1) {
    const results = [];

    for (const product of products) {
      try {
        const ean8Code =
          product.barcode || this.generateEAN8FromProductId(product.id);
        const result = await this.printEAN8(ean8Code, product.name, copies);
        results.push({ productId: product.id, success: true, ...result });

        // Small delay between prints
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch (error) {
        results.push({
          productId: product.id,
          success: false,
          error: error.message,
        });
      }
    }

    return results;
  }
}

module.exports = SimpleBarcodeEAN8Printer;
