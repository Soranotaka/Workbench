// Daftar aset: urutan "berikutnya", hitungan sisa, pengelompokan, tambah, dan catatan dari Susun.
// Tanpa DOM supaya bisa diuji di Node. Skema data.assets tidak berubah.
import { JENIS_ASET, kosong } from './model.js';
import { EKSPRESI, ARAH, POSE, WALK, TERKUNCI, idAset, cariKartuPrompt, walkBawaan } from './prompt.js';
import { BAWAAN_ATURAN, aturanGame } from './aturan.js';

export const NAMA_STATUS = {
  belum_dibuat: 'Belum dibuat', prompt_siap: 'Prompt siap', menunggu_persetujuan: 'Menunggu persetujuan',
  perlu_revisi: 'Perlu revisi', disetujui: 'Disetujui', terpasang: 'Terpasang',
};
export const NAMA_KEBUTUHAN = { diperlukan: 'Diperlukan', tidak: 'Tidak diperlukan', belum_ditentukan: 'Belum ditentukan' };
export const NAMA_JENIS = {
  portrait: 'Potret', walk: 'Jalan', idle: 'Diam', combat: 'Tempur', skill: 'Jurus', reference: 'Acuan', other: 'Lainnya',
};
export const statusAset = (a) => (kosong(a.status) ? 'belum_dibuat' : a.status);
export const kebutuhanAset = (a) => (kosong(a.need) ? 'belum_ditentukan' : a.need);
export const selesai = (a) => TERKUNCI.includes(a.status);
const DIKERJAKAN = ['belum_dibuat', 'prompt_siap', 'perlu_revisi'];
export const perluDibuat = (a) => a.need === 'diperlukan' && DIKERJAKAN.includes(statusAset(a));
const tersisa = (a) => a.need === 'diperlukan' && !selesai(a);

// Kode pekerjaan di awal catatan, bawaannya PT-A01 sampai PT-D27. Awalan dan huruf terakhir diatur per game.
export function bacaKode(catatan, atur = BAWAAN_ATURAN.kode) {
  const teks = String(catatan ?? '');
  const awalan = atur.awalan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = teks.match(new RegExp(`^\\s*${awalan}([A-${atur.akhir}])(\\d+)`, 'i'));
  if (!m) return { kode: '', huruf: '', nomor: 0, sisa: teks.trim() };
  const huruf = m[1].toUpperCase();
  return { kode: `${atur.awalan}${huruf}${m[2]}`, huruf, nomor: Number(m[2]), sisa: teks.slice(m[0].length).replace(/^[\s:;.,|·–—-]+/, '').trim() };
}

const petaPemilik = (data) => new Map([
  ...data.characters.map((c) => [c.id, { kartu: c, objek: false }]),
  ...data.objects.map((o) => [o.id, { kartu: o, objek: true }]),
]);

// Aset beserta keterangan pemiliknya. Pemilik yang sudah tidak ada tetap tampil memakai ID-nya.
export function rincian(data) {
  const peta = petaPemilik(data);
  const atur = aturanGame(data);
  // Urutan kelompok game ini; "dunia nyata" selalu paling belakang bersama objek.
  const urutan = atur.kelompok.map((k) => k[0]).filter((k) => k !== 'dunia_nyata');
  return data.assets.map((aset) => {
    const { kartu, objek } = peta.get(aset.ownerId) ?? { kartu: {}, objek: false };
    const k = urutan.indexOf(kartu.group);
    return {
      aset,
      nama: kartu.displayName || kartu.name || aset.ownerId,
      namaLain: kartu.name ?? '',
      penampilan: (kartu.appearances ?? []).find((p) => p.key === aset.appearance)?.name ?? '',
      zona: (objek ? kartu.zone : kartu.debutZone) ?? null,
      kelompok: objek || k < 0 ? urutan.length : k,
      ...bacaKode(aset.notes, atur.kode),
    };
  });
}

