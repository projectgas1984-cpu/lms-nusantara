import {
  fsQuery,
  fsSetDoc,
  fsUpdateDoc,
  fsDeleteDoc,
  fsBatchSet,
  createAccountWithoutLogout
} from "./firebase.js";
import { getCurrentUser, getCurrentSchool, setCurrentSession, makeStudentAuthEmail } from "./auth.js";
import { JENJANG_CONFIG, getTingkatList, getJenjangLabel } from "./presets.js";
import { showLoading, hideLoading, showToast, showView, escapeHtml, applyV20Header, setV20NavButtonState } from "./ui.js";

let adminUsers = [];
let adminMapel = [];
let adminChart = null;

export async function loadAdminDashboard() {
  const user = getCurrentUser();
  const school = getCurrentSchool();
  if (!user || !school) return;

  showView("viewAdmin");
  document.getElementById("adminSchoolName").innerText = school.nama;
  document.getElementById("adminSchoolCodeBadge").innerText = `Kode: ${school.school_id} • ${getJenjangLabel(school.jenjang)}`;
  document.getElementById("adminUserName").innerText = user.nama;
  applyV20Header("adm", user.nama);

  populateAdminTingkatSelects(school.jenjang);
  await refreshAdminData();
}

function populateAdminTingkatSelects(jenjang) {
  const tingkatList = getTingkatList(jenjang);
  const selSiswa = document.getElementById("admSiswaTingkat");
  if (selSiswa) {
    selSiswa.innerHTML = tingkatList.map(t => `<option value="${t}">Kelas ${t}</option>`).join("");
  }
  const selJenjang = document.getElementById("admSetJenjang");
  if (selJenjang) selJenjang.value = jenjang;
  const inpNama = document.getElementById("admSetNamaSekolah");
  if (inpNama) inpNama.value = getCurrentSchool().nama || "";
}

export async function refreshAdminData() {
  const school = getCurrentSchool();
  if (!school) return;

  showLoading("Memuat data sekolah...");
  try {
    const [users, mapel] = await Promise.all([
      fsQuery("users", [["school_id", "==", school.school_id]], 1000),
      fsQuery("master_mapel", [["school_id", "==", school.school_id]], 200)
    ]);

    adminUsers = users;
    adminMapel = mapel;

    const siswa = users.filter(u => u.role === "SISWA");
    const guru = users.filter(u => u.role === "GURU");

    document.getElementById("statAdmSiswa").innerText = siswa.length;
    document.getElementById("statAdmGuru").innerText = guru.length;
    document.getElementById("statAdmMapel").innerText = mapel.length;
    document.getElementById("statAdmRombel").innerText = (school.rombel || []).length;
    const bAkun = document.getElementById("admBadgeAkun");
    if (bAkun) bAkun.innerText = siswa.length + guru.length;
    const bMapel = document.getElementById("admBadgeMapel");
    if (bMapel) bMapel.innerText = mapel.length;
    const subEl = document.getElementById("admGreetingSub");
    if (subEl) subEl.innerText = `${siswa.length} siswa aktif • ${guru.length} guru • ${mapel.length} mata pelajaran`;

    renderAdminChart(school.jenjang, siswa);
    renderAdminRombel(school.rombel || []);
    renderAdminMapel(mapel);
    renderAdminGuru();
    renderAdminSiswa();
    hideLoading();
  } catch (err) {
    hideLoading();
    showToast("Gagal memuat data: " + err.message, "error");
  }
}

