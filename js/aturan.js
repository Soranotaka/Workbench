// Aturan yang bisa berbeda tiap game. Disimpan di data.settings.aturan, hanya yang berbeda dari bawaan.
// Bawaan = angka Menara Aeterna, jadi data dan backup lama tidak berubah. Tanpa DOM.
import { FORMAT } from './format.js';

export const BAWAAN_ATURAN = {
  // [kunci, nama]. Kunci tersimpan di kartu tokoh, jadi tidak berubah saat namanya diganti.
  kelompok: [['protagonis', 'Protagonis'], ['companion', 'Companion'], ['npc_bernama', 'NPC bernama'],
    ['npc_pengisi', 'NPC pengisi'], ['dunia_nyata', 'Dunia nyata']],
  zona: { nama: 'Zona', tampil: true },
  guild: { nama: 'Guild', tampil: true },
  sel: { tokoh: 128, monster: 96, monsterBos: 128, bos: 256 }, // px
  kb: { ...Object.fromEntries(Object.entries(FORMAT).map(([k, f]) => [k, f.kb])), potret: 120 }, // 1 KB = 1000 byte
  awalan: { tokoh: 'char_', monster: 'mon_' }, // awalan nama berkas
  kode: { awalan: 'PT-', akhir: 'D' }, // kode pekerjaan di catatan aset: PT-A sampai PT-D
};

export const BATAS_ATURAN = { sel: [16, 512], kb: [1, 10000], nama: 30 };
const BAGIAN = ['sel', 'kb', 'awalan', 'kode', 'zona', 'guild'];
const POLA_KUNCI = /^[a-z0-9_]+$/;
const objekBiasa = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const teksPendek = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= BATAS_ATURAN.nama;
const bulat = ([min, maks]) => (v) => Number.isInteger(v) && v >= min && v <= maks;

const SAH = {
  zona: { nama: teksPendek, tampil: (v) => typeof v === 'boolean' },
  guild: { nama: teksPendek, tampil: (v) => typeof v === 'boolean' },
  sel: Object.fromEntries(Object.keys(BAWAAN_ATURAN.sel).map((k) => [k, bulat(BATAS_ATURAN.sel)])),
  kb: Object.fromEntries(Object.keys(BAWAAN_ATURAN.kb).map((k) => [k, bulat(BATAS_ATURAN.kb)])),
  awalan: {
    tokoh: (v) => typeof v === 'string' && /^[a-z0-9_-]{0,16}$/.test(v),
    monster: (v) => typeof v === 'string' && /^[a-z0-9_-]{0,16}$/.test(v),
  },
  kode: {
    awalan: (v) => teksPendek(v) && v === v.trim() && v.length <= 8,
    akhir: (v) => typeof v === 'string' && /^[A-Z]$/.test(v),
  },
};
const LABEL = {
  zona: 'Kolom Zona', guild: 'Kolom Guild', sel: 'Ukuran sel', kb: 'Batas ukuran berkas', awalan: 'Awalan nama berkas', kode: 'Kode pekerjaan',
};

// Aturan yang berlaku: bawaan ditimpa ubahan game ini.
export function aturanGame(data) {
  const ubahan = data?.settings?.aturan ?? {};
  return {
    kelompok: ubahan.kelompok ?? BAWAAN_ATURAN.kelompok,
    ...Object.fromEntries(BAGIAN.map((b) => [b, { ...BAWAAN_ATURAN[b], ...ubahan[b] }])),
  };
}

export const kelompokGame = (data) => Object.fromEntries(aturanGame(data).kelompok);

// Menyimpan aturan lengkap: hanya yang berbeda dari bawaan yang ditulis.
export function aturGame(data, isi) {
  const hasil = {};
  if (JSON.stringify(isi.kelompok) !== JSON.stringify(BAWAAN_ATURAN.kelompok)) hasil.kelompok = isi.kelompok.map((k) => [...k]);
  for (const b of BAGIAN) {
    const beda = Object.entries(isi[b] ?? {}).filter(([k, v]) => v !== BAWAAN_ATURAN[b][k]);
    if (beda.length) hasil[b] = Object.fromEntries(beda);
  }
  if (Object.keys(hasil).length) data.settings.aturan = hasil;
  else delete data.settings.aturan;
}

export function periksaAturan(a) {
  if (a === undefined) return;
  if (!objekBiasa(a)) throw new Error('Bagian aturan game rusak.');
  if (a.kelompok !== undefined) {
    const sah = Array.isArray(a.kelompok) && a.kelompok.every((k) => Array.isArray(k) && k.length === 2
      && typeof k[0] === 'string' && POLA_KUNCI.test(k[0]) && teksPendek(k[1]));
    if (!sah || new Set(a.kelompok.map((k) => k[0])).size !== a.kelompok.length) throw new Error('Daftar kelompok tokoh di aturan game rusak.');
  }
  for (const b of BAGIAN) {
    if (a[b] === undefined) continue;
    if (!objekBiasa(a[b])) throw new Error(`Aturan game: "${LABEL[b]}" rusak.`);
    for (const [k, v] of Object.entries(a[b])) {
      if (Object.hasOwn(SAH[b], k) && !SAH[b][k](v)) throw new Error(`Aturan game: "${LABEL[b]}" berisi nilai yang tidak sah.`);
    }
  }
}

// Lembar tempur, jurus, atau monster menurut aturan game.
export function formatGame(aturan, jenis) {
  const f = FORMAT[jenis];
  const { sel } = aturan;
  const ukuran = jenis.startsWith('bos_') ? [sel.bos] : f.pemilik === 'tokoh' ? [sel.tokoh] : [...new Set([sel.monster, sel.monsterBos])];
  return { ...f, sel: ukuran, kb: aturan.kb[jenis] };
}
