/**
 * Phone Store Warehouse — Application logic
 */

const STORAGE_KEY = "phoneStoreData";

let products = [];
let soldProducts = [];
let returnedProducts = [];
let expenses = [];
let notified = new Set();

// ——— Persistence ———

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    products = data.products || [];
    soldProducts = data.soldProducts || [];
    returnedProducts = data.returnedProducts || [];
    expenses = data.expenses || [];
  } catch {
    products = [];
    soldProducts = [];
    returnedProducts = [];
    expenses = [];
  }
}

function saveData() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ products, soldProducts, returnedProducts, expenses })
  );
}

// ——— UI helpers ———

function showToast(message, type = "success") {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

function formatMoney(n) {
  return new Intl.NumberFormat("uz-UZ").format(n) + " so'm";
}

// ——— Navigation ———

function showSection(id) {
  document.querySelectorAll(".section").forEach((sec) => {
    sec.classList.remove("active");
  });
  document.getElementById(id)?.classList.add("active");

  document.querySelectorAll(".menu-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.section === id);
  });

  closeSidebar();
}

function openSidebar() {
  document.querySelector(".sidebar")?.classList.add("open");
  document.getElementById("overlay")?.classList.add("visible");
  document.body.style.overflow = "hidden";
}

function closeSidebar() {
  document.querySelector(".sidebar")?.classList.remove("open");
  document.getElementById("overlay")?.classList.remove("visible");
  document.body.style.overflow = "";
}

// ——— Modal ———

let modalCallback = null;

function openModal(title, fields, onConfirm) {
  const modal = document.getElementById("modal");
  const body = document.getElementById("modalBody");
  const titleEl = document.getElementById("modalTitle");

  titleEl.textContent = title;
  body.innerHTML = fields
    .map(
      (f) => `
    <div class="form-group" style="margin-bottom:1rem">
      <label for="modal_${f.id}">${f.label}</label>
      <input type="${f.type || "text"}" id="modal_${f.id}" placeholder="${f.placeholder || ""}" ${f.required ? "required" : ""}>
    </div>
  `
    )
    .join("");

  modalCallback = onConfirm;
  modal.classList.add("open");
  body.querySelector("input")?.focus();
}

function closeModal() {
  document.getElementById("modal")?.classList.remove("open");
  modalCallback = null;
}

function confirmModal() {
  if (!modalCallback) return;
  const inputs = document.querySelectorAll("#modalBody input");
  const values = {};
  inputs.forEach((inp) => {
    const key = inp.id.replace("modal_", "");
    values[key] = inp.type === "number" ? Number(inp.value) : inp.value;
  });
  modalCallback(values);
  closeModal();
}

// ——— Products ———

function addProduct() {
  const name = document.getElementById("name").value.trim();
  const price = Number(document.getElementById("price").value);
  const quantity = Number(document.getElementById("quantity").value);

  if (!name || !price || !quantity) {
    showToast("Barcha maydonlarni to'ldiring", "error");
    return;
  }

  if (price < 0 || quantity < 0) {
    showToast("Narx va miqdor musbat bo'lishi kerak", "error");
    return;
  }

  products.push({
    id: Date.now(),
    name,
    price,
    quantity,
  });

  document.getElementById("name").value = "";
  document.getElementById("price").value = "";
  document.getElementById("quantity").value = "";

  renderProducts();
  saveData();
  showToast("Mahsulot qo'shildi");
}