function renderAdminChart(jenjang, siswaList) {
  const canvas = document.getElementById("adminSiswaChart");
  if (!canvas || !window.Chart) return;

  const tingkatList = getTingkatList(jenjang);
  const counts = tingkatList.map(t => siswaList.filter(s => String(s.tingkat) === String(t)).length);

  if (adminChart) adminChart.destroy();
  adminChart = new window.Chart(canvas, {
    type: "bar",
    data: {
      labels: tingkatList.map(t => `Kelas ${t}`),
      datasets: [{
        label: "Jumlah Siswa",
        data: counts,
        backgroundColor: "rgba(37, 99, 235, 0.82)",
        borderRadius: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
    }
  });
}

export function switchAdminTab(tab) {
  const tabs = ["RINGKASAN", "AKUN", "MAPEL", "PENGATURAN"];
  tabs.forEach(t => {
    const panel = document.getElementById(`admTab${t}`);
    const btn = document.getElementById(`admBtn${t}`);
    const active = t === tab;
    if (panel) panel.classList.toggle("hidden", !active);
    setV20NavButtonState(btn, active);
  });
}

function renderAdminRombel(rombelList) {
  const box = document.getElementById("admRombelList");
  if (!box) return;
  if (rombelList.length === 0) {
    box.innerHTML = `<span class="text-xs text-slate-400">Belum ada rombel. Tambahkan misal: 7A, 10 IPA 1</span>`;
    return;
  }
  box.innerHTML = rombelList
    .map(
      r => `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold">
        ${escapeHtml(r)}
        <button onclick="removeAdminRombel('${escapeHtml(r)}')" class="text-blue-400 hover:text-rose-600 font-bold">&times;</button>
      </span>`
    )
    .join("");
}

export async function addAdminRombel() {
  const input = document.getElementById("admNewRombel");
  const val = input.value.trim().toUpperCase();
  if (!val) return;
  const school = getCurrentSchool();
  const rombel = Array.from(new Set([...(school.rombel || []), val]));
  showLoading("Menyimpan rombel...");
  try {
    await fsUpdateDoc("schools", school.school_id, { rombel });
    school.rombel = rombel;
    setCurrentSession(getCurrentUser(), school);
    input.value = "";
    renderAdminRombel(rombel);
    document.getElementById("statAdmRombel").innerText = rombel.length;
    hideLoading();
    showToast(`Rombel ${val} ditambahkan.`, "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan rombel: " + err.message, "error");
  }
}

export async function removeAdminRombel(val) {
  const school = getCurrentSchool();
  const rombel = (school.rombel || []).filter(r => r !== val);
  showLoading("Menghapus rombel...");
  try {
    await fsUpdateDoc("schools", school.school_id, { rombel });
    school.rombel = rombel;
    setCurrentSession(getCurrentUser(), school);
    renderAdminRombel(rombel);
    document.getElementById("statAdmRombel").innerText = rombel.length;
    hideLoading();
  } catch (err) {
    hideLoading();
    showToast("Gagal menghapus rombel: " + err.message, "error");
  }
}

function renderAdminMapel(list) {
  const tbody = document.getElementById("admMapelTable");
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" class="py-6 text-center text-slate-400 text-sm">Belum ada mata pelajaran. Klik "Muat Preset Mapel" untuk mengisi otomatis.</td></tr>`;
    return;
  }
  tbody.innerHTML = list
    .map(
      m => `<tr class="border-b border-slate-100 hover:bg-blue-50/40">
        <td class="py-2.5 px-3 font-mono text-xs font-bold text-blue-700">${escapeHtml(m.kode)}</td>
        <td class="py-2.5 px-3 text-sm font-medium text-slate-800">${escapeHtml(m.nama)}</td>
        <td class="py-2.5 px-3 text-right">
          <button onclick="deleteAdminMapel('${escapeHtml(m.id)}')" class="text-xs text-rose-600 hover:underline font-semibold">Hapus</button>
        </td>
      </tr>`
    )
    .join("");
}

export async function loadPresetMapel() {
  const school = getCurrentSchool();
  const preset = (JENJANG_CONFIG[school.jenjang] || JENJANG_CONFIG.SMP).mapel;
  showLoading(`Memuat preset mapel ${getJenjangLabel(school.jenjang)}...`);
  try {
    const items = preset.map(m => ({
      col: "master_mapel",
      id: `${school.school_id}_${m.kode}`,
      data: {
        school_id: school.school_id,
        kode: m.kode,
        nama: m.nama
      }
    }));
    await fsBatchSet(items);
    await refreshAdminData();
    showToast(`${items.length} mata pelajaran berhasil ditambahkan.`, "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal memuat preset: " + err.message, "error");
  }
}

export async function addAdminMapel(e) {
  e.preventDefault();
  const school = getCurrentSchool();
  const kode = document.getElementById("admMapelKode").value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const nama = document.getElementById("admMapelNama").value.trim();
  if (!kode || !nama) return showToast("Kode dan nama mapel wajib diisi.", "error");

  showLoading("Menyimpan mata pelajaran...");
  try {
    await fsSetDoc("master_mapel", `${school.school_id}_${kode}`, {
      school_id: school.school_id,
      kode,
      nama
    });
    document.getElementById("formAdmMapel").reset();
    await refreshAdminData();
    showToast("Mata pelajaran ditambahkan.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan mapel: " + err.message, "error");
  }
}

export async function deleteAdminMapel(docId) {
  if (!confirm("Hapus mata pelajaran ini?")) return;
  showLoading("Menghapus...");
  try {
    await fsDeleteDoc("master_mapel", docId);
    await refreshAdminData();
    showToast("Mata pelajaran dihapus.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menghapus: " + err.message, "error");
  }
}

export function renderAdminGuru() {
  const tbody = document.getElementById("admGuruTable");
  if (!tbody) return;
  const q = (document.getElementById("admSearchGuru")?.value || "").trim().toLowerCase();
  const list = adminUsers
    .filter(u => u.role === "GURU")
    .filter(g => !q || `${g.nama} ${g.email} ${g.mapel_ampu}`.toLowerCase().includes(q));

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="py-5 text-center text-slate-400 text-sm">Tidak ada data guru.</td></tr>`;
    return;
  }
  tbody.innerHTML = list
    .map(g => {
      const locked = g.status === "TERKUNCI";
      return `<tr class="border-b border-slate-100">
        <td class="py-2.5 px-3 text-sm font-semibold text-slate-800">${escapeHtml(g.nama)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-600">${escapeHtml(g.email)}</td>
        <td class="py-2.5 px-3 text-xs text-blue-700 font-medium">${escapeHtml(g.mapel_ampu || "Umum")}</td>
        <td class="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
          <button onclick="toggleUserStatus('${escapeHtml(g.uid)}', '${locked ? "AKTIF" : "TERKUNCI"}')" class="text-xs font-semibold px-2.5 py-1 rounded-lg ${locked ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}">
            ${locked ? "Aktifkan" : "Kunci"}
          </button>
          <button onclick="deleteAdminUser('${escapeHtml(g.uid)}', '${escapeHtml(g.nama)}')" class="text-xs font-semibold px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600">Hapus</button>
        </td>
      </tr>`;
    })
    .join("");
}

export function renderAdminSiswa() {
  const tbody = document.getElementById("admSiswaTable");
  if (!tbody) return;
  const q = (document.getElementById("admSearchSiswa")?.value || "").trim().toLowerCase();
  const list = adminUsers
    .filter(u => u.role === "SISWA")
    .filter(s => !q || `${s.nisn} ${s.nama} ${s.tingkat} ${s.rombel}`.toLowerCase().includes(q));

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-5 text-center text-slate-400 text-sm">Tidak ada data siswa.</td></tr>`;
    return;
  }
  tbody.innerHTML = list
    .map(s => {
      const locked = s.status === "TERKUNCI";
      return `<tr class="border-b border-slate-100">
        <td class="py-2.5 px-3 font-mono text-xs font-bold text-slate-700">${escapeHtml(s.nisn)}</td>
        <td class="py-2.5 px-3 text-sm font-semibold text-slate-800">${escapeHtml(s.nama)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-600">Kelas ${escapeHtml(s.tingkat)} ${escapeHtml(s.rombel || "")}</td>
        <td class="py-2.5 px-3 text-xs font-semibold ${locked ? "text-rose-600" : "text-emerald-600"}">${escapeHtml(s.status || "AKTIF")}</td>
        <td class="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
          <button onclick="toggleUserStatus('${escapeHtml(s.uid)}', '${locked ? "AKTIF" : "TERKUNCI"}')" class="text-xs font-semibold px-2.5 py-1 rounded-lg ${locked ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}">
            ${locked ? "Aktifkan" : "Kunci"}
          </button>
          <button onclick="deleteAdminUser('${escapeHtml(s.uid)}', '${escapeHtml(s.nama)}')" class="text-xs font-semibold px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600">Hapus</button>
        </td>
      </tr>`;
    })
    .join("");
}

export async function deleteAdminUser(uid, nama) {
  if (!confirm(`Hapus akses akun "${nama}" dari sekolah ini?`)) return;
  showLoading("Menghapus akun...");
  try {
    await fsDeleteDoc("users", uid);
    await refreshAdminData();
    showToast(`Akun ${nama} dihapus.`, "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menghapus akun: " + err.message, "error");
  }
}

export async function addAdminGuru(e) {
  e.preventDefault();
  const school = getCurrentSchool();
  const nama = document.getElementById("admGuruNama").value.trim();
  const email = document.getElementById("admGuruEmail").value.trim();
  const mapel = document.getElementById("admGuruMapel").value.trim() || "Umum";
  const pass = document.getElementById("admGuruPass").value.trim();

  if (!nama || !email || pass.length < 6) {
    return showToast("Nama, Email, dan Password (min. 6 karakter) wajib diisi.", "error");
  }

  showLoading("Membuat akun guru...");
  try {
    const uid = await createAccountWithoutLogout(email, pass);
    await fsSetDoc("users", uid, {
      uid,
      school_id: school.school_id,
      role: "GURU",
      nama,
      email,
      mapel_ampu: mapel,
      status: "AKTIF",
      created_at: new Date().toISOString()
    });
    document.getElementById("formAdmGuru").reset();
    await refreshAdminData();
    showToast(`Akun guru ${nama} berhasil dibuat.`, "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal membuat akun guru: " + err.message, "error");
  }
}

export async function addAdminSiswa(e) {
  e.preventDefault();
  const school = getCurrentSchool();
  const nisn = document.getElementById("admSiswaNisn").value.trim();
  const nama = document.getElementById("admSiswaNama").value.trim();
  const tingkat = document.getElementById("admSiswaTingkat").value;
  const rombel = document.getElementById("admSiswaRombel").value.trim().toUpperCase();
  const pin = document.getElementById("admSiswaPin").value.trim();

  if (!nisn || !nama || pin.length < 6) {
    return showToast("NISN, Nama, dan PIN (min. 6 karakter) wajib diisi.", "error");
  }

  showLoading("Membuat akun siswa...");
  try {
    const syntheticEmail = makeStudentAuthEmail(school.school_id, nisn);
    const uid = await createAccountWithoutLogout(syntheticEmail, pin);
    await fsSetDoc("users", uid, {
      uid,
      school_id: school.school_id,
      role: "SISWA",
      nisn,
      nama,
      tingkat: String(tingkat),
      rombel,
      total_bintang: 0,
      status: "AKTIF",
      created_at: new Date().toISOString()
    });
    document.getElementById("formAdmSiswa").reset();
    await refreshAdminData();
    showToast(`Akun siswa ${nama} berhasil dibuat.`, "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal membuat akun siswa: " + err.message, "error");
  }
}

export async function bulkImportSiswa() {
  const raw = document.getElementById("admBulkSiswaText").value.trim();
  if (!raw) return showToast("Tempel data siswa terlebih dahulu.", "warn");
  const school = getCurrentSchool();
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  showLoading(`Mengimpor ${lines.length} siswa...`);
  let success = 0;
  let failed = 0;

  for (const line of lines) {
    const parts = line.split(/[,\t;]+/).map(p => p.trim());
    if (parts.length < 3) {
      failed++;
      continue;
    }
    const [nisn, nama, tingkat, rombel = "", pin = "123456"] = parts;
    const safePin = pin.length >= 6 ? pin : pin.padEnd(6, "0");
    try {
      const email = makeStudentAuthEmail(school.school_id, nisn);
      const uid = await createAccountWithoutLogout(email, safePin);
      await fsSetDoc("users", uid, {
        uid,
        school_id: school.school_id,
        role: "SISWA",
        nisn,
        nama,
        tingkat: String(tingkat),
        rombel: rombel.toUpperCase(),
        total_bintang: 0,
        status: "AKTIF",
        created_at: new Date().toISOString()
      });
      success++;
    } catch (e) {
      failed++;
    }
  }

  document.getElementById("admBulkSiswaText").value = "";
  await refreshAdminData();
  showToast(`Import selesai: ${success} berhasil, ${failed} gagal.`, success > 0 ? "success" : "warn");
}

export async function toggleUserStatus(uid, newStatus) {
  showLoading("Memperbarui status...");
  try {
    await fsUpdateDoc("users", uid, { status: newStatus });
    await refreshAdminData();
    showToast("Status akun diperbarui.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal memperbarui status: " + err.message, "error");
  }
}

export async function saveSchoolSettings(e) {
  e.preventDefault();
  const school = getCurrentSchool();
  const nama = document.getElementById("admSetNamaSekolah").value.trim();
  const jenjang = document.getElementById("admSetJenjang").value;
  if (!nama) return showToast("Nama sekolah wajib diisi.", "error");

  showLoading("Menyimpan pengaturan sekolah...");
  try {
    await fsUpdateDoc("schools", school.school_id, { nama, jenjang });
    school.nama = nama;
    school.jenjang = jenjang;
    setCurrentSession(getCurrentUser(), school);
    await loadAdminDashboard();
    showToast("Pengaturan sekolah disimpan.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan: " + err.message, "error");
  }
}

Object.assign(window, {
  loadAdminDashboard,
  refreshAdminData,
  switchAdminTab,
  addAdminRombel,
  removeAdminRombel,
  loadPresetMapel,
  addAdminMapel,
  deleteAdminMapel,
  renderAdminGuru,
  renderAdminSiswa,
  deleteAdminUser,
  addAdminGuru,
  addAdminSiswa,
  bulkImportSiswa,
  toggleUserStatus,
  saveSchoolSettings
});
