// electron/receiptPrinter.js - Based on working ReceiptImagePrinter

const { createCanvas } = require("canvas");
const { spawn, exec } = require("child_process");
const os = require("os");
const fs = require("fs");
const path = require("path");
const { cursorTo } = require("readline");

/**
 * Receipt printer class optimized for thermal printers (based on working code)
 */
class ThermalReceiptPrinter {
  constructor() {
    this.platform = process.platform;
    this.printerName = null;
    this.paperWidth = 58; // mm
    this.printWidth = 48; // mm actual print width
    this.dpi = 203; // Standard thermal printer DPI
    this.pixelWidth = 384; // Exact specification: 384 dots/line
    this.fontSize = 32; // Optimized font size for good visibility
    this.lineHeight = 40; // Based on font size + spacing
    this.charactersPerLine = 32; // Font A specification

    // FIXED: Better margins for proper alignment
    this.leftMargin = 10; // Increased left margin to center content
    this.rightMargin = 15; // Right margin for symmetry
    this.printableWidth = this.pixelWidth - this.leftMargin - this.rightMargin; // 336 pixels

    this.storeInfo = {
      name: "Ortig'ali",
      address: "O'zbekiston tumani ",
      city: "Farg'ona O'zbekiston",
      phone: "Tel: +998 91 685 68 78",
      program: "Dastur: Do'kondor ",
    };
  }

  // Format currency in Uzbek som
  formatCurrency(amount) {
    return parseFloat(amount).toLocaleString("uz-UZ") + " so'm";
  }

  // Generate unique receipt number
  generateReceiptNumber() {
    const now = new Date();
    const date = now.toISOString().slice(0, 10).replace(/-/g, "");
    const time = now.toTimeString().slice(0, 8).replace(/:/g, "");
    return `${date}${time}${Math.floor(Math.random() * 100)}`;
  }

  drawText(
    ctx,
    text,
    x,
    y,
    fontSize = this.fontSize,
    bold = false,
    center = false
  ) {
    const fontWeight = bold ? "700" : "600";
    ctx.font = `${fontWeight} ${fontSize}px "Arial", "Liberation Sans", sans-serif`;
    ctx.fillStyle = "#000000";
    ctx.textBaseline = "top";

    // FIXED: Proper positioning
    if (center) {
      const textWidth = ctx.measureText(text).width;
      x = this.leftMargin + (this.printableWidth - textWidth) / 2;
    } else {
      x = this.leftMargin + (x || 0); // Add left margin to all text
    }

    ctx.fillText(text, x, y);
    return y + this.lineHeight;
  }

  drawLine(ctx, y, thickness = 2) {
    ctx.fillStyle = "#000000";
    // FIXED: Line starts from left margin and uses printable width
    ctx.fillRect(this.leftMargin, y - 8, this.printableWidth, thickness);
    return y + this.lineHeight;
  }

  // Draw left-right aligned text (same as working code)
  drawLeftRight(
    ctx,
    leftText,
    rightText,
    y,
    fontSize = this.fontSize,
    bold = false
  ) {
    const fontWeight = bold ? "700" : "600";
    ctx.font = `${fontWeight} ${fontSize}px "Arial", "Liberation Sans", sans-serif`;
    ctx.fillStyle = "#000000";
    ctx.textBaseline = "top";

    ctx.fillText(leftText, this.leftMargin, y);

    const rightWidth = ctx.measureText(rightText).width;
    const rightX = this.pixelWidth - this.rightMargin - rightWidth;
    ctx.fillText(rightText, rightX, y);

    return y + this.lineHeight;
  }

  createReceiptImage(receiptData) {
    // Calculate height based on content
    const estimatedLines = 25 + receiptData.cart.length * 3;
    const canvasHeight = estimatedLines * this.lineHeight + 100;

    console.log(
      `🧾 Creating thermal receipt: ${this.pixelWidth}x${canvasHeight}px`
    );
    console.log(
      `Print margins: Left=${this.leftMargin}px, Right=${this.rightMargin}px`
    );
    console.log(`Printable width: ${this.printableWidth}px`);

    const canvas = createCanvas(this.pixelWidth, canvasHeight);
    const ctx = canvas.getContext("2d");

    // White background for thermal contrast
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, this.pixelWidth, canvasHeight);

    let currentY = 20;

    // Store header - FIXED: Properly centered
    currentY = this.drawText(
      ctx,
      this.storeInfo.name,
      0,
      currentY,
      this.fontSize + 8,
      true,
      true
    );

    currentY = this.drawText(
      ctx,
      this.storeInfo.address,
      0,
      currentY,
      this.fontSize - 8,
      false,
      true
    );

    currentY = this.drawText(
      ctx,
      this.storeInfo.city,
      0,
      currentY,
      this.fontSize - 8,
      false,
      true
    );

