import { fsSetDoc, fsUpdateDoc } from "./firebase.js";
import { getCurrentUser, getCurrentSchool } from "./auth.js";
import { showLoading, hideLoading, showToast, showView, escapeHtml, renderMathInElementSafe, openModal, closeModal } from "./ui.js";

let activeUjian = null;
let soalList = [];
let currentIdx = 0;
let answers = {};
let raguMap = {};
let timerInterval = null;
let remainingSeconds = 0;

function getStorageKey(ujianId) {
  const user = getCurrentUser();
  return `cbt_${user?.uid}_${ujianId}`;
}

export function stopCBTTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

export function startCBT(ujian) {
  activeUjian = ujian;
  let cloned = JSON.parse(JSON.stringify(ujian.soal || []));
  if (ujian.acak_soal) {
    cloned = cloned.sort(() => Math.random() - 0.5);
  }
  soalList = cloned;
  currentIdx = 0;
  answers = {};
  raguMap = {};
  remainingSeconds = (Number(ujian.durasi_menit) || 60) * 60;

  const savedRaw = localStorage.getItem(getStorageKey(ujian.id));
  if (savedRaw) {
    try {
      const parsed = JSON.parse(savedRaw);
      answers = parsed.answers || {};
      raguMap = parsed.raguMap || {};
      if (parsed.remainingSeconds > 0) remainingSeconds = parsed.remainingSeconds;
    } catch (e) {}
  }

  soalList.forEach(s => {
    if (s.tipe === "MENGURUTKAN" && Array.isArray(s.urutan) && !Array.isArray(answers[s.id])) {
      answers[s.id] = [...s.urutan].sort(() => Math.random() - 0.5);
    }
  });

  showView("viewCBT");
  document.getElementById("cbtTitle").innerText = ujian.judul;
  document.getElementById("cbtSubtitle").innerText = `${ujian.mapel} • Kelas ${ujian.tingkat}`;

  renderCBTNav();
  renderCBTQuestion();
  startTimer();
}

function saveCBTLocal() {
  if (!activeUjian) return;
  localStorage.setItem(
    getStorageKey(activeUjian.id),
    JSON.stringify({ answers, raguMap, remainingSeconds })
  );
}

function startTimer() {
  stopCBTTimer();
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    remainingSeconds--;
    updateTimerDisplay();
    if (remainingSeconds % 5 === 0) saveCBTLocal();
    if (remainingSeconds <= 0) {
      stopCBTTimer();
      showToast("Waktu ujian habis! Mengirim jawaban otomatis...", "warn");
      submitCBT(true);
    }
  }, 1000);
}

