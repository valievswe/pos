# Dukondor

Desktop inventory and sales app built with Electron and SQLite. It supports product management, barcode label generation/printing (EAN‑8), barcode‑assisted sales with thermal receipt printing, reports, and debt tracking.

## Features
- Products
  - Add/update/delete products with quantity, units, and pricing
  - Pagination, filtering, sorting, and CSV export
  - Barcode panel: printer selection, test print, bulk generate/print labels
- Barcodes (Labels)
  - EAN‑8 generation from product IDs
  - Single and bulk printing via system printers (Windows PowerShell / CUPS)
  - Export barcode list to CSV
- Sales
  - Add to cart by scanning/typing barcode
  - Checkout, change calculation, optional thermal receipt print
- Reports
  - Inventory and financial summaries
- Debts
  - Customer debts and payment tracking

## Requirements
- Node.js 18+ and npm
- OS printing tools
  - Windows: PowerShell available (used to print PNG labels)
  - macOS/Linux: CUPS (`lp`, `lpstat`) for label printing
- Native modules: `better-sqlite3`, `canvas`
  - If native builds fail after install, run: `npm run rebuild`

## Install & Run
```bash
npm install
npm run dev   # or: npm start
```

If you see native module errors for `better-sqlite3` or `canvas`, rebuild:
```bash
npm run rebuild
```

Optional database migrations (when provided):
```bash
npm run migrate
```

## Build (Distribute)
This project uses Electron Builder. Artifacts are created in `dist/`.

```bash
npm run build
```

Targets (configurable in `package.json`):
- Windows: NSIS installer + portable EXE
- macOS: DMG (x64/arm64)
- Linux: AppImage + DEB

## Project Structure
- `electron/main.js` — App bootstrap, DB initialization/migrations, IPC, printing hooks
- `electron/preload.js` — Safe renderer bridge (`window.api`, `window.electronAPI`)
- `electron/db.js` — SQLite access (better‑sqlite3), schema & queries
- `views/index.html` — Shell UI and sidebar
- `views/parts/*.html` — Page templates (products, sales, reports, debts)
- `views/renderer/*.js` — Page controllers for each view
- `barcode/barcode.js` — Label printing engine (EAN‑8), canvas + JsBarcode
- `barcode/printReceipt.js` — Thermal receipt canvas and printing
- `assets/styles/main.css` — Global styles

## Quick Start (Workflow)
1) Launch: `npm start`
2) Open Products (Mahsulotlar) from the sidebar
3) Add a product (name, sell price, quantity, unit)
4) In the barcode panel:
   - Select a printer, test print, generate/print labels
5) Open Sales (Sotish): scan/enter barcodes, checkout, and optionally print receipt

## Printing
- Labels (EAN‑8)
  - Windows: prints through PowerShell (System.Drawing.Printing)
  - macOS/Linux: prints through `lp`
  - Printer list: Windows uses `wmic`, macOS/Linux uses `lpstat -p`
- Thermal Receipts
  - Canvas‑generated receipt printed via system printer

## Troubleshooting
- Native modules fail to load/build:
  - Run `npm run rebuild`
- No printers listed:
  - Windows: ensure PowerShell available and at least one printer installed
  - macOS/Linux: ensure CUPS is installed (`lp`, `lpstat` available)
- Database “no such column” errors:
  - App performs auto‑migrations on startup; restart app; check logs
- Garbled characters in UI text:
  - Some files contain encoding artifacts; see Known Issues

## Known Issues
- Encoding artifacts in some UI strings/logs (garbled characters) in:
  - `views/parts/product.add.html`, `views/renderer/product.js`, `electron/db.js`, `electron/main.js`
- Inline CSS bloat in product page HTML (should be extracted to a dedicated stylesheet)
- Duplicate EAN‑8 validator defined twice in `electron/db.js`
- Mixed usage of `price` vs `sell_price` in renderer code; prefer `sell_price`

## Roadmap
- Register products with existing manufacturer barcodes (EAN‑8/EAN‑13) on create/edit
- Add EAN‑13 label printing for products that already have EAN‑13
- Unify alerts/modals and extract inline CSS to `assets/styles/product.css`
- Remove encoding artifacts; ensure UTF‑8 across assets
- Consolidate barcode schema/migration logic to a single source

## License
ISC — see `package.json`.

