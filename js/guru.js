import {
  fsQuery,
  fsSetDoc,
  fsUpdateDoc,
  fsDeleteDoc
} from "./firebase.js";
import { getCurrentUser, getCurrentSchool } from "./auth.js";
import { getTingkatList, getJenjangLabel } from "./presets.js";
import { showLoading, hideLoading, showToast, showView, escapeHtml, renderMathInElementSafe, openModal, closeModal, applyV20Header, setV20NavButtonState } from "./ui.js";

let guruMapel = [];
let guruMateri = [];
let guruUjian = [];
let guruNilai = [];
let guruTugas = [];
let guruTugasSubs = [];
let editingUjianSoal = [];
let editingMateriId = null;
let editingSoalIdx = null;

export async function loadGuruDashboard() {
  const user = getCurrentUser();
  const school = getCurrentSchool();
  if (!user || !school) return;

  showView("viewGuru");
  document.getElementById("guruSchoolName").innerText = `${school.nama} (${getJenjangLabel(school.jenjang)})`;
  document.getElementById("guruUserName").innerText = user.nama;
  applyV20Header("guru", user.nama);

  populateGuruTingkatSelects(school.jenjang);
  populateGuruRombelSelects(school.rombel || []);
  await refreshGuruData();
}

function populateGuruTingkatSelects(jenjang) {
  const tingkatList = getTingkatList(jenjang);
  const options = tingkatList.map(t => `<option value="${t}">Kelas ${t}</option>`).join("");
  ["guruMatTingkat", "guruUjTingkat", "guruTgsTingkat"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = options;
  });
}