function renderProducts() {
  const table = document.getElementById("productTable");
  if (!table) return;

  if (products.length === 0) {
    table.innerHTML = `<tr class="empty-row"><td colspan="4">Hali mahsulot yo'q</td></tr>`;
    updateDashboard();
    return;
  }

  table.innerHTML = products
    .map(
      (product) => `
    <tr>
      <td><strong>${escapeHtml(product.name)}</strong></td>
      <td>${formatMoney(product.price)}</td>
      <td>${product.quantity}</td>
      <td>
        <div class="actions">
          <button class="action-btn sell" data-action="sell" data-id="${product.id}">Sotish</button>
          <button class="action-btn return" data-action="return" data-id="${product.id}">Qaytarish</button>
          <button class="action-btn delete" data-action="delete" data-id="${product.id}">O'chirish</button>
        </div>
      </td>
    </tr>
  `
    )
    .join("");

  updateDashboard();
  checkStock();
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function sellProduct(id) {
  const product = products.find((p) => p.id === id);
  if (!product) return;

  openModal(
    `"${product.name}" sotish`,
    [
      {
        id: "amount",
        label: "Miqdor",
        type: "number",
        placeholder: "Nechta?",
        required: true,
      },
    ],
    ({ amount }) => {
      if (!amount || amount <= 0) {
        showToast("Noto'g'ri miqdor", "error");
        return;
      }
      if (amount > product.quantity) {
        showToast(`Faqat ${product.quantity} ta mavjud`, "error");
        return;
      }
      product.quantity -= amount;
      soldProducts.push({
        name: product.name,
        quantity: amount,
        total: amount * product.price,
      });
      renderSold();
      renderProducts();
      saveData();
      showToast("Sotuv qayd etildi");
    }
  );
}

function returnProduct(id) {
  const product = products.find((p) => p.id === id);
  if (!product) return;

  openModal(
    `"${product.name}" qaytarish`,
    [
      {
        id: "amount",
        label: "Miqdor",
        type: "number",
        placeholder: "Nechta?",
        required: true,
      },
      {
        id: "reason",
        label: "Sabab",
        type: "text",
        placeholder: "Qaytarish sababi",
        required: true,
      },
    ],
    ({ amount, reason }) => {
      if (!amount || amount <= 0) {
        showToast("Noto'g'ri miqdor", "error");
        return;
      }
      if (!reason?.trim()) {
        showToast("Sababni kiriting", "error");
        return;
      }
      product.quantity += amount;
      returnedProducts.push({
        name: product.name,
        quantity: amount,
        reason: reason.trim(),
      });
      renderReturned();
      renderProducts();
      saveData();
      showToast("Qaytarish qayd etildi");
    }
  );
}

function deleteProduct(id) {
  if (!confirm("Mahsulotni o'chirishni tasdiqlaysizmi?")) return;
  products = products.filter((p) => p.id !== id);
  renderProducts();
  saveData();
  showToast("Mahsulot o'chirildi");
}

// ——— Sold & Returned ———

function renderSold() {
  const table = document.getElementById("soldTable");
  if (!table) return;

  if (soldProducts.length === 0) {
    table.innerHTML = `<tr class="empty-row"><td colspan="3">Sotuvlar yo'q</td></tr>`;
    updateDashboard();
    return;
  }

  table.innerHTML = soldProducts
    .map(
      (item) => `
    <tr>
      <td><strong>${escapeHtml(item.name)}</strong></td>
      <td>${item.quantity}</td>
      <td>${formatMoney(item.total)}</td>
    </tr>
  `
    )
    .join("");

  updateDashboard();
}

function renderReturned() {
  const table = document.getElementById("returnedTable");
  if (!table) return;

  if (returnedProducts.length === 0) {
    table.innerHTML = `<tr class="empty-row"><td colspan="3">Qaytarishlar yo'q</td></tr>`;
    updateDashboard();
    return;
  }

  table.innerHTML = returnedProducts
    .map(
      (item) => `
    <tr>
      <td><strong>${escapeHtml(item.name)}</strong></td>
      <td>${item.quantity}</td>
      <td>${escapeHtml(item.reason)}</td>
    </tr>
  `
    )
    .join("");

  updateDashboard();
}

function updateDashboard() {
  const soldCount = soldProducts.reduce((a, b) => a + b.quantity, 0);
  const remainingCount = products.reduce((a, b) => a + b.quantity, 0);
  const returnedCount = returnedProducts.reduce((a, b) => a + b.quantity, 0);
  const totalRevenue = soldProducts.reduce((a, b) => a + b.total, 0);
  const totalExpense = expenses.reduce((a, b) => a + b.amount, 0);
  const netProfit = totalRevenue - totalExpense;

  setText("soldCount", soldCount);
  setText("remainingCount", remainingCount);
  setText("returnedCount", returnedCount);
  setText("reportSold", soldCount);
  setText("reportReturned", returnedCount);
  setText("reportExpense", formatMoney(totalExpense));
  setText("reportRevenue", formatMoney(totalRevenue));
  setText("reportProfit", formatMoney(netProfit));
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

// ——— Expenses ———

function addExpense() {
  const name = document.getElementById("expenseName").value.trim();
  const amount = Number(document.getElementById("expenseAmount").value);

  if (!name || !amount) {
    showToast("Barcha maydonlarni to'ldiring", "error");
    return;
  }

  if (amount < 0) {
    showToast("Miqdor musbat bo'lishi kerak", "error");
    return;
  }

  expenses.push({ name, amount });

  document.getElementById("expenseName").value = "";
  document.getElementById("expenseAmount").value = "";

  renderExpenses();
  saveData();
  showToast("Xarajat qo'shildi");
}

function renderExpenses() {
  const table = document.getElementById("expenseTable");
  if (!table) return;

  if (expenses.length === 0) {
    table.innerHTML = `<tr class="empty-row"><td colspan="2">Xarajatlar yo'q</td></tr>`;
    updateDashboard();
    return;
  }

  table.innerHTML = expenses
    .map(
      (item) => `
    <tr>
      <td><strong>${escapeHtml(item.name)}</strong></td>
      <td>${formatMoney(item.amount)}</td>
    </tr>
  `
    )
    .join("");

  const total = expenses.reduce((a, b) => a + b.amount, 0);
  setText("expenseTotal", formatMoney(total));

  updateDashboard();
}

// ——— Stock notifications ———

function checkStock() {
  const box = document.getElementById("notifBox");
  if (!box) return;

  products.forEach((p) => {
    if (p.quantity < 5 && !notified.has(p.id)) {
      const div = document.createElement("div");
      div.className = "notif";
      div.textContent = `⚠️ ${p.name} kam qoldi (${p.quantity})`;

      div.onclick = () => {
        showToast(`${p.name} mahsuloti kam qoldi: ${p.quantity} ta`, "error");
      };

      box.appendChild(div);
      notified.add(p.id);

      setTimeout(() => {
        div.style.opacity = "0";
        div.style.transform = "translateY(20px)";
        setTimeout(() => div.remove(), 500);
      }, 20000);
    }
  });
}

// ——— Event delegation ———

function initEvents() {
  document.querySelectorAll(".menu-btn").forEach((btn) => {
    btn.addEventListener("click", () => showSection(btn.dataset.section));
  });

  document.getElementById("addProductBtn")?.addEventListener("click", addProduct);
  document.getElementById("addExpenseBtn")?.addEventListener("click", addExpense);

  document.getElementById("expenseForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    addExpense();
  });

  document.getElementById("productTable")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const action = btn.dataset.action;
    if (action === "sell") sellProduct(id);
    else if (action === "return") returnProduct(id);
    else if (action === "delete") deleteProduct(id);
  });

  document.getElementById("menuToggle")?.addEventListener("click", openSidebar);
  document.getElementById("overlay")?.addEventListener("click", closeSidebar);

  document.getElementById("modalConfirm")?.addEventListener("click", confirmModal);
  document.getElementById("modalCancel")?.addEventListener("click", closeModal);
  document.getElementById("modal")?.addEventListener("click", (e) => {
    if (e.target.id === "modal") closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  document.getElementById("productForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    addProduct();
  });
}

// ——— Init ———

document.addEventListener("DOMContentLoaded", () => {
  loadData();
  initEvents();
  renderProducts();
  renderSold();
  renderReturned();
  renderExpenses();
  showSection("dashboard");
});