    currentY = this.drawText(
      ctx,
      this.storeInfo.phone,
      0,
      currentY,
      this.fontSize - 8,
      false,
      true
    );

    currentY = this.drawText(
      ctx,
      this.storeInfo.program,
      0,
      currentY,
      this.fontSize - 8,
      false,
      true
    );

    currentY += 20;

    // Receipt header
    currentY = this.drawText(
      ctx,
      "SAVDO CHEKI",
      0,
      currentY,
      this.fontSize + 4,
      true,
      true
    );
    currentY = this.drawLine(ctx, currentY, 3);

    // Date and receipt details
    const date = new Date().toLocaleString("uz-UZ");
    const dateParts = date.split(",");

    currentY = this.drawLeftRight(
      ctx,
      "Sana:",
      dateParts[0]?.trim() || "",
      currentY,
      this.fontSize - 8
    );

    currentY = this.drawLeftRight(
      ctx,
      "Vaqt:",
      dateParts[1]?.trim() || "",
      currentY,
      this.fontSize - 8
    );

    // Receipt number
    const receiptNum = this.generateReceiptNumber().slice(-8);
    currentY = this.drawLeftRight(
      ctx,
      "Chek #:",
      receiptNum,
      currentY,
      this.fontSize - 8
    );

    currentY = this.drawLine(ctx, currentY, 2);

    // Items header
    currentY = this.drawLeftRight(
      ctx,
      "MAHSULOT",
      "SUMMA",
      currentY,
      this.fontSize - 4,
      true
    );
    currentY = this.drawLine(ctx, currentY, 2);

    // Items - FIXED: Better alignment and text wrapping
    let subtotal = 0;
    receiptData.cart.forEach((item) => {
      const itemTotal = item.quantity * item.unitPrice;
      subtotal += itemTotal;

      // FIXED: Product name with proper wrapping if too long
      const maxProductNameWidth = this.printableWidth - 80; // Leave space for price
      if (ctx.measureText(item.productName).width > maxProductNameWidth) {
        // Use text wrapping for long names
        currentY = this.drawWrappedText(
          ctx,
          item.productName,
          0,
          currentY,
          maxProductNameWidth,
          this.fontSize - 6
        );
      } else {
        currentY = this.drawText(
          ctx,
          item.productName,
          0,
          currentY,
          this.fontSize - 6
        );
      }

      // Quantity and price line - FIXED: Better spacing
      const qtyLine = `${item.quantity} x ${this.formatCurrency(
        item.unitPrice
      )}`;
      currentY = this.drawLeftRight(
        ctx,
        qtyLine,
        this.formatCurrency(itemTotal),
        currentY,
        this.fontSize - 10
      );

      currentY += 8; // Spacing between items
    });

    currentY = this.drawLine(ctx, currentY, 2);

    // Totals - FIXED: Better alignment
    currentY = this.drawLeftRight(
      ctx,
      "JAMI:",
      this.formatCurrency(receiptData.total),
      currentY,
      this.fontSize - 2,
      true
    );

    currentY = this.drawLine(ctx, currentY, 3);

    // Payment information
    currentY += 15;
    currentY = this.drawLeftRight(
      ctx,
      "To'landi:",
      this.formatCurrency(receiptData.payment),
      currentY,
      this.fontSize - 6
    );

    if (receiptData.change > 0) {
      currentY = this.drawLeftRight(
        ctx,
        "Qaytim:",
        this.formatCurrency(receiptData.change),
        currentY,
        this.fontSize - 6
      );
    }

    currentY += 15;
    currentY = this.drawLine(ctx, currentY, 2);

    // Footer
    currentY += 15;
    currentY = this.drawText(
      ctx,
      "Xaridingiz uchun rahmat!",
      0,
      currentY,
      this.fontSize - 8,
      false,
      true
    );

    currentY += 30;

    // Create final canvas with exact height
    const finalCanvas = createCanvas(this.pixelWidth, currentY + 40);
    const finalCtx = finalCanvas.getContext("2d");
    finalCtx.fillStyle = "#FFFFFF";
    finalCtx.fillRect(0, 0, this.pixelWidth, currentY + 40);
    finalCtx.drawImage(canvas, 0, 0);