function populateGuruRombelSelects(rombelList) {
  const opts = `<option value="">Semua Rombel</option>` +
    (rombelList || []).map(r => `<option value="${escapeHtml(r)}">Rombel ${escapeHtml(r)}</option>`).join("");
  ["guruMatRombel", "guruUjRombel", "guruTgsRombel"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
}

export async function refreshGuruData() {
  const school = getCurrentSchool();
  if (!school) return;

  showLoading("Memuat data pengajaran...");
  try {
    const [mapel, materi, tugas, tugasSubs, ujian, nilai] = await Promise.all([
      fsQuery("master_mapel", [["school_id", "==", school.school_id]], 200),
      fsQuery("materi", [["school_id", "==", school.school_id]], 300),
      fsQuery("tugas", [["school_id", "==", school.school_id]], 200),
      fsQuery("pengumpulan_tugas", [["school_id", "==", school.school_id]], 500),
      fsQuery("ujian", [["school_id", "==", school.school_id]], 200),
      fsQuery("nilai_ujian", [["school_id", "==", school.school_id]], 500)
    ]);

    guruMapel = mapel;
    guruMateri = materi;
    guruTugas = tugas;
    guruTugasSubs = tugasSubs;
    guruUjian = ujian;
    guruNilai = nilai;

    const bMat = document.getElementById("guruBadgeMateri");
    if (bMat) bMat.innerText = materi.length;
    const bTgs = document.getElementById("guruBadgeTugas");
    if (bTgs) bTgs.innerText = tugas.length;
    const bUj = document.getElementById("guruBadgeUjian");
    if (bUj) bUj.innerText = ujian.filter(u => u.aktif).length;
    const subEl = document.getElementById("guruGreetingSub");
    if (subEl) subEl.innerText = `${materi.length} materi • ${tugasSubs.length} kiriman tugas • ${ujian.filter(u => u.aktif).length} ujian aktif`;
    populateGuruMapelSelects(mapel);
    renderGuruMateri(materi);
    renderGuruTugas(tugas, tugasSubs);
    renderGuruUjian(ujian);
    renderGuruNilai(nilai);
    hideLoading();
  } catch (err) {
    hideLoading();
    showToast("Gagal memuat data guru: " + err.message, "error");
  }
}

function populateGuruMapelSelects(mapelList) {
  const opts = mapelList.length
    ? mapelList.map(m => `<option value="${escapeHtml(m.nama)}">${escapeHtml(m.nama)}</option>`).join("")
    : `<option value="Umum">Umum</option>`;
  ["guruMatMapel", "guruUjMapel", "guruTgsMapel"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });

  const filterEl = document.getElementById("guruFilterUjianNilai");
  if (filterEl) {
    filterEl.innerHTML = `<option value="">Semua Ujian</option>` +
      guruUjian.map(u => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.judul)}</option>`).join("");
  }
}

export function switchGuruTab(tab) {
  const tabs = ["MATERI", "TUGAS", "UJIAN", "NILAI"];
  tabs.forEach(t => {
    const panel = document.getElementById(`guruTab${t}`);
    const btn = document.getElementById(`guruBtn${t}`);
    const active = t === tab;
    if (panel) panel.classList.toggle("hidden", !active);
    setV20NavButtonState(btn, active);
  });
}

// ================= MATERI =================
function renderGuruMateri(list) {
  const box = document.getElementById("guruMateriList");
  if (!box) return;
  if (list.length === 0) {
    box.innerHTML = `<div class="col-span-full py-8 text-center text-slate-400 text-sm">Belum ada materi pembelajaran.</div>`;
    return;
  }
  box.innerHTML = list
    .map(
      m => `<div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3">
        <div>
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">Kelas ${escapeHtml(m.tingkat)}${m.rombel ? ` (${escapeHtml(m.rombel)})` : ""} • ${escapeHtml(m.mapel)}</span>
            <div class="flex items-center gap-2">
              <button onclick="editGuruMateri('${escapeHtml(m.id)}')" class="text-xs text-blue-600 hover:underline font-semibold">Edit</button>
              <button onclick="deleteGuruMateri('${escapeHtml(m.id)}')" class="text-xs text-rose-600 hover:underline font-semibold">Hapus</button>
            </div>
          </div>
          <p class="text-[11px] font-bold text-blue-600">${escapeHtml(m.bab || "Materi")}</p>
          <h4 class="font-bold text-slate-900 text-sm">${escapeHtml(m.judul)}</h4>
          <p class="text-xs text-slate-600 mt-1 line-clamp-3">${escapeHtml(m.ringkasan || "")}</p>
        </div>
        <div class="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-xs">
          ${m.video_url ? `<a href="${escapeHtml(m.video_url)}" target="_blank" class="text-blue-600 font-semibold hover:underline">Video Materi</a>` : ""}
          ${m.file_url ? `<a href="${escapeHtml(m.file_url)}" target="_blank" class="text-sky-600 font-semibold hover:underline">Dokumen/PDF</a>` : ""}
        </div>
      </div>`
    )
    .join("");
}

export function editGuruMateri(id) {
  const m = guruMateri.find(x => x.id === id);
  if (!m) return;
  editingMateriId = id;
  document.getElementById("guruMatBab").value = m.bab || "";
  document.getElementById("guruMatJudul").value = m.judul || "";
  document.getElementById("guruMatMapel").value = m.mapel || "";
  document.getElementById("guruMatTingkat").value = String(m.tingkat || "");
  const rombelEl = document.getElementById("guruMatRombel");
  if (rombelEl) rombelEl.value = m.rombel || "";
  document.getElementById("guruMatRingkasan").value = m.ringkasan || "";
  document.getElementById("guruMatVideo").value = m.video_url || "";
  document.getElementById("guruMatFile").value = m.file_url || "";

  const btnSave = document.getElementById("guruBtnSaveMateri");
  if (btnSave) btnSave.innerText = "Simpan Perubahan Materi";
  const btnCancel = document.getElementById("guruBtnCancelEditMat");
  if (btnCancel) btnCancel.classList.remove("hidden");

  document.getElementById("formGuruMateri")?.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function cancelEditMateri() {
  editingMateriId = null;
  document.getElementById("formGuruMateri")?.reset();
  const btnSave = document.getElementById("guruBtnSaveMateri");
  if (btnSave) btnSave.innerText = "Terbitkan Materi";
  const btnCancel = document.getElementById("guruBtnCancelEditMat");
  if (btnCancel) btnCancel.classList.add("hidden");
}

export async function saveGuruMateri(e) {
  e.preventDefault();
  const user = getCurrentUser();
  const school = getCurrentSchool();

  const judul = document.getElementById("guruMatJudul").value.trim();
  const bab = document.getElementById("guruMatBab")?.value.trim() || "Bab 1";
  const mapel = document.getElementById("guruMatMapel").value;
  const tingkat = document.getElementById("guruMatTingkat").value;
  const rombel = document.getElementById("guruMatRombel")?.value || "";
  const ringkasan = document.getElementById("guruMatRingkasan").value.trim();
  const video_url = document.getElementById("guruMatVideo").value.trim();
  const file_url = document.getElementById("guruMatFile").value.trim();

  if (!judul) return showToast("Judul materi wajib diisi.", "error");

  showLoading("Menyimpan materi...");
  try {
    if (editingMateriId) {
      await fsUpdateDoc("materi", editingMateriId, {
        judul,
        bab,
        mapel,
        tingkat: String(tingkat),
        rombel,
        ringkasan,
        video_url,
        file_url,
        updated_at: new Date().toISOString()
      });
      cancelEditMateri();
      await refreshGuruData();
      showToast("Materi berhasil diperbarui.", "success");
    } else {
      const id = `${school.school_id}_MAT_${Date.now()}`;
      await fsSetDoc("materi", id, {
        id,
        school_id: school.school_id,
        judul,
        bab,
        mapel,
        tingkat: String(tingkat),
        rombel,
        ringkasan,
        video_url,
        file_url,
        guru_uid: user.uid,
        guru_nama: user.nama,
        created_at: new Date().toISOString()
      });
      document.getElementById("formGuruMateri").reset();
      await refreshGuruData();
      showToast("Materi berhasil diterbitkan.", "success");
    }
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan materi: " + err.message, "error");
  }
}

export async function deleteGuruMateri(id) {
  if (!confirm("Hapus materi ini?")) return;
  showLoading("Menghapus...");
  try {
    await fsDeleteDoc("materi", id);
    if (editingMateriId === id) cancelEditMateri();
    await refreshGuruData();
    showToast("Materi dihapus.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menghapus: " + err.message, "error");
  }
}

// ================= UJIAN & BANK SOAL =================
function renderGuruUjian(list) {
  const box = document.getElementById("guruUjianList");
  if (!box) return;
  if (list.length === 0) {
    box.innerHTML = `<div class="col-span-full py-8 text-center text-slate-400 text-sm">Belum ada paket ujian CBT.</div>`;
    return;
  }
  box.innerHTML = list
    .map(u => {
      const soalCount = (u.soal || []).length;
      return `<div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3">
        <div>
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">Kelas ${escapeHtml(u.tingkat)}${u.rombel ? ` (${escapeHtml(u.rombel)})` : ""} • ${escapeHtml(u.mapel)}</span>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${u.aktif ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}">
              ${u.aktif ? "AKTIF" : "DRAFT"}
            </span>
          </div>
          <h4 class="font-bold text-slate-900 text-sm">${escapeHtml(u.judul)}</h4>
          <p class="text-xs text-slate-500 mt-1">${soalCount} soal • ${u.durasi_menit || 60} menit ${u.token ? `• Token: <b class="text-blue-700">${escapeHtml(u.token)}</b>` : ""}</p>
        </div>
        <div class="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          <button onclick="openSoalBuilder('${escapeHtml(u.id)}')" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700">Kelola Soal (${soalCount})</button>
          <button onclick="toggleUjianAktif('${escapeHtml(u.id)}', ${!u.aktif})" class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200">
            ${u.aktif ? "Tutup" : "Aktifkan"}
          </button>
          <button onclick="deleteGuruUjian('${escapeHtml(u.id)}')" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold hover:bg-rose-100">Hapus</button>
        </div>
      </div>`;
    })
    .join("");
}

export async function saveGuruUjian(e) {
  e.preventDefault();
  const user = getCurrentUser();
  const school = getCurrentSchool();

  const judul = document.getElementById("guruUjJudul").value.trim();
  const mapel = document.getElementById("guruUjMapel").value;
  const tingkat = document.getElementById("guruUjTingkat").value;
  const rombel = document.getElementById("guruUjRombel")?.value || "";
  const durasi = Number(document.getElementById("guruUjDurasi").value || 60);
  const token = document.getElementById("guruUjToken").value.trim().toUpperCase();
  const acak = document.getElementById("guruUjAcak").checked;

  if (!judul) return showToast("Judul ujian wajib diisi.", "error");

  const id = `${school.school_id}_UJ_${Date.now()}`;
  showLoading("Membuat paket ujian...");
  try {
    await fsSetDoc("ujian", id, {
      id,
      school_id: school.school_id,
      judul,
      mapel,
      tingkat: String(tingkat),
      rombel,
      durasi_menit: durasi,
      token,
      acak_soal: acak,
      aktif: false,
      soal: [],
      guru_uid: user.uid,
      guru_nama: user.nama,
      created_at: new Date().toISOString()
    });
    document.getElementById("formGuruUjian").reset();
    await refreshGuruData();
    showToast("Paket ujian dibuat. Silakan klik 'Kelola Soal'.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal membuat ujian: " + err.message, "error");
  }
}

export async function toggleUjianAktif(ujianId, aktif) {
  showLoading("Memperbarui status ujian...");
  try {
    await fsUpdateDoc("ujian", ujianId, { aktif });
    await refreshGuruData();
    showToast(aktif ? "Ujian diaktifkan untuk siswa." : "Ujian ditutup.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal memperbarui: " + err.message, "error");
  }
}

export async function deleteGuruUjian(ujianId) {
  if (!confirm("Hapus paket ujian beserta seluruh soalnya?")) return;
  showLoading("Menghapus ujian...");
  try {
    await fsDeleteDoc("ujian", ujianId);
    await refreshGuruData();
    showToast("Paket ujian dihapus.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menghapus: " + err.message, "error");
  }
}

// ================= SOAL BUILDER, SCAN GAMBAR/PDF & AIKEN =================
export function openSoalBuilder(ujianId) {
  const ujian = guruUjian.find(u => u.id === ujianId);
  if (!ujian) return;
  document.getElementById("builderUjianId").value = ujianId;
  document.getElementById("builderUjianTitle").innerText = `${ujian.judul} (Kelas ${ujian.tingkat} • ${ujian.mapel})`;

  const savedKey = localStorage.getItem("lms_gemini_api_key") || "";
  const keyInput = document.getElementById("scanGeminiApiKey");
  if (keyInput && savedKey) keyInput.value = savedKey;
  const statusEl = document.getElementById("scanSoalStatus");
  if (statusEl) statusEl.innerText = "";

  cancelEditBuilderSoal();
  editingUjianSoal = JSON.parse(JSON.stringify(ujian.soal || []));
  renderBuilderSoalList();
  openModal("modalSoalBuilder");
}

function renderBuilderSoalList() {
  const box = document.getElementById("builderSoalList");
  if (!box) return;
  if (editingUjianSoal.length === 0) {
    box.innerHTML = `<p class="text-sm text-slate-400 text-center py-6">Belum ada soal. Scan gambar/PDF, tambahkan manual, atau gunakan Import Format Teks (Aiken).</p>`;
    return;
  }
  box.innerHTML = editingUjianSoal
    .map((s, idx) => {
      let extraHtml = "";
      if (s.opsi && s.opsi.length) {
        extraHtml += `<ul class="mt-1.5 text-xs text-slate-600 space-y-0.5">${s.opsi
          .map((o, i) => `<li><b>${String.fromCharCode(65 + i)}.</b> ${escapeHtml(o)}</li>`)
          .join("")}</ul>`;
      }
      if (s.pasangan && s.pasangan.length) {
        extraHtml += `<div class="mt-1.5 text-xs text-slate-600 space-y-0.5">${s.pasangan
          .map(p => `<div>• ${escapeHtml(p.kiri)} &rarr; <b>${escapeHtml(p.kanan)}</b></div>`)
          .join("")}</div>`;
      }
      if (s.urutan && s.urutan.length) {
        extraHtml += `<ol class="mt-1.5 text-xs text-slate-600 list-decimal list-inside space-y-0.5">${s.urutan
          .map(u => `<li>${escapeHtml(u)}</li>`)
          .join("")}</ol>`;
      }
      const hideKunci = s.tipe === "MENJODOHKAN" || s.tipe === "MENGURUTKAN";
      return `<div class="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
        <div class="flex items-center justify-between mb-1">
          <span class="text-xs font-bold text-blue-700">#${idx + 1} • ${escapeHtml(s.tipe || "PG")}</span>
          <div class="flex items-center gap-2">
            <button onclick="editBuilderSoal(${idx})" class="text-xs text-blue-600 hover:underline font-semibold">Edit</button>
            <button onclick="removeBuilderSoal(${idx})" class="text-xs text-rose-600 hover:underline font-semibold">Hapus</button>
          </div>
        </div>
        <div class="text-sm text-slate-800 math-target">${escapeHtml(s.pertanyaan)}</div>
        ${extraHtml}
        ${
          !hideKunci
            ? `<div class="mt-1.5 text-xs font-semibold text-emerald-700">Kunci: ${escapeHtml(Array.isArray(s.kunci) ? s.kunci.join(", ") : s.kunci || "-")}</div>`
            : ""
        }
      </div>`;
    })
    .join("");
  renderMathInElementSafe(box);
}

export function editBuilderSoal(idx) {
  const s = editingUjianSoal[idx];
  if (!s) return;
  editingSoalIdx = idx;
  document.getElementById("soalTipe").value = normalizeTipe(s.tipe);
  document.getElementById("soalTanya").value = s.pertanyaan || "";

  let opsiText = "";
  if (s.tipe === "MENJODOHKAN" && Array.isArray(s.pasangan)) {
    opsiText = s.pasangan.map(p => `${p.kiri} = ${p.kanan}`).join("\n");
  } else if (s.tipe === "MENGURUTKAN" && Array.isArray(s.urutan)) {
    opsiText = s.urutan.join("\n");
  } else if (Array.isArray(s.opsi)) {
    opsiText = s.opsi.join("\n");
  }
  document.getElementById("soalOpsi").value = opsiText;
  document.getElementById("soalKunci").value = Array.isArray(s.kunci) ? s.kunci.join(",") : (s.kunci || "");

  const btnAdd = document.getElementById("btnAddManualSoal");
  if (btnAdd) btnAdd.innerText = "Simpan Perubahan Soal";
  const btnCancel = document.getElementById("btnCancelEditSoal");
  if (btnCancel) btnCancel.classList.remove("hidden");
}

export function cancelEditBuilderSoal() {
  editingSoalIdx = null;
  const tanyaEl = document.getElementById("soalTanya");
  const opsiEl = document.getElementById("soalOpsi");
  const kunciEl = document.getElementById("soalKunci");
  if (tanyaEl) tanyaEl.value = "";
  if (opsiEl) opsiEl.value = "";
  if (kunciEl) kunciEl.value = "";

  const btnAdd = document.getElementById("btnAddManualSoal");
  if (btnAdd) btnAdd.innerText = "+ Tambah ke Daftar";
  const btnCancel = document.getElementById("btnCancelEditSoal");
  if (btnCancel) btnCancel.classList.add("hidden");
}

export function addManualSoal() {
  const tipe = document.getElementById("soalTipe").value;
  const pertanyaan = document.getElementById("soalTanya").value.trim();
  const opsiRaw = document.getElementById("soalOpsi").value.trim();
  const kunciRaw = document.getElementById("soalKunci").value.trim();

  if (!pertanyaan) return showToast("Teks pertanyaan wajib diisi.", "error");

  const lines = opsiRaw ? opsiRaw.split(/\r?\n/).map(o => o.trim()).filter(Boolean) : [];
  let opsi = [];
  let pasangan = [];
  let urutan = [];
  let kunci = kunciRaw.toUpperCase();

  if (tipe === "PG" || tipe === "PGK") {
    opsi = lines;
    if (opsi.length < 2) return showToast("Soal pilihan ganda minimal 2 opsi (1 baris per opsi).", "error");
    if (tipe === "PGK") kunci = kunciRaw.toUpperCase().split(/[,\s]+/).filter(Boolean);
  } else if (tipe === "BENAR_SALAH") {
    opsi = lines.length >= 2 ? lines : ["Benar", "Salah"];
  } else if (tipe === "MENJODOHKAN") {
    pasangan = lines
      .map(l => {
        const eq = l.lastIndexOf("=");
        return eq > 0 ? { kiri: l.slice(0, eq).trim(), kanan: l.slice(eq + 1).trim() } : null;
      })
      .filter(Boolean);
    if (pasangan.length < 2) return showToast("Isi minimal 2 pasangan dengan format: kiri = kanan (1 baris per pasangan).", "error");
  } else if (tipe === "MENGURUTKAN") {
    urutan = lines;
    if (urutan.length < 2) return showToast("Isi minimal 2 item urutan yang benar (1 baris per item).", "error");
  }

  if (editingSoalIdx !== null && editingUjianSoal[editingSoalIdx]) {
    const existing = editingUjianSoal[editingSoalIdx];
    editingUjianSoal[editingSoalIdx] = {
      ...existing,
      tipe,
      pertanyaan,
      opsi,
      pasangan,
      urutan,
      kunci
    };
    cancelEditBuilderSoal();
    renderBuilderSoalList();
    showToast("Soal diperbarui di daftar (klik 'Simpan Paket Soal' untuk menyimpan permanen).", "info");
  } else {
    editingUjianSoal.push({
      id: `S_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tipe,
      pertanyaan,
      opsi,
      pasangan,
      urutan,
      kunci
    });
    cancelEditBuilderSoal();
    renderBuilderSoalList();
    showToast("Soal ditambahkan ke daftar (jangan lupa klik Simpan Paket Soal).", "info");
  }
}

