import { fsQuery, fsSetDoc } from "./firebase.js";
import { getCurrentUser, getCurrentSchool } from "./auth.js";
import { getJenjangLabel } from "./presets.js";
import { showLoading, hideLoading, showToast, showView, escapeHtml, renderMathInElementSafe, openModal, closeModal, applyV20Header, setV20NavButtonState } from "./ui.js";

let siswaMateri = [];
let siswaProgres = [];
let siswaTugas = [];
let siswaSubmissions = [];
let siswaUjian = [];
let siswaNilai = [];
let activeMateriId = null;
let pendingTokenUjian = null;

function matchRombel(itemRombel, userRombel) {
  if (!itemRombel || String(itemRombel).trim() === "") return true;
  return String(itemRombel).trim().toUpperCase() === String(userRombel || "").trim().toUpperCase();
}

export async function loadSiswaDashboard() {
  const user = getCurrentUser();
  const school = getCurrentSchool();
  if (!user || !school) return;

  showView("viewSiswa");
  document.getElementById("siswaSchoolName").innerText = `${school.nama} (${getJenjangLabel(school.jenjang)})`;
  document.getElementById("siswaNamaHero").innerText = user.nama;
  document.getElementById("siswaKelasHero").innerText = `Kelas ${user.tingkat} ${user.rombel || ""}`.trim();
  document.getElementById("siswaBintang").innerText = Number(user.total_bintang || 0);
  applyV20Header("siswa", user.nama);

  await refreshSiswaData();
}