    return finalCanvas;
  }

  // Save to temporary file (same as working code)
  saveToTempFile(canvas, receiptNumber) {
    const buffer = canvas.toBuffer("image/png");
    const timestamp = Date.now();
    const filename = `receipt_${receiptNumber}_${timestamp}.png`;
    const tempPath = path.join(os.tmpdir(), filename);

    fs.writeFileSync(tempPath, buffer);
    console.log(`📄 Receipt image saved: ${tempPath}`);

    return tempPath;
  }

  async printWindows(imagePath) {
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
        
        # Thermal printer specifications: 58mm paper, 48mm print width
        $paperHeight = [Math]::Max(2000, ($image.Height * 100 / $image.Width * 189))
        $customSize = New-Object System.Drawing.Printing.PaperSize("Thermal", 226, $paperHeight)
        $printDocument.DefaultPageSettings.PaperSize = $customSize
        
        # FIXED: Better margins for centering
        $printDocument.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(9, 9, 0, 0)
        
        $printDocument.add_PrintPage({
          param($sender, $e)
          
          # FIXED: Better scaling and positioning
          $targetWidth = 189  # 48mm in hundredths of inch
          $aspectRatio = $image.Height / $image.Width
          $targetHeight = $targetWidth * $aspectRatio
          
          # FIXED: Center the image horizontally
          $xOffset = 9  # Small offset to center on 58mm paper
          $rect = New-Object System.Drawing.Rectangle($xOffset, 0, $targetWidth, $targetHeight)
          $e.Graphics.DrawImage($image, $rect)
        })
        
        $printDocument.Print()
        $image.Dispose()
        Write-Host "THERMAL_RECEIPT_SUCCESS"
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
        if (code === 0 || output.includes("THERMAL_RECEIPT_SUCCESS")) {
          resolve(output);
        } else {
          reject(new Error(`PowerShell error: ${error}`));
        }
      });

      psProcess.on("error", reject);
    });
  }

  // Set printer name
  setPrinter(printerName) {
    this.printerName = printerName;
    console.log(`🖨️ Thermal receipt printer set: ${printerName}`);
  }

  // Main print method
  async printReceipt(receiptData, savePath = null) {
    console.log(`\n🧾 Printing thermal receipt:`);
    console.log(`   Method: Canvas + PNG (proven working method)`);
    console.log(`   Dimensions: 384 dots width (thermal optimized)`);
    console.log(`   Items: ${receiptData.cart.length}`);
    console.log(`   Total: ${this.formatCurrency(receiptData.total)}`);
    console.log(`   Printer: ${this.printerName || "Not selected"}`);

    if (!this.printerName) {
      throw new Error("No printer selected. Use setPrinter() first.");
    }

    // Create receipt image
    const canvas = this.createReceiptImage(receiptData);
    const receiptNumber = this.generateReceiptNumber();
    const imagePath = this.saveToTempFile(canvas, receiptNumber);

    // Save permanent copy if requested
    if (savePath) {
      const buffer = canvas.toBuffer("image/png");
      fs.writeFileSync(savePath, buffer);
      console.log(`   📄 Copy saved: ${savePath}`);
    }

    try {
      let result;

      switch (this.platform) {
        case "win32":
          result = await this.printWindows(imagePath);
          break;
        default:
          throw new Error("Platform not supported yet");
      }

      console.log(`   ✅ Receipt printed successfully`);
      return { success: true, result, receiptNumber };
    } catch (error) {
      console.error(`   ❌ Print error: ${error.message}`);
      throw error;
    } finally {
      // Clean up temp file
      setTimeout(() => {
        if (fs.existsSync(imagePath)) {
          fs.unlinkSync(imagePath);
          console.log(`   🗑️ Temp file cleaned up`);
        }
      }, 2000);
    }
  }
}

/**
 * Get list of available printers
 */
function getAvailablePrinters() {
  return new Promise((resolve, reject) => {
    const command =
      'powershell "Get-Printer | Select-Object Name | ForEach-Object { $_.Name }"';

    exec(command, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }

      const printers = stdout
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && line !== "Name");

      resolve(printers);
    });
  });
}

/**
 * Main print function (interface for your existing code)
 */
async function printReceipt(receiptData, printerName) {
  if (!printerName) {
    return { success: false, error: "No receipt printer specified." };
  }

  try {
    console.log("🔍 Checking available printers...");
    const availablePrinters = await getAvailablePrinters();
    console.log("Available printers:", availablePrinters);

    const printerExists = availablePrinters.some(
      (p) =>
        p.toLowerCase().includes(printerName.toLowerCase()) ||
        printerName.toLowerCase().includes(p.toLowerCase())
    );

    if (!printerExists) {
      return {
        success: false,
        error: `Printer "${printerName}" not found. Available: ${availablePrinters.join(
          ", "
        )}`,
      };
    }

    // Create printer instance
    const printer = new ThermalReceiptPrinter();
    printer.setPrinter(printerName);

    // Print receipt
    const result = await printer.printReceipt(receiptData);

    console.log(`✅ Receipt successfully sent to printer: ${printerName}`);
    return { success: true };
  } catch (error) {
    console.error(`❌ Failed to print receipt to ${printerName}:`, error);
    return { success: false, error: error.message };
  }
}

// Export functions
module.exports = {
  printReceipt,
  getAvailablePrinters,
  ThermalReceiptPrinter,
};