function toSuperscript(str) {
  const map = {
    "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
    "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
    "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", "n": "ⁿ", "m": "ᵐ"
  };
  return String(str).split("").map(c => map[c] || c).join("");
}

function normalizeTipe(rawTipe) {
  const t = String(rawTipe || "PG").trim().toUpperCase();
  if (t === "PGK_MCMA" || t === "PGK") return "PGK";
  if (t === "BS" || t === "BENAR_SALAH" || t === "BENAR/SALAH") return "BENAR_SALAH";
  if (t === "URAIAN" || t === "ESSAY") return "ESSAY";
  if (t === "MENJODOHKAN" || t === "MENGURUTKAN" || t === "ISIAN" || t === "PG") return t;
  return "PG";
}

function parseSmartSoalLines(rawText) {
  const rawLines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const cleanLines = rawLines.filter(
    l => !/^Page\s+\d+\s+of\s+\d+$/i.test(l) && !/•\s*Page\s+\d+\s+of\s+\d+$/i.test(l)
  );

  const hasNumbered = cleanLines.some(l => /^\d+\.\s+/.test(l));
  const chunks = [];

  if (hasNumbered) {
    let current = [];
    let started = false;
    cleanLines.forEach(line => {
      if (/^\d+\.\s+/.test(line)) {
        if (current.length > 0) chunks.push(current);
        current = [line.replace(/^\d+\.\s+/, "").trim()];
        started = true;
      } else if (started) {
        current.push(line);
      }
    });
    if (current.length > 0) chunks.push(current);
  } else {
    rawText.split(/\n\s*\n/).forEach(b => {
      const ls = b.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (ls.length > 0) chunks.push(ls);
    });
  }

  const parsed = [];
  chunks.forEach((lines, bIdx) => {
    let tipe = "PG";
    let kunci = "";
    let pembahasan = "";
    const pasangan = [];
    const urutan = [];
    const opsi = [];
    const tanyaLines = [];
    let mode = "TANYA";

    lines.forEach(line => {
      if (/^TIPE\s*:/i.test(line)) {
        tipe = normalizeTipe(line.split(":")[1]);
        mode = "META";
      } else if (/^(ANSWER|KUNCI)\s*:/i.test(line)) {
        kunci = line.split(":")[1].trim().toUpperCase();
        mode = "META";
      } else if (/^PASANGAN\s*:/i.test(line)) {
        const rawPairs = line.replace(/^PASANGAN\s*:/i, "").trim();
        rawPairs.split("|").forEach(pair => {
          const eqIdx = pair.lastIndexOf("=");
          if (eqIdx > 0) {
            pasangan.push({
              kiri: pair.slice(0, eqIdx).trim(),
              kanan: pair.slice(eqIdx + 1).trim()
            });
          }
        });
        mode = "META";
      } else if (/^URUTAN\s*:/i.test(line)) {
        const rawOrder = line.replace(/^URUTAN\s*:/i, "").trim();
        rawOrder.split(/\s*(?:\||->)\s*/).forEach(item => {
          if (item.trim()) urutan.push(item.trim());
        });
        mode = "META";
      } else if (/^PEMBAHASAN\s*:/i.test(line)) {
        pembahasan = line.replace(/^PEMBAHASAN\s*:/i, "").trim();
        mode = "PEMBAHASAN";
      } else if (/^[A-E][\.\)]\s+/.test(line)) {
        opsi.push(line.replace(/^[A-E][\.\)]\s+/, "").trim());
        mode = "OPSI";
      } else {
        if (mode === "PEMBAHASAN") {
          pembahasan += " " + line;
        } else if (mode === "OPSI" && opsi.length > 0) {
          opsi[opsi.length - 1] += " " + line;
        } else {
          tanyaLines.push(line);
        }
      }
    });

    const isValid =
      tanyaLines.length > 0 &&
      (opsi.length >= 2 ||
        (tipe === "MENJODOHKAN" && pasangan.length > 0) ||
        (tipe === "MENGURUTKAN" && urutan.length > 0) ||
        tipe === "BENAR_SALAH" ||
        tipe === "ISIAN" ||
        tipe === "ESSAY");

    if (isValid) {
      if (tipe === "BENAR_SALAH" && opsi.length === 0) {
        opsi.push("Benar", "Salah");
      }
      parsed.push({
        id: `S_${Date.now()}_${bIdx}_${Math.random().toString(36).slice(2, 5)}`,
        tipe,
        pertanyaan: tanyaLines.join("\n"),
        opsi,
        pasangan,
        urutan,
        pembahasan: pembahasan.trim(),
        kunci: tipe === "PGK" ? kunci.split(/[,\s]+/).filter(Boolean) : kunci
      });
    }
  });

  return parsed;
}