export async function refreshSiswaData() {
  const user = getCurrentUser();
  const school = getCurrentSchool();
  if (!user || !school) return;

  showLoading("Memuat ruang belajar...");
  try {
    const [materi, progres, tugas, submissions, ujian, nilai] = await Promise.all([
      fsQuery("materi", [
        ["school_id", "==", school.school_id],
        ["tingkat", "==", String(user.tingkat)]
      ], 200),
      fsQuery("progres_materi", [
        ["school_id", "==", school.school_id],
        ["siswa_uid", "==", user.uid]
      ], 300),
      fsQuery("tugas", [
        ["school_id", "==", school.school_id],
        ["tingkat", "==", String(user.tingkat)]
      ], 200),
      fsQuery("pengumpulan_tugas", [
        ["school_id", "==", school.school_id],
        ["siswa_uid", "==", user.uid]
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

    siswaMateri = materi.filter(m => matchRombel(m.rombel, user.rombel));
    siswaProgres = progres;
    siswaTugas = tugas.filter(t => matchRombel(t.rombel, user.rombel));
    siswaSubmissions = submissions;
    siswaUjian = ujian.filter(u => matchRombel(u.rombel, user.rombel));
    siswaNilai = nilai;

    const bMat = document.getElementById("siswaBadgeMateri");
    if (bMat) bMat.innerText = siswaMateri.length;
    const bTgs = document.getElementById("siswaBadgeTugas");
    if (bTgs) bTgs.innerText = siswaTugas.length;
    const bUj = document.getElementById("siswaBadgeUjian");
    if (bUj) bUj.innerText = siswaUjian.length;
    const subEl = document.getElementById("siswaGreetingSub");
    if (subEl) subEl.innerText = `${siswaMateri.length} materi tersedia • ${siswaTugas.length} tugas • ${siswaUjian.length} ujian CBT aktif`;
    updateSiswaProgressBar();
    renderSiswaMateri(siswaMateri);
    renderSiswaTugas(siswaTugas, submissions);
    renderSiswaUjian(siswaUjian, nilai);
    renderSiswaNilai(nilai);
    hideLoading();
  } catch (err) {
    hideLoading();
    showToast("Gagal memuat data siswa: " + err.message, "error");
  }
}

function updateSiswaProgressBar() {
  const total = siswaMateri.length;
  const doneIds = new Set(siswaProgres.filter(p => p.selesai).map(p => p.materi_id));
  const doneCount = siswaMateri.filter(m => doneIds.has(m.id)).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const pctEl = document.getElementById("siswaProgressPct");
  const barEl = document.getElementById("siswaProgressBar");
  const textEl = document.getElementById("siswaProgressDetail");
  if (pctEl) pctEl.innerText = `${pct}%`;
  if (barEl) barEl.style.width = `${pct}%`;
  if (textEl) textEl.innerText = `${doneCount} dari ${total} materi selesai dipelajari`;
}

export function switchSiswaTab(tab) {
  const tabs = ["MATERI", "TUGAS", "UJIAN", "NILAI"];
  tabs.forEach(t => {
    const panel = document.getElementById(`siswaTab${t}`);
    const btn = document.getElementById(`siswaBtn${t}`);
    const active = t === tab;
    if (panel) panel.classList.toggle("hidden", !active);
    setV20NavButtonState(btn, active);
  });
}

function renderSiswaMateri(list) {
  const box = document.getElementById("siswaMateriList");
  if (!box) return;
  if (list.length === 0) {
    box.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400 text-sm">Belum ada materi untuk kelas Anda.</div>`;
    return;
  }

  const doneIds = new Set(siswaProgres.filter(p => p.selesai).map(p => p.materi_id));
  const grouped = {};
  list.forEach(m => {
    const key = m.mapel || "Umum";
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(m);
  });

  box.innerHTML = Object.entries(grouped)
    .map(([mapel, items]) => {
      const doneInMapel = items.filter(i => doneIds.has(i.id)).length;
      return `<div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-slate-900 text-base">${escapeHtml(mapel)}</h3>
            <p class="text-xs text-slate-500">${doneInMapel}/${items.length} materi selesai</p>
          </div>
          <span class="px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">${items.length} Bab/Topik</span>
        </div>
        <div class="space-y-2">
          ${items
            .map(m => {
              const isDone = doneIds.has(m.id);
              return `<div onclick="openMateriReader('${escapeHtml(m.id)}')" class="flex items-center justify-between gap-3 p-3 rounded-xl border ${isDone ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 hover:border-blue-300 hover:bg-blue-50/40"} cursor-pointer transition">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${isDone ? "bg-emerald-600 text-white" : "bg-blue-100 text-blue-700"}">
                    <i class="fa-solid ${isDone ? "fa-check" : "fa-book-open"}"></i>
                  </div>
                  <div class="min-w-0">
                    <p class="text-[11px] font-bold text-blue-600 truncate">${escapeHtml(m.bab || "Materi Pembelajaran")}</p>
                    <h4 class="font-bold text-slate-800 text-sm truncate">${escapeHtml(m.judul)}</h4>
                  </div>
                </div>
                <span class="text-xs font-bold ${isDone ? "text-emerald-700" : "text-blue-600"} shrink-0">${isDone ? "Selesai" : "Pelajari →"}</span>
              </div>`;
            })
            .join("")}
        </div>
      </div>`;
    })
    .join("");
}

export async function openMateriReader(materiId) {
  const m = siswaMateri.find(x => x.id === materiId);
  if (!m) return;
  activeMateriId = materiId;

  document.getElementById("readerMateriBadge").innerText = `${m.mapel} • ${m.bab || "Materi"}`;
  document.getElementById("readerMateriTitle").innerText = m.judul;
  document.getElementById("readerMateriBody").innerText = m.ringkasan || "Silakan pelajari video atau dokumen terlampir di bawah ini.";

  const linksBox = document.getElementById("readerMateriLinks");
  linksBox.innerHTML = `
    ${m.video_url ? `<a href="${escapeHtml(m.video_url)}" target="_blank" class="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"><i class="fa-solid fa-play mr-1.5"></i> Tonton Video</a>` : ""}
    ${m.file_url ? `<a href="${escapeHtml(m.file_url)}" target="_blank" class="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"><i class="fa-solid fa-file-pdf mr-1.5"></i> Buka Dokumen / PDF</a>` : ""}
  `;

  openModal("modalMateriReader");
  await loadMateriDiskusi(materiId);
}

async function loadMateriDiskusi(materiId) {
  const box = document.getElementById("readerDiskusiList");
  if (!box) return;
  box.innerHTML = `<p class="text-xs text-slate-400">Memuat tanya jawab...</p>`;
  try {
    const rows = await fsQuery("diskusi_materi", [["materi_id", "==", materiId]], 50);
    rows.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    if (rows.length === 0) {
      box.innerHTML = `<p class="text-xs text-slate-400">Belum ada pertanyaan. Jadilah yang pertama bertanya!</p>`;
      return;
    }
    box.innerHTML = rows
      .map(
        d => `<div class="p-2.5 rounded-xl ${d.role === "GURU" || d.role === "ADMIN" ? "bg-blue-50 border border-blue-200" : "bg-slate-50 border border-slate-200"}">
          <div class="flex items-center justify-between text-[11px] mb-0.5">
            <span class="font-bold text-slate-800">${escapeHtml(d.user_nama)} <span class="text-blue-600">(${escapeHtml(d.role)})</span></span>
            <span class="text-slate-400">${new Date(d.created_at).toLocaleDateString("id-ID")}</span>
          </div>
          <p class="text-xs text-slate-700">${escapeHtml(d.pesan)}</p>
        </div>`
      )
      .join("");
  } catch (e) {
    box.innerHTML = `<p class="text-xs text-rose-500">Gagal memuat diskusi.</p>`;
  }
}

export async function sendMateriDiskusi(e) {
  e.preventDefault();
  if (!activeMateriId) return;
  const input = document.getElementById("readerDiskusiInput");
  const pesan = input.value.trim();
  if (!pesan) return;

  const user = getCurrentUser();
  const school = getCurrentSchool();
  try {
    const id = `${school.school_id}_DISK_${Date.now()}`;
    await fsSetDoc("diskusi_materi", id, {
      school_id: school.school_id,
      materi_id: activeMateriId,
      user_uid: user.uid,
      user_nama: user.nama,
      role: user.role || "SISWA",
      pesan,
      created_at: new Date().toISOString()
    });
    input.value = "";
    await loadMateriDiskusi(activeMateriId);
  } catch (err) {
    showToast("Gagal mengirim pesan: " + err.message, "error");
  }
}

export async function markMateriSelesai(materiId = activeMateriId) {
  if (!materiId) return;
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
    closeModal("modalMateriReader");
    await refreshSiswaData();
    showToast("Materi ditandai selesai!", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal menyimpan progres: " + err.message, "error");
  }
}

function renderSiswaTugas(list, subs) {
  const box = document.getElementById("siswaTugasList");
  if (!box) return;
  if (list.length === 0) {
    box.innerHTML = `<div class="col-span-full py-8 text-center text-slate-400 text-sm">Belum ada tugas untuk kelas Anda.</div>`;
    return;
  }
  box.innerHTML = list
    .map(t => {
      const sub = subs.find(s => s.tugas_id === t.id);
      return `<div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3">
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">${escapeHtml(t.mapel)}</span>
            ${t.tenggat ? `<span class="text-[11px] text-slate-500">Batas: ${escapeHtml(t.tenggat)}</span>` : ""}
          </div>
          <h4 class="font-bold text-slate-900 text-sm">${escapeHtml(t.judul)}</h4>
          <p class="text-xs text-slate-600 mt-1">${escapeHtml(t.instruksi || "")}</p>
        </div>
        <div class="pt-2 border-t border-slate-100">
          ${
            sub
              ? `<div class="space-y-1">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-emerald-700">Sudah Dikumpulkan</span>
                    ${sub.nilai !== undefined && sub.nilai !== "" ? `<span class="px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-extrabold">Nilai: ${sub.nilai}</span>` : `<span class="text-amber-600 font-semibold">Menunggu Penilaian</span>`}
                  </div>
                  ${sub.catatan_guru ? `<p class="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg">Catatan Guru: ${escapeHtml(sub.catatan_guru)}</p>` : ""}
                </div>`
              : `<button onclick="openKumpulTugas('${escapeHtml(t.id)}')" class="w-full py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700">Kumpulkan Tugas</button>`
          }
        </div>
      </div>`;
    })
    .join("");
}

export function openKumpulTugas(tugasId) {
  const t = siswaTugas.find(x => x.id === tugasId);
  if (!t) return;
  document.getElementById("kumpulTugasId").value = tugasId;
  document.getElementById("kumpulTugasTitle").innerText = t.judul;
  document.getElementById("kumpulTugasJawaban").value = "";
  document.getElementById("kumpulTugasLink").value = "";
  openModal("modalKumpulTugas");
}

export async function submitSiswaTugas(e) {
  e.preventDefault();
  const tugasId = document.getElementById("kumpulTugasId").value;
  const jawaban = document.getElementById("kumpulTugasJawaban").value.trim();
  const link_file = document.getElementById("kumpulTugasLink").value.trim();
  if (!jawaban && !link_file) return showToast("Isi jawaban teks atau lampirkan link file tugas.", "warn");

  const user = getCurrentUser();
  const school = getCurrentSchool();
  const t = siswaTugas.find(x => x.id === tugasId);

  showLoading("Mengirim tugas...");
  try {
    await fsSetDoc("pengumpulan_tugas", `${user.uid}_${tugasId}`, {
      school_id: school.school_id,
      tugas_id: tugasId,
      tugas_judul: t?.judul || "",
      mapel: t?.mapel || "",
      tingkat: String(user.tingkat),
      rombel: user.rombel || "",
      siswa_uid: user.uid,
      siswa_nama: user.nama,
      jawaban,
      link_file,
      submitted_at: new Date().toISOString()
    });
    closeModal("modalKumpulTugas");
    await refreshSiswaData();
    showToast("Tugas berhasil dikumpulkan!", "success");
  } catch (err) {
    hideLoading();
    showToast("Gagal mengirim tugas: " + err.message, "error");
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
    pendingTokenUjian = ujian;
    document.getElementById("tokenUjianTitle").innerText = ujian.judul;
    document.getElementById("tokenUjianInput").value = "";
    openModal("modalTokenUjian");
    return;
  }
  window.startCBT(ujian);
}

export function submitTokenUjian(e) {
  e.preventDefault();
  if (!pendingTokenUjian) return;
  const val = document.getElementById("tokenUjianInput").value.trim().toUpperCase();
  if (val !== String(pendingTokenUjian.token).toUpperCase()) {
    return showToast("Token ujian salah.", "error");
  }
  closeModal("modalTokenUjian");
  window.startCBT(pendingTokenUjian);
  pendingTokenUjian = null;
}

function renderSiswaNilai(list) {
  const tbody = document.getElementById("siswaNilaiTable");
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-slate-400 text-sm">Belum ada riwayat nilai.</td></tr>`;
    return;
  }
  tbody.innerHTML = list
    .map(
      n => `<tr class="border-b border-slate-100">
        <td class="py-2.5 px-3 text-sm font-semibold text-slate-800">${escapeHtml(n.ujian_judul)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-600">${escapeHtml(n.mapel)}</td>
        <td class="py-2.5 px-3 text-sm font-extrabold text-blue-700">${Number(n.skor || 0)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-500">${new Date(n.submitted_at).toLocaleDateString("id-ID")}</td>
        <td class="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
          <button onclick="openPembahasanSiswa('${escapeHtml(n.ujian_id)}')" class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200">Pembahasan</button>
          ${Number(n.skor || 0) >= 75 ? `<button onclick="cetakSertifikat('${escapeHtml(n.ujian_judul)}', '${escapeHtml(n.mapel)}', ${Number(n.skor)})" class="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100"><i class="fa-solid fa-award mr-1"></i> Sertifikat</button>` : ""}
        </td>
      </tr>`
    )
    .join("");
}

export function openPembahasanSiswa(ujianId) {
  const ujian = siswaUjian.find(u => u.id === ujianId);
  const nilai = siswaNilai.find(n => n.ujian_id === ujianId);
  const box = document.getElementById("pembahasanList");
  document.getElementById("pembahasanTitle").innerText = nilai?.ujian_judul || "Pembahasan Soal";

  if (!ujian || !(ujian.soal || []).length) {
    box.innerHTML = `<p class="text-sm text-slate-500">Detail soal sudah ditutup oleh guru.</p>`;
    return openModal("modalPembahasan");
  }

  box.innerHTML = ujian.soal
    .map((s, idx) => {
      const ans = nilai?.jawaban?.[s.id];
      const ansText = typeof ans === "object" ? JSON.stringify(ans) : (ans || "-");
      const kunciText = Array.isArray(s.kunci) ? s.kunci.join(", ") : (s.kunci || "-");
      return `<div class="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
        <p class="text-xs font-bold text-blue-700">Soal #${idx + 1} (${escapeHtml(s.tipe)})</p>
        <p class="text-sm text-slate-800 math-target">${escapeHtml(s.pertanyaan)}</p>
        <p class="text-xs text-slate-600">Jawaban Anda: <b>${escapeHtml(ansText)}</b> • Kunci: <b class="text-emerald-700">${escapeHtml(kunciText)}</b></p>
        ${s.pembahasan ? `<p class="text-xs text-blue-900 bg-blue-50 p-2 rounded-lg"><b>Pembahasan:</b> ${escapeHtml(s.pembahasan)}</p>` : ""}
      </div>`;
    })
    .join("");
  renderMathInElementSafe(box);
  openModal("modalPembahasan");
}

export function cetakSertifikat(judul, mapel, skor) {
  const user = getCurrentUser();
  const school = getCurrentSchool();
  const win = window.open("", "_blank");
  win.document.write(`<!DOCTYPE html><html><head><title>Sertifikat Kelulusan</title>
  <style>
    body { font-family: Georgia, serif; text-align: center; padding: 40px; background: #f8fafc; }
    .cert { max-width: 800px; margin: auto; background: #fff; border: 12px solid #1d4ed8; padding: 50px; border-radius: 16px; }
    h1 { color: #1d4ed8; letter-spacing: 3px; font-size: 34px; margin-bottom: 8px; }
    h2 { font-size: 28px; color: #0f172a; margin: 18px 0; border-bottom: 2px solid #93c5fd; display: inline-block; padding-bottom: 6px; }
    p { color: #475569; font-size: 16px; line-height: 1.6; }
  </style></head><body>
    <div class="cert">
      <p style="font-weight:bold; color:#2563eb;">${escapeHtml(school.nama)}</p>
      <h1>SERTIFIKAT PENGHARGAAN</h1>
      <p>Diberikan kepada:</p>
      <h2>${escapeHtml(user.nama)}</h2>
      <p>Kelas ${escapeHtml(user.tingkat)} ${escapeHtml(user.rombel || "")}</p>
      <p>Atas keberhasilannya menuntaskan evaluasi <b>${escapeHtml(judul)}</b> (${escapeHtml(mapel)}) dengan nilai <b>${skor}</b>.</p>
      <p style="margin-top:40px; font-size:13px;">Diterbitkan pada ${new Date().toLocaleDateString("id-ID")}</p>
    </div>
    <script>window.print();</script>
  </body></html>`);
  win.document.close();
}

Object.assign(window, {
  loadSiswaDashboard,
  refreshSiswaData,
  switchSiswaTab,
  openMateriReader,
  sendMateriDiskusi,
  markMateriSelesai,
  openKumpulTugas,
  submitSiswaTugas,
  mulaiUjianSiswa,
  submitTokenUjian,
  openPembahasanSiswa,
  cetakSertifikat
});