function updateTimerDisplay() {
  const el = document.getElementById("cbtTimer");
  if (!el) return;
  const mins = Math.floor(Math.max(0, remainingSeconds) / 60);
  const secs = Math.max(0, remainingSeconds) % 60;
  el.innerText = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function isSoalAnswered(s) {
  const val = answers[s.id];
  return (
    val !== undefined &&
    val !== "" &&
    (!Array.isArray(val) || val.length > 0) &&
    (typeof val !== "object" || Object.keys(val).length > 0)
  );
}

function renderCBTNav() {
  const nav = document.getElementById("cbtNavGrid");
  if (!nav) return;
  nav.innerHTML = soalList
    .map((s, idx) => {
      const answered = isSoalAnswered(s);
      const isCurrent = idx === currentIdx;
      const isRagu = raguMap[s.id];

      let cls = "bg-white text-slate-700 border-slate-200";
      if (isRagu) cls = "bg-amber-400 text-white border-amber-500";
      else if (answered) cls = "bg-blue-600 text-white border-blue-600";
      if (isCurrent) cls += " ring-2 ring-offset-1 ring-blue-500";

      return `<button onclick="jumpCBT(${idx})" class="w-9 h-9 rounded-lg border text-xs font-bold transition ${cls}">${idx + 1}</button>`;
    })
    .join("");
}

function renderCBTQuestion() {
  const s = soalList[currentIdx];
  if (!s) return;

  document.getElementById("cbtQuestionNum").innerText = `Soal ${currentIdx + 1} dari ${soalList.length} (${s.tipe || "PG"})`;
  const qBox = document.getElementById("cbtQuestionText");
  qBox.innerHTML = escapeHtml(s.pertanyaan).replace(/\n/g, "<br>");
  renderMathInElementSafe(qBox);

  const ansBox = document.getElementById("cbtAnswerArea");
  const curAns = answers[s.id];

  if (s.tipe === "PG" || s.tipe === "BENAR_SALAH") {
    const opsi = s.opsi && s.opsi.length ? s.opsi : ["Benar", "Salah"];
    ansBox.innerHTML = opsi
      .map((opt, idx) => {
        const letter = String.fromCharCode(65 + idx);
        const checked = curAns === letter ? "checked" : "";
        return `<label class="flex items-start gap-3 p-3.5 rounded-xl border ${checked ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:bg-slate-50"} cursor-pointer transition">
          <input type="radio" name="cbtOpt" value="${letter}" ${checked} onchange="setCBTAnswer('${s.id}', '${letter}')" class="mt-0.5 text-blue-600">
          <span class="text-sm text-slate-800 math-target"><b>${letter}.</b> ${escapeHtml(opt)}</span>
        </label>`;
      })
      .join("");
  } else if (s.tipe === "PGK" || s.tipe === "PGK_MCMA") {
    const arr = Array.isArray(curAns) ? curAns : [];
    ansBox.innerHTML =
      `<p class="text-xs text-blue-700 font-semibold mb-2">Pilih satu atau lebih jawaban yang benar:</p>` +
      (s.opsi || [])
        .map((opt, idx) => {
          const letter = String.fromCharCode(65 + idx);
          const checked = arr.includes(letter) ? "checked" : "";
          return `<label class="flex items-start gap-3 p-3.5 rounded-xl border ${checked ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:bg-slate-50"} cursor-pointer transition">
            <input type="checkbox" value="${letter}" ${checked} onchange="toggleCBTPGK('${s.id}', '${letter}')" class="mt-0.5 text-blue-600 rounded">
            <span class="text-sm text-slate-800 math-target"><b>${letter}.</b> ${escapeHtml(opt)}</span>
          </label>`;
        })
        .join("");
  } else if (s.tipe === "MENJODOHKAN" && Array.isArray(s.pasangan)) {
    const mapAns = curAns && typeof curAns === "object" ? curAns : {};
    const kananList = [...s.pasangan.map(p => p.kanan)].sort();
    ansBox.innerHTML =
      `<p class="text-xs text-blue-700 font-semibold mb-2">Pasangkan setiap pernyataan dengan jawaban yang sesuai:</p>` +
      s.pasangan
        .map((p, idx) => {
          const selected = mapAns[idx] || "";
          return `<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-white">
            <span class="text-sm text-slate-800 font-medium">${escapeHtml(p.kiri)}</span>
            <select onchange="setCBTMatch('${s.id}', ${idx}, this.value)" class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50/50">
              <option value="">-- Pilih Pasangan --</option>
              ${kananList.map(k => `<option value="${escapeHtml(k)}" ${selected === k ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}
            </select>
          </div>`;
        })
        .join("");
  } else if (s.tipe === "MENGURUTKAN" && Array.isArray(s.urutan)) {
    const arr = Array.isArray(curAns) ? curAns : [...s.urutan];
    ansBox.innerHTML =
      `<p class="text-xs text-blue-700 font-semibold mb-2">Susun item di bawah ini menjadi urutan yang benar menggunakan tombol panah:</p>` +
      arr
        .map(
          (item, idx) => `<div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white">
            <div class="flex items-center gap-2.5">
              <span class="w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">${idx + 1}</span>
              <span class="text-sm text-slate-800 font-medium">${escapeHtml(item)}</span>
            </div>
            <div class="flex gap-1">
              <button onclick="moveCBTOrder('${s.id}', ${idx}, -1)" ${idx === 0 ? "disabled" : ""} class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-xs font-bold disabled:opacity-30">&uarr;</button>
              <button onclick="moveCBTOrder('${s.id}', ${idx}, 1)" ${idx === arr.length - 1 ? "disabled" : ""} class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-xs font-bold disabled:opacity-30">&darr;</button>
            </div>
          </div>`
        )
        .join("");
  } else {
    ansBox.innerHTML = `<textarea rows="3" oninput="setCBTAnswer('${s.id}', this.value)" placeholder="Ketik jawaban Anda di sini..." class="w-full rounded-xl border border-slate-300 p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none">${escapeHtml(curAns || "")}</textarea>`;
  }

  renderMathInElementSafe(ansBox);
  document.getElementById("cbtBtnPrev").disabled = currentIdx === 0;
  document.getElementById("cbtBtnNext").classList.toggle("hidden", currentIdx === soalList.length - 1);
  document.getElementById("cbtBtnFinish").classList.toggle("hidden", currentIdx !== soalList.length - 1);
}

export function setCBTAnswer(soalId, val) {
  answers[soalId] = val;
  saveCBTLocal();
  renderCBTNav();
}

export function setCBTMatch(soalId, idx, val) {
  const obj = answers[soalId] && typeof answers[soalId] === "object" ? { ...answers[soalId] } : {};
  obj[idx] = val;
  answers[soalId] = obj;
  saveCBTLocal();
  renderCBTNav();
}

export function moveCBTOrder(soalId, idx, dir) {
  const arr = Array.isArray(answers[soalId]) ? [...answers[soalId]] : [];
  const target = idx + dir;
  if (target < 0 || target >= arr.length) return;
  [arr[idx], arr[target]] = [arr[target], arr[idx]];
  answers[soalId] = arr;
  saveCBTLocal();
  renderCBTQuestion();
  renderCBTNav();
}

export function toggleCBTPGK(soalId, letter) {
  const arr = Array.isArray(answers[soalId]) ? [...answers[soalId]] : [];
  const idx = arr.indexOf(letter);
  if (idx >= 0) arr.splice(idx, 1);
  else arr.push(letter);
  answers[soalId] = arr.sort();
  saveCBTLocal();
  renderCBTNav();
}

export function toggleCBTRagu() {
  const s = soalList[currentIdx];
  if (!s) return;
  raguMap[s.id] = !raguMap[s.id];
  saveCBTLocal();
  renderCBTNav();
}

export function jumpCBT(idx) {
  currentIdx = idx;
  renderCBTNav();
  renderCBTQuestion();
}

export function prevCBT() {
  if (currentIdx > 0) jumpCBT(currentIdx - 1);
}

export function nextCBT() {
  if (currentIdx < soalList.length - 1) jumpCBT(currentIdx + 1);
}

export async function submitCBT(auto = false) {
  if (!auto) {
    const answeredCount = soalList.filter(s => isSoalAnswered(s)).length;
    const summaryEl = document.getElementById("confirmCBTSummary");
    if (summaryEl) {
      summaryEl.innerText = `Anda telah menjawab ${answeredCount} dari ${soalList.length} soal. Setelah dikirim, jawaban tidak dapat diubah lagi.`;
    }
    openModal("modalConfirmCBT");
    return;
  }
  await executeSubmitCBT();
}

export async function confirmAndSubmitCBT() {
  closeModal("modalConfirmCBT");
  await executeSubmitCBT();
}

async function executeSubmitCBT() {
  stopCBTTimer();
  const user = getCurrentUser();
  const school = getCurrentSchool();

  let benar = 0;
  let gradable = 0;
  let hasEssay = false;

  soalList.forEach(s => {
    const ans = answers[s.id];
    if (s.tipe === "ESSAY") {
      hasEssay = true;
    } else if (s.tipe === "PG" || s.tipe === "BENAR_SALAH" || s.tipe === "ISIAN") {
      gradable++;
      if (String(ans || "").trim().toUpperCase() === String(s.kunci || "").trim().toUpperCase()) {
        benar++;
      }
    } else if (s.tipe === "PGK" || s.tipe === "PGK_MCMA") {
      gradable++;
      const a = Array.isArray(ans) ? [...ans].sort().join(",") : "";
      const k = Array.isArray(s.kunci) ? [...s.kunci].sort().join(",") : String(s.kunci || "");
      if (a && a === k) benar++;
    } else if (s.tipe === "MENJODOHKAN" && Array.isArray(s.pasangan)) {
      gradable++;
      const obj = ans && typeof ans === "object" ? ans : {};
      if (s.pasangan.every((p, idx) => obj[idx] === p.kanan)) benar++;
    } else if (s.tipe === "MENGURUTKAN" && Array.isArray(s.urutan)) {
      gradable++;
      const arr = Array.isArray(ans) ? ans : [];
      if (arr.length === s.urutan.length && s.urutan.every((val, idx) => arr[idx] === val)) benar++;
    }
  });

  const skor = gradable > 0 ? Math.round((benar / gradable) * 100) : 0;

  showLoading("Menyimpan hasil ujian...");
  try {
    await fsSetDoc("nilai_ujian", `${user.uid}_${activeUjian.id}`, {
      school_id: school.school_id,
      ujian_id: activeUjian.id,
      ujian_judul: activeUjian.judul,
      mapel: activeUjian.mapel,
      tingkat: String(user.tingkat),
      rombel: user.rombel || "",
      siswa_uid: user.uid,
      nisn: user.nisn || "",
      siswa_nama: user.nama,
      skor,
      has_essay: hasEssay,
      jawaban: answers,
      submitted_at: new Date().toISOString()
    });

    const newStars = Number(user.total_bintang || 0) + (skor >= 75 ? 3 : 1);
    await fsUpdateDoc("users", user.uid, { total_bintang: newStars });
    user.total_bintang = newStars;

    localStorage.removeItem(getStorageKey(activeUjian.id));
    hideLoading();
    showToast(
      hasEssay
        ? `Ujian selesai! Nilai sementara (non-essay): ${skor}. Guru akan mengoreksi jawaban essay.`
        : `Ujian selesai! Nilai Anda: ${skor}`,
      "success"
    );
    await window.loadSiswaDashboard();
  } catch (err) {
    hideLoading();
    showToast("Gagal mengirim jawaban: " + err.message, "error");
  }
}

Object.assign(window, {
  stopCBTTimer,
  startCBT,
  setCBTAnswer,
  setCBTMatch,
  moveCBTOrder,
  toggleCBTPGK,
  toggleCBTRagu,
  jumpCBT,
  prevCBT,
  nextCBT,
  submitCBT,
  confirmAndSubmitCBT
});