export function importAikenUniversal() {
  const raw = document.getElementById("soalImportAiken").value.trim();
  if (!raw) return showToast("Tempel teks soal format Aiken terlebih dahulu.", "warn");

  const parsed = parseSmartSoalLines(raw);
  if (parsed.length === 0) {
    return showToast("Format tidak dikenali. Gunakan format Aiken standar.", "error");
  }

  editingUjianSoal.push(...parsed);
  document.getElementById("soalImportAiken").value = "";
  renderBuilderSoalList();
  showToast(`${parsed.length} soal berhasil diimpor. Klik 'Simpan Paket Soal' untuk menyimpan.`, "success");
}

// ================= SCAN GAMBAR & PDF LANGSUNG DI BROWSER =================
function compressImageToBase64(fileOrCanvas, maxWidth = 1500) {
  return new Promise((resolve, reject) => {
    if (fileOrCanvas instanceof HTMLCanvasElement) {
      const dataUrl = fileOrCanvas.toDataURL("image/jpeg", 0.85);
      return resolve(dataUrl.split(",")[1]);
    }
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85).split(",")[1]);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(fileOrCanvas);
  });
}

async function callGeminiVisionForSoal(base64Jpeg, apiKey) {
  const prompt = `Ekstrak seluruh soal ujian dari gambar ini ke dalam JSON array murni (tanpa markdown \`\`\`json).
Setiap elemen JSON harus memiliki struktur:
{
  "tipe": "PG" | "PGK" | "BENAR_SALAH" | "MENJODOHKAN" | "MENGURUTKAN" | "ISIAN" | "ESSAY",
  "pertanyaan": "teks soal (jika ada rumus matematika/kimia tulis dalam LaTeX $...$)",
  "opsi": ["teks opsi A tanpa huruf A.", "teks opsi B", ...] (untuk PG/PGK/BENAR_SALAH),
  "pasangan": [{"kiri": "...", "kanan": "..."}] (khusus MENJODOHKAN),
  "urutan": ["item 1", "item 2", ...] (urutan benar khusus MENGURUTKAN),
  "kunci": "A" (atau array ["A","C"] untuk PGK, atau "" jika kunci tidak tertera di gambar)
}
Abaikan header sekolah, nomor halaman, atau instruksi umum.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: "image/jpeg", data: base64Jpeg } }
          ]
        }
      ],
      generationConfig: { responseMimeType: "application/json" }
    })
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `HTTP ${res.status}`);
  }
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
  const cleaned = rawText.replace(/```json|```/gi, "").trim();
  const arr = JSON.parse(cleaned);
  return Array.isArray(arr) ? arr : [];
}

async function extractCleanLinesFromPdfPage(page) {
  const content = await page.getTextContent();
  const items = content.items
    .filter(it => it.str && it.str.trim() !== "")
    .map(it => ({
      str: it.str,
      x: it.transform[4],
      y: it.transform[5],
      h: Math.abs(it.transform[3]) || it.height || 10
    }));

  items.sort((a, b) => (Math.abs(b.y - a.y) > 6 ? b.y - a.y : a.x - b.x));

  const lines = [];
  let curLine = null;

  items.forEach(it => {
    if (!curLine) {
      curLine = { y: it.y, baseH: it.h, text: it.str };
      return;
    }
    const dy = it.y - curLine.y;
    const isSameRow = Math.abs(dy) <= 6.5;

    if (isSameRow) {
      const isSup = dy > 1.5 && it.h < curLine.baseH * 0.85 && /^[0-9+\-n()]+$/i.test(it.str.trim());
      if (isSup) {
        curLine.text += toSuperscript(it.str.trim());
      } else {
        curLine.text += (curLine.text.endsWith(" ") || it.str.startsWith(" ") ? "" : " ") + it.str;
      }
    } else {
      lines.push(curLine.text.replace(/\s+/g, " ").trim());
      curLine = { y: it.y, baseH: it.h, text: it.str };
    }
  });
  if (curLine) lines.push(curLine.text.replace(/\s+/g, " ").trim());

  return lines.filter(l => !/Page\s+\d+\s+of\s+\d+/i.test(l));
}

function mapAiItemToSoal(it, prefixId) {
  return {
    id: prefixId,
    tipe: normalizeTipe(it.tipe),
    pertanyaan: it.pertanyaan || "",
    opsi: Array.isArray(it.opsi) ? it.opsi : [],
    pasangan: Array.isArray(it.pasangan) ? it.pasangan : [],
    urutan: Array.isArray(it.urutan) ? it.urutan : [],
    kunci: it.kunci || ""
  };
}

export async function scanSoalFromFile() {
  const fileInput = document.getElementById("scanSoalFile");
  const apiKeyInput = document.getElementById("scanGeminiApiKey");
  const statusEl = document.getElementById("scanSoalStatus");
  const file = fileInput?.files?.[0];
  const apiKey = apiKeyInput?.value.trim() || "";

  if (!file) return showToast("Pilih file gambar atau PDF terlebih dahulu.", "warn");
  if (apiKey) localStorage.setItem("lms_gemini_api_key", apiKey);

  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  showLoading("Memproses file soal...");
  if (statusEl) statusEl.innerText = "Membaca file...";

  try {
    let extractedCount = 0;

    if (isPdf) {
      if (!window.pdfjsLib) throw new Error("Library PDF.js belum termuat.");
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

      const arrayBuffer = await file.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;

      const allLines = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const pageLines = await extractCleanLinesFromPdfPage(page);
        allLines.push(...pageLines);
      }

      const textParsed = parseSmartSoalLines(allLines.join("\n"));
      if (textParsed.length > 0) {
        editingUjianSoal.push(...textParsed);
        extractedCount = textParsed.length;
      } else {
        if (!apiKey) {
          hideLoading();
          if (statusEl) statusEl.innerText = "PDF bukan teks Aiken; masukkan Gemini API Key untuk scan visual.";
          return showToast("PDF ini perlu Gemini API Key untuk dibaca secara visual.", "warn");
        }
        const maxPages = Math.min(pdf.numPages, 10);
        for (let p = 1; p <= maxPages; p++) {
          if (statusEl) statusEl.innerText = `Memindai halaman ${p} dari ${maxPages}...`;
          const page = await pdf.getPage(p);
          const viewport = page.getViewport({ scale: 1.6 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

          const b64 = await compressImageToBase64(canvas);
          const items = await callGeminiVisionForSoal(b64, apiKey);
          items.forEach((it, idx) => {
            editingUjianSoal.push(mapAiItemToSoal(it, `S_${Date.now()}_P${p}_${idx}`));
            extractedCount++;
          });
        }
      }
    } else {
      if (!apiKey) {
        hideLoading();
        if (statusEl) statusEl.innerText = "Masukkan Gemini API Key gratis untuk memindai gambar.";
        return showToast("Masukkan Gemini API Key terlebih dahulu untuk scan gambar.", "warn");
      }
      if (statusEl) statusEl.innerText = "Mengompres & memindai gambar dengan AI...";
      const b64 = await compressImageToBase64(file);
      const items = await callGeminiVisionForSoal(b64, apiKey);
      items.forEach((it, idx) => {
        editingUjianSoal.push(mapAiItemToSoal(it, `S_${Date.now()}_IMG_${idx}`));
        extractedCount++;
      });
    }

    hideLoading();
    fileInput.value = "";
    renderBuilderSoalList();
    if (statusEl) statusEl.innerText = `Berhasil mengekstrak ${extractedCount} soal.`;
    if (extractedCount > 0) {
      showToast(`${extractedCount} soal berhasil diekstrak! Periksa lalu klik 'Simpan Paket Soal'.`, "success");
    } else {
      showToast("Tidak ada soal yang terdeteksi dari file tersebut.", "warn");
    }
  } catch (err) {
    hideLoading();
    if (statusEl) statusEl.innerText = "Gagal: " + err.message;
    showToast("Gagal memindai soal: " + err.message, "error");
  }
}

export function removeBuilderSoal(idx) {
  editingUjianSoal.splice(idx, 1);
  if (editingSoalIdx === idx) cancelEditBuilderSoal();
  renderBuilderSoalList();
}

export async function saveBuilderSoal() {
  const ujianId = document.getElementById("builderUjianId").value;
  if (!ujianId) return;
  showLoading("Menyimpan seluruh soal...");
  try {
    await fsUpdateDoc("ujian", ujianId, { soal: editingUjianSoal });
    closeModal("modalSoalBuilder");
    await refreshGuruData();
    showToast(`Berhasil menyimpan ${editingUjianSoal.length} soal.`, "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan soal: " + err.message, "error");
  }
}

// ================= REKAP NILAI, KOREKSI ESSAY & EXPORT CSV =================
export function renderGuruNilai(list = guruNilai) {
  const tbody = document.getElementById("guruNilaiTable");
  if (!tbody) return;

  const filterUjian = document.getElementById("guruFilterUjianNilai")?.value || "";
  const q = (document.getElementById("guruSearchNilai")?.value || "").trim().toLowerCase();

  const filtered = list.filter(n => {
    const matchUj = !filterUjian || n.ujian_id === filterUjian;
    const matchQ =
      !q ||
      (n.siswa_nama || "").toLowerCase().includes(q) ||
      (n.nisn || "").toLowerCase().includes(q) ||
      (n.rombel || "").toLowerCase().includes(q) ||
      (n.ujian_judul || "").toLowerCase().includes(q);
    return matchUj && matchQ;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-slate-400 text-sm">Belum ada data nilai siswa yang sesuai.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(
      n => `<tr class="border-b border-slate-100 hover:bg-blue-50/40">
        <td class="py-2.5 px-3 text-sm font-semibold text-slate-800">${escapeHtml(n.siswa_nama)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-600">Kelas ${escapeHtml(n.tingkat)} ${escapeHtml(n.rombel || "")}</td>
        <td class="py-2.5 px-3 text-xs text-slate-700">${escapeHtml(n.ujian_judul)}</td>
        <td class="py-2.5 px-3 text-sm font-extrabold text-blue-700">${Number(n.skor || 0)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-500">${new Date(n.submitted_at).toLocaleString("id-ID")}</td>
        <td class="py-2.5 px-3 text-right">
          <button onclick="openKoreksiEssay('${escapeHtml(n.id)}')" class="px-3 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100">
            ${n.has_essay ? "Koreksi Essay" : "Detail"}
          </button>
        </td>
      </tr>`
    )
    .join("");
}

export function openKoreksiEssay(nilaiId) {
  const nilai = guruNilai.find(n => n.id === nilaiId);
  if (!nilai) return;
  const ujian = guruUjian.find(u => u.id === nilai.ujian_id);

  document.getElementById("essayNilaiId").value = nilaiId;
  document.getElementById("essaySiswaName").innerText = `${nilai.siswa_nama} — ${nilai.ujian_judul}`;
  document.getElementById("essayNewSkor").value = Number(nilai.skor || 0);

  const box = document.getElementById("essayAnswersList");
  const soalArr = ujian?.soal || [];
  const jawabanObj = nilai.jawaban || {};

  if (soalArr.length === 0) {
    box.innerHTML = `<p class="text-xs text-slate-400">Data soal ujian tidak tersedia.</p>`;
  } else {
    box.innerHTML = soalArr
      .map((s, idx) => {
        const ans = jawabanObj[s.id];
        let ansStr = "-";
        if (Array.isArray(ans)) ansStr = ans.join(", ");
        else if (ans && typeof ans === "object") ansStr = Object.entries(ans).map(([k, v]) => `${Number(k) + 1}: ${v}`).join("; ");
        else if (ans !== undefined && ans !== "") ansStr = String(ans);

        const isEssay = s.tipe === "ESSAY";
        return `<div class="p-3 rounded-xl border ${isEssay ? "border-blue-300 bg-blue-50/50" : "border-slate-200 bg-slate-50"} space-y-1">
          <p class="text-[11px] font-bold ${isEssay ? "text-blue-700" : "text-slate-500"}">#${idx + 1} (${escapeHtml(s.tipe || "PG")})</p>
          <p class="text-xs font-semibold text-slate-800">${escapeHtml(s.pertanyaan)}</p>
          <p class="text-xs text-slate-700 bg-white p-2 rounded-lg border border-slate-200"><b>Jawaban Siswa:</b> ${escapeHtml(ansStr)}</p>
          ${!isEssay && s.kunci ? `<p class="text-[11px] text-emerald-700 font-semibold">Kunci: ${escapeHtml(Array.isArray(s.kunci) ? s.kunci.join(", ") : s.kunci)}</p>` : ""}
        </div>`;
      })
      .join("");
  }

  openModal("modalKoreksiEssay");
}

export async function saveKoreksiEssay(e) {
  e.preventDefault();
  const nilaiId = document.getElementById("essayNilaiId").value;
  const newSkor = Number(document.getElementById("essayNewSkor").value);
  if (!nilaiId || Number.isNaN(newSkor) || newSkor < 0 || newSkor > 100) {
    return showToast("Masukkan nilai akhir antara 0 hingga 100.", "error");
  }

  showLoading("Menyimpan nilai akhir...");
  try {
    await fsUpdateDoc("nilai_ujian", nilaiId, {
      skor: newSkor,
      koreksi_at: new Date().toISOString()
    });
    closeModal("modalKoreksiEssay");
    await refreshGuruData();
    showToast("Nilai ujian berhasil diperbarui.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal memperbarui nilai: " + err.message, "error");
  }
}

export function exportGuruNilaiCSV() {
  const filterUjian = document.getElementById("guruFilterUjianNilai")?.value || "";
  const rows = filterUjian ? guruNilai.filter(n => n.ujian_id === filterUjian) : guruNilai;
  if (rows.length === 0) return showToast("Tidak ada nilai untuk diekspor.", "warn");

  const header = ["NISN", "Nama Siswa", "Kelas", "Rombel", "Ujian", "Mapel", "Nilai", "Waktu Selesai"];
  const csvLines = [
    header.join(","),
    ...rows.map(r =>
      [r.nisn, r.siswa_nama, r.tingkat, r.rombel || "", r.ujian_judul, r.mapel, r.skor, r.submitted_at]
        .map(v => `"${String(v || "").replace(/"/g, '""')}"`)
        .join(",")
    )
  ];

  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `rekap-nilai-${getCurrentSchool().school_id}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ================= TUGAS / ASSIGNMENT =================
function renderGuruTugas(list, subs) {
  const box = document.getElementById("guruTugasList");
  if (!box) return;
  if (list.length === 0) {
    box.innerHTML = `<div class="col-span-full py-6 text-center text-slate-400 text-sm">Belum ada tugas yang diberikan.</div>`;
  } else {
    box.innerHTML = list
      .map(t => {
        const count = subs.filter(s => s.tugas_id === t.id).length;
        return `<div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">Kelas ${escapeHtml(t.tingkat)}${t.rombel ? ` (${escapeHtml(t.rombel)})` : ""} • ${escapeHtml(t.mapel)}</span>
              <button onclick="deleteGuruTugas('${escapeHtml(t.id)}')" class="text-xs text-rose-600 hover:underline font-semibold">Hapus</button>
            </div>
            <h4 class="font-bold text-slate-900 text-sm">${escapeHtml(t.judul)}</h4>
            <p class="text-xs text-slate-600 mt-1">${escapeHtml(t.instruksi || "")}</p>
          </div>
          <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span class="font-bold text-blue-700">${count} Kiriman Siswa</span>
            ${t.tenggat ? `<span class="text-slate-500">Batas: ${escapeHtml(t.tenggat)}</span>` : ""}
          </div>
        </div>`;
      })
      .join("");
  }

  const tbody = document.getElementById("guruTugasSubTable");
  if (!tbody) return;
  if (subs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-5 text-center text-slate-400 text-sm">Belum ada siswa yang mengumpulkan tugas.</td></tr>`;
    return;
  }
  tbody.innerHTML = subs
    .map(
      s => `<tr class="border-b border-slate-100">
        <td class="py-2.5 px-3 text-sm font-semibold text-slate-800">${escapeHtml(s.siswa_nama)}<div class="text-[11px] text-slate-400">Kelas ${escapeHtml(s.tingkat)} ${escapeHtml(s.rombel || "")}</div></td>
        <td class="py-2.5 px-3 text-xs text-slate-700">${escapeHtml(s.tugas_judul)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-600 max-w-xs">
          ${s.jawaban ? `<p class="mb-1">${escapeHtml(s.jawaban)}</p>` : ""}
          ${s.link_file ? `<a href="${escapeHtml(s.link_file)}" target="_blank" class="text-blue-600 font-bold hover:underline">Buka Lampiran &rarr;</a>` : ""}
        </td>
        <td class="py-2.5 px-3 text-sm font-extrabold text-blue-700">${s.nilai !== undefined && s.nilai !== "" ? s.nilai : "-"}</td>
        <td class="py-2.5 px-3 text-right">
          <button onclick="nilaiTugasSiswa('${escapeHtml(s.id)}')" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700">Beri Nilai</button>
        </td>
      </tr>`
    )
    .join("");
}

