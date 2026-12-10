import {
  isFirebaseConfigured,
  authRegisterPrimary,
  authLoginPrimary,
  authLogoutPrimary,
  onAuthChanged,
  fsGetDoc,
  fsSetDoc
} from "./firebase.js";
import { showLoading, hideLoading, showToast, showView } from "./ui.js";

let currentUser = null;
let currentSchool = null;
let isRegistering = false;

export function getCurrentUser() {
  return currentUser;
}

export function getCurrentSchool() {
  return currentSchool;
}

export function setCurrentSession(user, school) {
  currentUser = user;
  currentSchool = school;
}

export function makeStudentAuthEmail(schoolCode, nisn) {
  const cleanSchool = String(schoolCode).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const cleanNisn = String(nisn).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return `${cleanNisn}@${cleanSchool}.lms.local`;
}

export function switchAuthTab(tab) {
  const tabs = ["SISWA", "GURU", "DAFTAR"];
  tabs.forEach(t => {
    const form = document.getElementById(`formAuth${t}`);
    const btn = document.getElementById(`tabBtn${t}`);
    const active = t === tab;
    if (form) form.classList.toggle("hidden", !active);
    if (btn) {
      btn.className = active
        ? "py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-white text-blue-700 shadow-sm transition"
        : "py-2.5 text-xs sm:text-sm font-semibold rounded-xl text-slate-500 hover:text-blue-600 transition";
    }
  });
}

export async function handleRegisterSchool(e) {
  e.preventDefault();
  if (!isFirebaseConfigured()) {
    return showToast("Konfigurasi Firebase di js/config.js belum diisi.", "error");
  }

  const namaSekolah = document.getElementById("regNamaSekolah").value.trim();
  const jenjang = document.getElementById("regJenjang").value;
  const kodeSekolah = document.getElementById("regKodeSekolah").value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const namaAdmin = document.getElementById("regNamaAdmin").value.trim();
  const email = document.getElementById("regEmailAdmin").value.trim();
  const password = document.getElementById("regPassAdmin").value.trim();

  if (!namaSekolah || !kodeSekolah || !namaAdmin || !email || !password) {
    return showToast("Semua kolom wajib diisi.", "error");
  }
  if (kodeSekolah.length < 4) {
    return showToast("Kode Sekolah minimal 4 karakter (huruf/angka).", "error");
  }
  if (password.length < 6) {
    return showToast("Password minimal 6 karakter.", "error");
  }

  showLoading("Mendaftarkan sekolah baru...");
  isRegistering = true;
  try {
    const existingSchool = await fsGetDoc("schools", kodeSekolah);
    if (existingSchool) {
      hideLoading();
      return showToast(`Kode Sekolah "${kodeSekolah}" sudah dipakai. Pilih kode lain.`, "error");
    }

    const fbUser = await authRegisterPrimary(email, password);
    const now = new Date().toISOString();

    const schoolData = {
      school_id: kodeSekolah,
      nama: namaSekolah,
      jenjang,
      rombel: [],
      status: "AKTIF",
      owner_uid: fbUser.uid,
      created_at: now
    };

    const userData = {
      uid: fbUser.uid,
      school_id: kodeSekolah,
      role: "ADMIN",
      nama: namaAdmin,
      email,
      status: "AKTIF",
      created_at: now
    };

    await fsSetDoc("schools", kodeSekolah, schoolData, false);
    await fsSetDoc("users", fbUser.uid, userData, false);

    setCurrentSession({ id: fbUser.uid, ...userData }, { id: kodeSekolah, ...schoolData });
    hideLoading();
    showToast("Sekolah berhasil didaftarkan!", "success");
    await window.loadAdminDashboard();
  } catch (err) {
    hideLoading();
    let msg = err.message;
    if (err.code === "auth/email-already-in-use") msg = "Email sudah terdaftar. Gunakan email lain atau masuk.";
    showToast("Gagal mendaftar: " + msg, "error");
  } finally {
    isRegistering = false;
  }
}

