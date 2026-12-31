// Pembuat efek suara: resep (beberapa angka) -> sampel mono. Tanpa DOM, hasilnya sama untuk resep yang sama.
export const LAJU = 48000; // laju asli Opus
const PUNCAK = 10 ** (-2 / 20); // sedikit di bawah -1 dB, karena pemampatan bisa menaikkan puncak

// panjang: [terpendek, terpanjang, bawaan] detik. acak: rentang geseran yang dipilih tombol Acak.
export const MACAM = {
  tombol: { nama: 'Tombol menu', hz: 660, panjang: [0.03, 0.3, 0.09], acak: { nada: [-7, 9], panjang: [0.05, 0.16], gerak: [-25, 35], kasar: [0, 25] } },
  koin: { nama: 'Koin', hz: 988, panjang: [0.1, 0.8, 0.4], acak: { nada: [-5, 7], panjang: [0.25, 0.55], gerak: [0, 10], kasar: [0, 30] } },
  penguat: { nama: 'Penguat', hz: 392, panjang: [0.2, 1.5, 0.7], acak: { nada: [-5, 7], panjang: [0.45, 1], gerak: [10, 60], kasar: [0, 35] } },
  buruk: { nama: 'Efek buruk', hz: 330, panjang: [0.2, 1.5, 0.7], acak: { nada: [-7, 5], panjang: [0.45, 1], gerak: [-70, -20], kasar: [15, 60] } },
  warp: { nama: 'Warp', hz: 220, panjang: [0.3, 2, 0.9], acak: { nada: [-7, 9], panjang: [0.6, 1.4], gerak: [-80, 80], kasar: [0, 40] } },
  lonceng: { nama: 'Lonceng kecil', hz: 1320, panjang: [0.3, 2.5, 1.2], acak: { nada: [-5, 9], panjang: [0.8, 1.8], gerak: [0, 0], kasar: [0, 20] } },
  pukulan: { nama: 'Pukulan', hz: 150, panjang: [0.05, 0.6, 0.2], acak: { nada: [-7, 7], panjang: [0.12, 0.32], gerak: [-70, -30], kasar: [35, 90] } },
  salah: { nama: 'Salah', hz: 160, panjang: [0.1, 0.8, 0.3], acak: { nada: [-5, 7], panjang: [0.2, 0.45], gerak: [-20, 0], kasar: [10, 50] } },
};
export const NADA = [-24, 24];
export const GERAK = [-100, 100];
export const KASAR = [0, 100];

const jepit = (x, [a, b]) => Math.min(b, Math.max(a, x));
const bulat = (x) => Math.round(x * 100) / 100;

export const resepBawaan = (macam) => ({
  v: 1, macam, acak: 1, nada: 0, panjang: MACAM[macam].panjang[2],
  gerak: Math.round((MACAM[macam].acak.gerak[0] + MACAM[macam].acak.gerak[1]) / 2),
  kasar: MACAM[macam].acak.kasar[0],
});

