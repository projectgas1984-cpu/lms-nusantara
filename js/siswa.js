import { fsQuery, fsSetDoc } from "./firebase.js";
import { getCurrentUser, getCurrentSchool } from "./auth.js";
import { getJenjangLabel } from "./presets.js";
import { showLoading, hideLoading, showToast, showView, escapeHtml } from "./ui.js";

let siswaMateri = [];
let siswaUjian = [];
let siswaNilai = [];

export async function loadSiswaDashboard() {
  const user = getCurrentUser();
  const school = getCurrentSchool();
  if (!user || !school) return;

  showView("viewSiswa");
  document.getElementById("siswaSchoolName").innerText = `${school.nama} (${getJenjangLabel(school.jenjang)})`;
  document.getElementById("siswaNamaHero").innerText = user.nama;
  document.getElementById("siswaKelasHero").innerText = `Kelas ${user.tingkat} ${user.rombel || ""}`.trim();
  document.getElementById("siswaBintang").innerText = Number(user.total_bintang || 0);

  await refreshSiswaData();
}

export async function refreshSiswaData() {
  const user = getCurrentUser();
  const school = getCurrentSchool();
  if (!user || !school) return;

  showLoading("Memuat materi dan ujian...");
  try {
    const [materi, ujian, nilai] = await Promise.all([
      fsQuery("materi", [
        ["school_id", "==", school.school_id],
        ["tingkat", "==", String(user.tingkat)]
      ], 200),
      fsQuery("ujian", [
        ["school_id", "==", school.school_id],
        ["tingkat", "==", String(user.tingkat)],
        ["aktif", "==", true]
      ], 100),
      fsQuery("nilai_ujian", [
        ["school_id", "==", school.school_id],
        ["siswa_uid", "==", user.uid]
      ], 200)
    ]);

    siswaMateri = materi;
    siswaUjian = ujian;
    siswaNilai = nilai;

    renderSiswaMateri(materi);
    renderSiswaUjian(ujian, nilai);
    renderSiswaNilai(nilai);
    hideLoading();
  } catch (err) {
    hideLoading();
    showToast("Gagal memuat data siswa: " + err.message, "error");
  }
}

export function switchSiswaTab(tab) {
  const tabs = ["MATERI", "UJIAN", "NILAI"];
  tabs.forEach(t => {
    const panel = document.getElementById(`siswaTab${t}`);
    const btn = document.getElementById(`siswaBtn${t}`);
    const active = t === tab;
    if (panel) panel.classList.toggle("hidden", !active);
    if (btn) {
      btn.className = active
        ? "px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-blue-600 text-white shadow-sm whitespace-nowrap"
        : "px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white text-slate-600 hover:bg-blue-50 border border-slate-200 whitespace-nowrap";
    }
  });
}

function renderSiswaMateri(list) {
  const box = document.getElementById("siswaMateriList");
  if (!box) return;
  if (list.length === 0) {
    box.innerHTML = `<div class="col-span-full py-8 text-center text-slate-400 text-sm">Belum ada materi untuk kelas Anda.</div>`;
    return;
  }
  box.innerHTML = list
    .map(
      m => `<div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs card-hover flex flex-col justify-between gap-3">
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold mb-2">${escapeHtml(m.mapel)}</span>
          <h4 class="font-bold text-slate-900 text-sm">${escapeHtml(m.judul)}</h4>
          <p class="text-xs text-slate-600 mt-1">${escapeHtml(m.ringkasan || "")}</p>
        </div>
        <div class="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          ${m.video_url ? `<a href="${escapeHtml(m.video_url)}" target="_blank" class="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100">Tonton Video</a>` : ""}
          ${m.file_url ? `<a href="${escapeHtml(m.file_url)}" target="_blank" class="px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 text-xs font-bold hover:bg-sky-100">Buka Dokumen</a>` : ""}
          <button onclick="markMateriSelesai('${escapeHtml(m.id)}')" class="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100">Tandai Selesai</button>
        </div>
      </div>`
    )
    .join("");
}

export async function markMateriSelesai(materiId) {
  const user = getCurrentUser();
  const school = getCurrentSchool();
  showLoading("Menyimpan progres...");
  try {
    await fsSetDoc("progres_materi", `${user.uid}_${materiId}`, {
      school_id: school.school_id,
      siswa_uid: user.uid,
      materi_id: materiId,
      selesai: true,
      updated_at: new Date().toISOString()
    });
    hideLoading();
    showToast("Materi ditandai selesai!", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan progres: " + err.message, "error");
  }
}

function renderSiswaUjian(ujianList, nilaiList) {
  const box = document.getElementById("siswaUjianList");
  if (!box) return;
  if (ujianList.length === 0) {
    box.innerHTML = `<div class="col-span-full py-8 text-center text-slate-400 text-sm">Belum ada ujian aktif saat ini.</div>`;
    return;
  }

  box.innerHTML = ujianList
    .map(u => {
      const done = nilaiList.find(n => n.ujian_id === u.id);
      return `<div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3">
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">${escapeHtml(u.mapel)}</span>
            <span class="text-xs font-semibold text-slate-500">${u.durasi_menit || 60} menit</span>
          </div>
          <h4 class="font-bold text-slate-900 text-sm">${escapeHtml(u.judul)}</h4>
          <p class="text-xs text-slate-500 mt-1">${(u.soal || []).length} soal ${u.token ? "• Memerlukan Token" : ""}</p>
        </div>
        <div class="pt-2 border-t border-slate-100">
          ${
            done
              ? `<div class="flex items-center justify-between">
                  <span class="text-xs font-bold text-emerald-700">Sudah Dikerjakan</span>
                  <span class="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-sm font-extrabold">Nilai: ${done.skor}</span>
                </div>`
              : `<button onclick="mulaiUjianSiswa('${escapeHtml(u.id)}')" class="w-full py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition">Kerjakan Ujian</button>`
          }
        </div>
      </div>`;
    })
    .join("");
}

export function mulaiUjianSiswa(ujianId) {
  const ujian = siswaUjian.find(u => u.id === ujianId);
  if (!ujian) return;
  if ((ujian.soal || []).length === 0) {
    return showToast("Ujian ini belum memiliki soal.", "warn");
  }
  if (ujian.token) {
    const inputToken = prompt(`Masukkan Token untuk ujian "${ujian.judul}":`);
    if (!inputToken || inputToken.trim().toUpperCase() !== String(ujian.token).toUpperCase()) {
      return showToast("Token ujian salah.", "error");
    }
  }
  window.startCBT(ujian);
}

function renderSiswaNilai(list) {
  const tbody = document.getElementById("siswaNilaiTable");
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="py-6 text-center text-slate-400 text-sm">Belum ada riwayat nilai.</td></tr>`;
    return;
  }
  tbody.innerHTML = list
    .map(
      n => `<tr class="border-b border-slate-100">
        <td class="py-2.5 px-3 text-sm font-semibold text-slate-800">${escapeHtml(n.ujian_judul)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-600">${escapeHtml(n.mapel)}</td>
        <td class="py-2.5 px-3 text-sm font-extrabold text-blue-700">${Number(n.skor || 0)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-500">${new Date(n.submitted_at).toLocaleString("id-ID")}</td>
      </tr>`
    )
    .join("");
}

Object.assign(window, {
  loadSiswaDashboard,
  refreshSiswaData,
  switchSiswaTab,
  markMateriSelesai,
  mulaiUjianSiswa
});
