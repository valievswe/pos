// renderer/navigation.js
import {
  loadProductFormView,
  loadSales,
  loadReports,
  loadDebtsPage,
} from "./main.js";

document.addEventListener("DOMContentLoaded", () => {
  console.log("Navigation loaded"); // Debug log

  const openProductBtn = document.getElementById("open-product-page");
  if (openProductBtn) {
    console.log("Product button found"); // Debug log
    openProductBtn.addEventListener("click", (e) => {
      e.preventDefault();
      console.log("Loading product page"); // Debug log
      loadProductFormView();
    });
  } else {
    console.error("Product button not found!");
  }

  const openSalesBtn = document.getElementById("open-sales");
  if (openSalesBtn) {
    console.log("Sales button found"); // Debug log
    openSalesBtn.addEventListener("click", (e) => {
      e.preventDefault();
      console.log("Loading sales page"); // Debug log
      loadSales();
    });
  } else {
    console.error("Sales button not found!");
  }

  const openReportsBtn = document.getElementById("open-reports");
  if (openReportsBtn) {
    console.log("Reports button found"); // Debug log
    openReportsBtn.addEventListener("click", (e) => {
      e.preventDefault();
      console.log("Loading reports page"); // Debug log
      loadReports();
    });
  } else {
    console.error(
      "Reports button not found! Make sure you have a button with id='open-reports' in your HTML"
    );
  }

  const openDebtsBtn = document.getElementById("open-debts");
  if (openDebtsBtn) {
    console.log("Debts button found");
    openDebtsBtn.addEventListener("click", (e) => {
      e.preventDefault();
      console.log("Loading debts page");
      loadDebtsPage();
    });
  } else {
    console.error(
      "Debts button not found! Make sure you have a button with id='open-debts-page' in your HTML."
    );
  }
});