// Deret acak yang bisa diulang (mulberry32).
function deret(benih) {
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function resepAcak(macam, benih) {
  const r = deret(benih);
  const pilih = ([a, b]) => a + r() * (b - a);
  const m = MACAM[macam].acak;
  return {
    v: 1, macam, acak: benih >>> 0, nada: Math.round(pilih(m.nada)), panjang: bulat(pilih(m.panjang)),
    gerak: Math.round(pilih(m.gerak)), kasar: Math.round(pilih(m.kasar)),
  };
}

const sinus = (f) => Math.sin(2 * Math.PI * f);
const kotak = (f) => (f % 1 < 0.5 ? 1 : -1);
const segitiga = (f) => 1 - 4 * Math.abs((f % 1) - 0.5);
const gergaji = (f) => 2 * (f % 1) - 1;
const redam = (t, laju) => Math.exp(-t * laju);

// Tiap pembangun mengembalikan fungsi (t, x, fase, derau) -> sampel. x = t/panjang, fase = putaran nada dasar.
const PEMBANGUN = {
  tombol: (r) => {
    const bentuk = r() < 0.5 ? sinus : segitiga;
    return { bunyi: (t, x, fase) => bentuk(fase) * redam(x, 5) };
  },
  koin: (r) => {
    const loncat = [1.25, 4 / 3, 1.5, 2][Math.floor(r() * 4)];
    const saat = 0.15 + r() * 0.12;
    return {
      nada: (x) => (x < saat ? 1 : loncat),
      bunyi: (t, x, fase) => (0.6 * segitiga(fase) + 0.4 * kotak(fase)) * (x < saat ? 0.8 : redam(x - saat, 4.5)),
    };
  },
  penguat: (r) => {
    const tangga = r() < 0.5 ? [0, 4, 7, 12, 16] : [0, 3, 7, 10, 12, 15];
    const getar = 5 + r() * 8;
    return {
      nada: (x, t) => 2 ** (tangga[Math.min(tangga.length - 1, Math.floor(x * 1.25 * tangga.length))] / 12) * (1 + 0.012 * sinus(getar * t)),
      bunyi: (t, x, fase) => (0.7 * segitiga(fase) + 0.3 * kotak(fase)) * (x < 0.75 ? 1 : (1 - x) * 4),
    };
  },
  buruk: (r) => {
    const goyang = 7 + r() * 9;
    const sumbang = 1.03 + r() * 0.04;
    return {
      nada: (x, t) => 1 + 0.07 * sinus(goyang * t),
      bunyi: (t, x, fase) => 0.5 * (gergaji(fase) + gergaji(fase * sumbang)) * (0.65 + 0.35 * sinus(goyang * 0.7 * t)) * (1 - x),
    };
  },
  warp: (r) => {
    const putar = 9 + r() * 22;
    const dalam = 0.2 + r() * 0.4;
    return {
      nada: (x, t) => 1 + dalam * sinus(putar * t),
      bunyi: (t, x, fase) => (0.75 * sinus(fase) + 0.25 * gergaji(fase * 0.5)) * Math.sin(Math.PI * Math.min(1, x * 0.92 + 0.04)),
    };
  },
  lonceng: (r) => {
    const bagian = [[1, 1, 4], [2.76, 0.55, 6], [5.4, 0.3, 9], [8.93, 0.15, 13]].map(([f, a, d]) => [f * (0.98 + r() * 0.04), a, d]);
    return { bunyi: (t, x, fase) => bagian.reduce((s, [f, a, d]) => s + a * sinus(fase * f) * redam(x, d), 0) };
  },
  pukulan: (r) => {
    const halus = 0.04 + r() * 0.14; // makin kecil, makin gelap
    let y = 0;
    return {
      nada: (x) => 1 + 1.5 * redam(x, 18),
      bunyi: (t, x, fase, derau) => {
        y += halus * (derau - y);
        return sinus(fase) * redam(x, 6) + 2.2 * y * redam(x, 11);
      },
    };
  },
  salah: (r) => {
    const sumbang = 1.04 + r() * 0.08;
    return {
      bunyi: (t, x, fase) => (x > 0.42 && x < 0.52 ? 0 : 0.5 * (kotak(fase) + kotak(fase * sumbang))) * (x < 0.9 ? 1 : (1 - x) * 10),
    };
  },
};

// Resep yang tidak dikenal (misalnya dari versi lain) menghasilkan null.
export function buatSampel(resep) {
  const m = MACAM[resep?.macam];
  if (!m) return null;
  const panjang = jepit(Number(resep.panjang) || m.panjang[2], m.panjang);
  const nada = jepit(Number(resep.nada) || 0, NADA);
  const gerak = jepit(Number(resep.gerak) || 0, GERAK);
  const kasar = jepit(Number(resep.kasar) || 0, KASAR) / 100;
  const benih = (Number(resep.acak) || 0) >>> 0;
  const r = deret(benih ^ 0x5F3759DF);
  const d = deret(benih ^ 0x2545F491);
  const { bunyi, nada: lagu = () => 1 } = PEMBANGUN[resep.macam](r);
  const n = Math.round(panjang * LAJU);
  const hasil = new Float32Array(n);
  const dasar = m.hz * 2 ** (nada / 12);
  let fase = 0;
  let tahan = 0;
  for (let i = 0; i < n; i++) {
    const t = i / LAJU;
    const x = i / n;
    fase += Math.min(12000, dasar * lagu(x, t) * 2 ** ((gerak / 100) * 2 * x)) / LAJU;
    const derau = d() * 2 - 1;
    let s = bunyi(t, x, fase, derau);
    // Kekasaran: sampel ditahan, didorong sampai pecah, dan ditambah derau.
    if (i % (1 + Math.round(kasar * 7)) === 0) tahan = s + derau * kasar * 0.35 * Math.min(1, Math.abs(s) * 2);
    s = Math.tanh(tahan * (1 + kasar * 3));
    hasil[i] = s;
  }
  // Tepi dipudarkan supaya tidak berbunyi "klik", lalu puncak disamakan.
  const masuk = Math.min(96, n >> 1);
  const keluar = Math.min(480, n >> 1);
  for (let i = 0; i < masuk; i++) hasil[i] *= i / masuk;
  for (let i = 0; i < keluar; i++) hasil[n - 1 - i] *= i / keluar;
  let puncak = 0;
  for (const s of hasil) puncak = Math.max(puncak, Math.abs(s));
  if (puncak > 0) for (let i = 0; i < n; i++) hasil[i] *= PUNCAK / puncak;
  return hasil;
}