const banding = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'id', { numeric: true });
const bandingZona = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b);
const bandingPemilik = (a, b) => bandingZona(a.zona, b.zona) || a.kelompok - b.kelompok || banding(a.nama, b.nama)
  || banding(a.aset.ownerId, b.aset.ownerId);
const bandingDalam = (a, b) => banding(a.aset.appearance, b.aset.appearance)
  || JENIS_ASET.indexOf(a.aset.kind) - JENIS_ASET.indexOf(b.aset.kind) || banding(a.aset.variant, b.aset.variant);

export function berikutnya(data) {
  return rincian(data).filter((r) => perluDibuat(r.aset)).sort((a, b) => {
    if (!a.kode !== !b.kode) return a.kode ? -1 : 1;
    return (a.kode ? banding(a.huruf, b.huruf) || a.nomor - b.nomor : 0) || bandingPemilik(a, b) || bandingDalam(a, b);
  });
}

export const namaZona = (atur) => (z) => (z === null ? `Tanpa ${atur.zona.nama.toLowerCase()}` : `${atur.zona.nama} ${z}`);

// Yang belum selesai, per zona, jenis, dan huruf kode. Tiap daftar: [[label, jumlah]].
export function hitungSisa(data) {
  const semua = rincian(data).filter((r) => tersisa(r.aset));
  const hitung = (ambil, urut, label) => {
    const n = new Map();
    for (const r of semua) n.set(ambil(r), (n.get(ambil(r)) ?? 0) + 1);
    return [...n].sort(([a], [b]) => urut(a, b)).map(([k, v]) => [label(k), v]);
  };
  const akhirKosong = (a, b) => (!a !== !b ? (a ? -1 : 1) : banding(a, b));
  return {
    total: semua.length,
    zona: hitung((r) => r.zona, bandingZona, namaZona(aturanGame(data))),
    jenis: hitung((r) => r.aset.kind ?? '', (a, b) => JENIS_ASET.indexOf(a) - JENIS_ASET.indexOf(b), (k) => NAMA_JENIS[k] ?? 'Tanpa jenis'),
    huruf: hitung((r) => r.huruf, akhirKosong, (h) => (h ? `Kode ${h}` : 'Tanpa kode')),
  };
}

// saringan: { status, jenis, zona (teks; "-" = tanpa zona), cari }. Hasil: kelompok per pemilik dan penampilan.
export function kelompokAset(data, { status = '', jenis = '', zona = '', cari = '' } = {}) {
  const q = cari.trim().toLowerCase();
  const cocok = rincian(data).filter((r) => (!status || statusAset(r.aset) === status)
    && (!jenis || r.aset.kind === jenis)
    && (!zona || String(r.zona ?? '-') === zona)
    && (!q || [r.nama, r.namaLain, r.aset.ownerId, r.kode].some((v) => String(v).toLowerCase().includes(q))))
    .sort((a, b) => bandingPemilik(a, b) || bandingDalam(a, b));
  const hasil = new Map();
  for (const r of cocok) {
    const kunci = `${r.aset.ownerId}:${r.aset.appearance}`;
    if (!hasil.has(kunci)) hasil.set(kunci, { kunci, nama: r.nama, appearance: r.aset.appearance, penampilan: r.penampilan, isi: [] });
    hasil.get(kunci).isi.push(r);
  }
  return [...hasil.values()];
}

// ---------- Tambah ----------
export function variantSaran(jenis, objek) {
  const pose = POSE.flatMap(([, isi]) => isi.map(([v]) => v)).filter((v) => v !== 'bebas');
  return {
    portrait: Object.keys(EKSPRESI), walk: Object.keys(ARAH), idle: Object.keys(ARAH),
    combat: objek ? ['dasar', 'bos'] : pose, skill: ['jurus', 'jurus_bos'],
    reference: objek ? ['badan'] : ['wajah', 'badan'], other: ['latar', 'ubin', 'prop', 'faceless'],
  }[jenis] ?? [];
}

