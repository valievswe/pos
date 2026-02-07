// --- INITIALIZATION ---

export function initializeDebtsPage() {
  // Use requestAnimationFrame to wait for the browser to be ready to paint the new DOM
  requestAnimationFrame(() => {
    const addDebtForm = document.getElementById("add-debt-form");

    if (addDebtForm) {
      addDebtForm.addEventListener("submit", handleAddDebt);
      // If the form exists, it's safe to assume the rest of the page exists too.
      // Now we can load the data.
      loadAllDebts();
    } else {
      console.error(
        "FATAL: Could not find #add-debt-form. The debts.html content was not loaded correctly."
      );
      alert("Qarzlar sahifasini yuklashda jiddiy xatolik!");
    }
  });
}

// --- DATA HANDLING ---
async function loadAllDebts() {
  const result = await window.api.debts.getAll();
  if (result.success) {
    renderDebts(result.data);
  } else {
    alert(`Xatolik: ${result.error}`);
  }
}

function showPaymentPrompt(debtAmount, callback) {
  // Prevent creating multiple modals
  if (document.getElementById("payment-prompt-modal")) return;

  const modal = document.createElement("div");
  modal.id = "payment-prompt-modal";
  // We can reuse the 'modal' class from your debts.html styles
  modal.className = "modal";
  modal.style.display = "flex"; // This is needed to make it appear

  // Use your existing CSS classes for a consistent look
  modal.innerHTML = `
        <div class="modal-content">
          <span class="close-modal">×</span>
          <h3>Qarzga to'lov</h3>
          <p style="text-align: center; font-size: 1.1em;">Jami qarz: <strong>${debtAmount.toLocaleString(
            "uz-UZ"
          )} so'm</strong></p>
          
          <div class="form-group">
              <label for="payment-input-modal" style="text-align: center; font-size: 1em; margin-bottom: 10px;">To'lov miqdori:</label>
              <input type="number" id="payment-input-modal" value="${debtAmount}">
          </div>
  
          <div style="margin-top: 25px; text-align: right;">
            <!-- Use the same button style as your "Qarzni Saqlash" button -->
            <button type="button" id="payment-prompt-ok">To'lash</button>
          </div>
        </div>
      `;

  document.body.appendChild(modal);

  const input = document.getElementById("payment-input-modal");
  input.focus();
  input.select();

  const closeModal = () => {
    if (document.body.contains(modal)) {
      document.body.removeChild(modal);
    }
  };

  // Add event listeners for the new modal's buttons
  modal.querySelector(".close-modal").addEventListener("click", closeModal);
  document.getElementById("payment-prompt-ok").addEventListener("click", () => {
    const amount = parseFloat(input.value);
    // The callback will only be executed if the amount is a valid number
    if (!isNaN(amount) && amount > 0) {
      callback(amount);
    }
    closeModal();
  });

  // Also close the modal if the user clicks the background
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal();
    }
  });
}

async function handleAddDebt(event) {
  event.preventDefault();
  const customerName = document.getElementById("customer-name").value;
  const customerPhone = document.getElementById("customer-phone").value;
  const description = document.getElementById("debt-description").value;
  const totalAmount = parseFloat(document.getElementById("debt-amount").value);
  const dueDate = document.getElementById("debt-due-date").value;

  if (
    !customerName ||
    !customerPhone ||
    !description ||
    !totalAmount ||
    !dueDate
  ) {
    alert("Barcha majburiy maydonlarni to'ldiring!");
    return;
  }

  const result = await window.api.debts.add(
    customerName,
    customerPhone,
    description,
    totalAmount,
    dueDate
  );

  if (result.success) {
    alert("Yangi qarz muvaffaqiyatli saqlandi!");
    event.target.reset(); // Clear the form
    loadAllDebts(); // Refresh the list
  } else {
    alert(`Xatolik: ${result.error}`);
  }
}

async function handlePayDebt(debtId, totalDebt) {
  // Call our new custom prompt
  showPaymentPrompt(totalDebt, async (amount) => {
    // This code runs after the user enters an amount and clicks "To'lash"
    if (amount === null || isNaN(amount) || amount <= 0) {
      alert("Noto'g'ri summa kiritildi.");
      return;
    }

    const result = await window.api.debts.pay(debtId, amount);
    if (result.success) {
      alert("To'lov qabul qilindi!");
      loadAllDebts();
    } else {
      alert(`Xatolik: ${result.error}`);
    }
  });
}
async function handleDeleteDebt(debtId) {
  if (confirm("Ushbu qarz yozuvini o'chirishni tasdiqlaysizmi?")) {
    const result = await window.api.debts.delete(debtId);
    if (result.success) {
      alert("Qarz o'chirildi.");
      loadAllDebts();
    } else {
      alert(`Xatolik: ${result.error}`);
    }
  }
}

// --- UI RENDERING ---
function renderDebts(debts) {
  // Note the ID change here to match the new HTML
  const container = document.getElementById("debt-list-container");
  if (!container) return;

  if (debts.length === 0) {
    container.innerHTML = "<div>Hozircha aktiv qarzlar yo'q.</div>";
    return;
  }

  container.innerHTML = `
        <div class="debt-list-header">
            <span>Mijoz</span>
            <span>Tavsif</span>
            <span>Qarz miqdori</span>
            <span>To'lash sanasi</span>
            <span>Amallar</span>
        </div>
        ${debts
          .map((debt) => {
            const remaining = debt.total_amount - debt.amount_paid;
            // Format due date for better readability
            const dueDate = new Date(debt.due_date).toLocaleDateString("uz-UZ");
            return `
            <div class="debt-list-item">
                <div data-label="Mijoz:" class="debt-customer-info">
                    <strong>${debt.customer_name}</strong><br>
                    <small>${debt.customer_phone}</small>
                </div>
                <div data-label="Tavsif:">${debt.description}</div>
                <div data-label="Qarz:" class="debt-amount-info">
                    <strong>${remaining.toLocaleString(
                      "uz-UZ"
                    )} so'm</strong><br>
                    <small>Jami: ${debt.total_amount.toLocaleString(
                      "uz-UZ"
                    )}</small>
                </div>
                <div data-label="Sana:">${dueDate}</div>
                <div class="debt-actions">
                    <button class="debt-pay-btn" onclick="handlePayDebt(${
                      debt.id
                    }, ${remaining})">To'lov</button>
                    <button class="debt-delete-btn" onclick="handleDeleteDebt(${
                      debt.id
                    })">O'chirish</button>
                </div>
            </div>`;
          })
          .join("")}
    `;
}

// Make functions accessible from the HTML onclick attributes
window.handlePayDebt = handlePayDebt;
window.handleDeleteDebt = handleDeleteDebt;