export async function handleLoginGuru(e) {
  e.preventDefault();
  if (!isFirebaseConfigured()) {
    return showToast("Konfigurasi Firebase di js/config.js belum diisi.", "error");
  }

  const email = document.getElementById("loginGuruEmail").value.trim();
  const password = document.getElementById("loginGuruPass").value.trim();
  if (!email || !password) return showToast("Email dan Password wajib diisi.", "error");

  showLoading("Memverifikasi akun...");
  try {
    const fbUser = await authLoginPrimary(email, password);
    await routeAuthenticatedUser(fbUser);
  } catch (err) {
    hideLoading();
    showToast("Login gagal: periksa kembali Email dan Password.", "error");
  }
}

export async function handleLoginSiswa(e) {
  e.preventDefault();
  if (!isFirebaseConfigured()) {
    return showToast("Konfigurasi Firebase di js/config.js belum diisi.", "error");
  }

  const kodeSekolah = document.getElementById("loginSiswaSekolah").value.trim().toUpperCase();
  const nisn = document.getElementById("loginSiswaNisn").value.trim();
  const pin = document.getElementById("loginSiswaPin").value.trim();

  if (!kodeSekolah || !nisn || !pin) {
    return showToast("Kode Sekolah, NISN/Username, dan PIN wajib diisi.", "error");
  }

  showLoading("Memeriksa akun siswa...");
  try {
    const email = makeStudentAuthEmail(kodeSekolah, nisn);
    const fbUser = await authLoginPrimary(email, pin);
    await routeAuthenticatedUser(fbUser);
  } catch (err) {
    hideLoading();
    showToast("Login gagal: periksa Kode Sekolah, NISN, dan PIN Anda.", "error");
  }
}

async function routeAuthenticatedUser(fbUser) {
  const userDoc = await fsGetDoc("users", fbUser.uid);
  if (!userDoc) {
    await authLogoutPrimary();
    hideLoading();
    return showToast("Profil pengguna tidak ditemukan di database.", "error");
  }
  if (String(userDoc.status || "").toUpperCase() === "TERKUNCI") {
    await authLogoutPrimary();
    hideLoading();
    return showToast("Akun Anda sedang dinonaktifkan oleh Admin Sekolah.", "error");
  }

  const schoolDoc = await fsGetDoc("schools", userDoc.school_id);
  if (!schoolDoc) {
    await authLogoutPrimary();
    hideLoading();
    return showToast("Data sekolah tidak ditemukan.", "error");
  }

  setCurrentSession(userDoc, schoolDoc);
  hideLoading();

  const role = String(userDoc.role || "SISWA").toUpperCase();
  if (role === "ADMIN") {
    await window.loadAdminDashboard();
  } else if (role === "GURU") {
    await window.loadGuruDashboard();
  } else {
    await window.loadSiswaDashboard();
  }
}

export async function logout() {
  if (window.stopCBTTimer) window.stopCBTTimer();
  await authLogoutPrimary();
  setCurrentSession(null, null);
  showView("viewAuth");
}

export function initAuthSession() {
  const banner = document.getElementById("firebaseConfigWarning");
  if (banner) banner.classList.toggle("hidden", isFirebaseConfigured());

  onAuthChanged(async fbUser => {
    if (isRegistering) return;
    if (!fbUser) {
      setCurrentSession(null, null);
      showView("viewAuth");
      return;
    }
    if (!currentUser) {
      showLoading("Memulihkan sesi...");
      try {
        await routeAuthenticatedUser(fbUser);
      } catch (e) {
        hideLoading();
        showView("viewAuth");
      }
    }
  });
}

Object.assign(window, {
  switchAuthTab,
  handleRegisterSchool,
  handleLoginGuru,
  handleLoginSiswa,
  logout
});