export const cariAset = (data, ownerId, a) => data.assets.find((x) => x.id === idAset(ownerId, a)
  || (x.ownerId === ownerId && x.appearance === a.appearance && x.kind === a.kind && x.variant === a.variant));

// Aset baru, atau null bila sudah ada (tidak boleh ganda).
export function tambahAset(data, ownerId, { appearance, kind, variant }) {
  const isi = { appearance, kind, variant };
  if (cariAset(data, ownerId, isi)) return null;
  const baru = { id: idAset(ownerId, isi), ownerId, ...isi, need: 'diperlukan', status: 'belum_dibuat', fileName: '', notes: '' };
  data.assets.push(baru);
  return baru;
}

// ---------- Dari Susun ----------
// Aset mana yang diwakili satu lembar jalan. arah: arah yang lengkap; dibalik: arah hasil cermin.
export function asetLembar(data, ownerId, appearance, arah, dibalik = []) {
  const jalan = data.assets.filter((a) => a.ownerId === ownerId && a.appearance === appearance && a.kind === 'walk');
  // Data yang mencatat satu aset untuk seluruh lembar (variant bukan arah).
  const lembar = jalan.filter((a) => !Object.hasOwn(ARAH, a.variant));
  if (lembar.length === 1) return [{ appearance, kind: 'walk', variant: lembar[0].variant }];
  return arah.filter((v) => !dibalik.includes(v) || jalan.some((a) => a.variant === v))
    .map((variant) => ({ appearance, kind: 'walk', variant }));
}

// Catat sebagai menunggu persetujuan. Yang disetujui/terpasang hanya diubah bila paksa.
export function catatMenunggu(data, ownerId, daftar, fileName, paksa = false) {
  for (const a of daftar) {
    const ada = cariAset(data, ownerId, a);
    if (ada && selesai(ada) && !paksa) continue;
    Object.assign(ada ?? tambahAset(data, ownerId, a), { status: 'menunggu_persetujuan', fileName });
  }
}

// ---------- Buat prompt ----------
// Pilihan tab Prompt untuk satu aset, sejauh preset mendukung. preset '' = biar tab Prompt memilih.
export function pilihanPrompt(data, aset, jalan = {}) {
  const temu = cariKartuPrompt(data, aset.ownerId);
  if (!temu) return null;
  const { kartu, objek } = temu;
  const { kind, variant } = aset;
  const hasil = { id: aset.ownerId, appearance: objek ? '' : aset.appearance, preset: '', senjata: null };
  if (objek) {
    if (kartu.type !== 'monster') hasil.preset = kartu.type;
    else if (kind === 'reference') hasil.preset = 'monster_acuan';
    else if (kind === 'combat') hasil.preset = variant === 'bos' ? 'bos_tempur' : 'monster_dasar';
    else if (kind === 'skill') hasil.preset = variant === 'jurus_bos' ? 'bos_jurus' : 'monster_jurus';
    return hasil;
  }
  const arah = () => {
    if (!Object.hasOwn(ARAH, variant)) return;
    hasil.arah = variant;
    if (variant === 'kiri') hasil.cermin = false;
  };
  if (kind === 'portrait') {
    hasil.preset = 'potret';
    if (Object.hasOwn(EKSPRESI, variant)) hasil.ekspresi = variant;
  } else if (kind === 'walk') {
    hasil.preset = WALK.includes(variant) ? variant : jalan[aset.ownerId] ?? walkBawaan(kartu);
    arah();
  } else if (kind === 'idle') {
    hasil.preset = 'diam';
    arah();
  } else if (kind === 'combat') {
    hasil.preset = 'tempur';
    const pose = String(variant).startsWith('bebas_') ? 'bebas' : variant;
    if (POSE.some(([, isi]) => isi.some(([v]) => v === pose))) hasil.pose = pose;
  } else if (kind === 'reference' && (variant === 'wajah' || variant === 'badan')) hasil.preset = variant;
  return hasil;
}