export async function saveGuruTugas(e) {
  e.preventDefault();
  const user = getCurrentUser();
  const school = getCurrentSchool();
  const judul = document.getElementById("guruTgsJudul").value.trim();
  const mapel = document.getElementById("guruTgsMapel").value;
  const tingkat = document.getElementById("guruTgsTingkat").value;
  const rombel = document.getElementById("guruTgsRombel")?.value || "";
  const tenggat = document.getElementById("guruTgsTenggat").value;
  const instruksi = document.getElementById("guruTgsInstruksi").value.trim();
  if (!judul) return showToast("Judul tugas wajib diisi.", "error");

  const id = `${school.school_id}_TGS_${Date.now()}`;
  showLoading("Menyimpan tugas...");
  try {
    await fsSetDoc("tugas", id, {
      id,
      school_id: school.school_id,
      judul,
      mapel,
      tingkat: String(tingkat),
      rombel,
      tenggat,
      instruksi,
      guru_uid: user.uid,
      guru_nama: user.nama,
      created_at: new Date().toISOString()
    });
    document.getElementById("formGuruTugas").reset();
    await refreshGuruData();
    showToast("Tugas berhasil diterbitkan.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan tugas: " + err.message, "error");
  }
}

export async function deleteGuruTugas(id) {
  if (!confirm("Hapus tugas ini?")) return;
  showLoading("Menghapus...");
  try {
    await fsDeleteDoc("tugas", id);
    await refreshGuruData();
    showToast("Tugas dihapus.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menghapus: " + err.message, "error");
  }
}

