export function showLoading(text = "Memuat data...") {
  const el = document.getElementById("loadingOverlay");
  const txt = document.getElementById("loadingText");
  if (txt) txt.innerText = text;
  if (el) el.classList.remove("hidden");
}

export function hideLoading() {
  const el = document.getElementById("loadingOverlay");
  if (el) el.classList.add("hidden");
}

export function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const colors = {
    info: "bg-blue-700 text-white",
    success: "bg-emerald-600 text-white",
    warn: "bg-amber-500 text-white",
    error: "bg-rose-600 text-white"
  };

  const toast = document.createElement("div");
  toast.className = `px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2 transition-all duration-300 ${colors[type] || colors.info}`;
  toast.innerText = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("opacity-0", "translate-y-2");
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

export function showView(viewId) {
  const views = ["viewAuth", "viewAdmin", "viewGuru", "viewSiswa", "viewCBT"];
  views.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("hidden", id !== viewId);
  });
}

export function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderMathInElementSafe(el) {
  if (window.renderMathInElement && el) {
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false
      });
    } catch (e) {}
  }
}

export function openModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.remove("hidden");
}

export function closeModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.add("hidden");
}

export function getIndonesianGreeting() {
  const h = new Date().getHours();
  if (h < 11) return "Selamat Pagi";
  if (h < 15) return "Selamat Siang";
  if (h < 18) return "Selamat Sore";
  return "Selamat Malam";
}

export function getIndonesianDateLabel() {
  return new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).toUpperCase();
}

export function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "LN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function applyV20Header(prefix, userName) {
  const greetEl = document.getElementById(`${prefix}Greeting`);
  const nameEl = document.getElementById(`${prefix}GreetingName`);
  const dateEl = document.getElementById(`${prefix}DateLabel`);
  const avatarEl = document.getElementById(`${prefix}Avatar`);
  if (greetEl) greetEl.innerText = getIndonesianGreeting();
  if (nameEl) nameEl.innerText = userName || "Pengguna";
  if (dateEl) dateEl.innerText = getIndonesianDateLabel();
  if (avatarEl) avatarEl.innerText = getInitials(userName);
}

export function setV20NavButtonState(btn, active) {
  if (!btn) return;
  btn.className = active
    ? "w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-500/25 whitespace-nowrap transition"
    : "w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white whitespace-nowrap transition";
}

Object.assign(window, { openModal, closeModal });
