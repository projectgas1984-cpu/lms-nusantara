export const JENJANG_CONFIG = {
  SD: {
    label: "SD / MI",
    tingkat: ["1", "2", "3", "4", "5", "6"],
    contohRombel: "1A, 4B, 6A",
    mapel: [
      { kode: "PAI", nama: "Pendidikan Agama" },
      { kode: "PPKN", nama: "Pendidikan Pancasila" },
      { kode: "BIN", nama: "Bahasa Indonesia" },
      { kode: "MTK", nama: "Matematika" },
      { kode: "IPAS", nama: "IPAS" },
      { kode: "PJOK", nama: "PJOK" },
      { kode: "SBDP", nama: "Seni Budaya" },
      { kode: "BIG", nama: "Bahasa Inggris" }
    ]
  },
  SMP: {
    label: "SMP / MTs",
    tingkat: ["7", "8", "9"],
    contohRombel: "7A, 8B, 9C",
    mapel: [
      { kode: "PAI", nama: "Pendidikan Agama" },
      { kode: "PPKN", nama: "Pendidikan Pancasila" },
      { kode: "BIN", nama: "Bahasa Indonesia" },
      { kode: "MTK", nama: "Matematika" },
      { kode: "IPA", nama: "Ilmu Pengetahuan Alam (IPA)" },
      { kode: "IPS", nama: "Ilmu Pengetahuan Sosial (IPS)" },
      { kode: "BIG", nama: "Bahasa Inggris" },
      { kode: "INF", nama: "Informatika" },
      { kode: "PJOK", nama: "PJOK" },
      { kode: "SBK", nama: "Seni Budaya & Prakarya" }
    ]
  },
  SMA: {
    label: "SMA / MA / SMK",
    tingkat: ["10", "11", "12"],
    contohRombel: "10-A, 11 IPA 1, 12 IPS 2, 11 TKJ",
    mapel: [
      { kode: "PAI", nama: "Pendidikan Agama" },
      { kode: "PPKN", nama: "Pendidikan Pancasila" },
      { kode: "BIN", nama: "Bahasa Indonesia" },
      { kode: "MTK", nama: "Matematika" },
      { kode: "BIG", nama: "Bahasa Inggris" },
      { kode: "SEJ", nama: "Sejarah" },
      { kode: "FIS", nama: "Fisika" },
      { kode: "KIM", nama: "Kimia" },
      { kode: "BIO", nama: "Biologi" },
      { kode: "EKO", nama: "Ekonomi" },
      { kode: "SOS", nama: "Sosiologi" },
      { kode: "GEO", nama: "Geografi" },
      { kode: "INF", nama: "Informatika" },
      { kode: "PJOK", nama: "PJOK" }
    ]
  }
};

export function getTingkatList(jenjang) {
  return (JENJANG_CONFIG[jenjang] || JENJANG_CONFIG.SMP).tingkat;
}

export function getJenjangLabel(jenjang) {
  return (JENJANG_CONFIG[jenjang] || JENJANG_CONFIG.SMP).label;
}