export function nilaiTugasSiswa(subId) {
  const sub = guruTugasSubs.find(s => s.id === subId);
  if (!sub) return;
  document.getElementById("nilaiTugasSubId").value = subId;
  document.getElementById("nilaiTugasSiswaName").innerText = `${sub.siswa_nama} — ${sub.tugas_judul}`;
  document.getElementById("nilaiTugasSkor").value = sub.nilai !== undefined && sub.nilai !== "" ? sub.nilai : "";
  document.getElementById("nilaiTugasCatatan").value = sub.catatan_guru || "";
  openModal("modalNilaiTugas");
}

export async function submitNilaiTugas(e) {
  e.preventDefault();
  const subId = document.getElementById("nilaiTugasSubId").value;
  const nilai = Number(document.getElementById("nilaiTugasSkor").value);
  const catatan = document.getElementById("nilaiTugasCatatan").value.trim();

  if (!subId || Number.isNaN(nilai) || nilai < 0 || nilai > 100) {
    return showToast("Masukkan nilai antara 0 hingga 100.", "error");
  }

  showLoading("Menyimpan nilai tugas...");
  try {
    await fsUpdateDoc("pengumpulan_tugas", subId, {
      nilai,
      catatan_guru: catatan
    });
    closeModal("modalNilaiTugas");
    await refreshGuruData();
    showToast("Nilai tugas disimpan.", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan nilai: " + err.message, "error");
  }
}

Object.assign(window, {
  saveGuruTugas,
  deleteGuruTugas,
  nilaiTugasSiswa,
  submitNilaiTugas,
  loadGuruDashboard,
  refreshGuruData,
  switchGuruTab,
  saveGuruMateri,
  editGuruMateri,
  cancelEditMateri,
  deleteGuruMateri,
  saveGuruUjian,
  toggleUjianAktif,
  deleteGuruUjian,
  openSoalBuilder,
  editBuilderSoal,
  cancelEditBuilderSoal,
  addManualSoal,
  importAikenUniversal,
  scanSoalFromFile,
  removeBuilderSoal,
  saveBuilderSoal,
  renderGuruNilai,
  openKoreksiEssay,
  saveKoreksiEssay,
  exportGuruNilaiCSV
});
