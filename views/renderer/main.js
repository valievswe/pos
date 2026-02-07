import { loadData, submitData, initializeProductPage } from "./product.js";
import { initializeSalesPage } from "./sales.js";
import { initializeReportsPage } from "./reports.js";
import { initializeDebtsPage } from "./debts.js";

export async function loadProductFormView() {
  try {
    console.log("Loading product form view...");
    // 1. Load HTML into .main
    const html = await window.api.loadHtml("product.add.html");
    const container = document.querySelector(".main");
    container.innerHTML = html;

    // 2. Initialize the product page after HTML is loaded
    initializeProductPage();
    console.log("Product page loaded successfully");
  } catch (error) {
    console.error("Error loading product page:", error);
  }
}

export async function loadSales() {
  try {
    console.log("Loading sales page...");
    // Load html into .main
    const html = await window.api.loadHtml("sales.html");
    const container = document.querySelector(".main");
    container.innerHTML = html;

    // Initialize sales page after HTML is loaded
    initializeSalesPage();
    console.log("Sales page loaded successfully");
  } catch (error) {
    console.error("Error loading sales page:", error);
  }
}

export async function loadReports() {
  try {
    console.log("Loading reports page...");
    // Load html into .main
    const html = await window.api.loadHtml("reports.html");
    console.log("Reports HTML loaded, length:", html.length);

    const container = document.querySelector(".main");
    if (!container) {
      throw new Error("Main container not found!");
    }

    container.innerHTML = html;
    console.log("HTML inserted into container");

    // Initialize reports page after HTML is loaded
    console.log("Initializing reports page...");
    initializeReportsPage();
    console.log("Reports page loaded successfully");
  } catch (error) {
    console.error("Error loading reports page:", error);
    alert("Reports sahifasini yuklashda xatolik: " + error.message);
  }
}

export async function loadDebtsPage() {
  try {
    console.log("Loading debts page...");
    // Load the debts.html content
    const html = await window.api.loadHtml("debts.html");
    const container = document.querySelector(".main");
    container.innerHTML = html;

    // Initialize the debts page logic after its HTML is on the screen
    initializeDebtsPage();
    console.log("Debts page loaded successfully");
  } catch (error) {
    console.error("Error loading debts page:", error);
    alert("Qarzlar sahifasini yuklashda xatolik: " + error.message);
  }
}
