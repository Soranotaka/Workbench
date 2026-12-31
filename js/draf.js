// Draf Susun: satu draf aktif di IndexedDB, terpisah dari data utama. Juga membaca gambar sumber.
// Draf: { id, appearance, n, arah, cermin, tajam, bersihkan, bentukGame, sumber: [...], frame: { bawah, kiri, kanan, atas } }
//   sumber: { id, arah, w, h, baris: [{ y0, y1, garis, jumlah }], kepala, skala, latar, tepi, ganti, mini }
//   (draf lama: jumlah dan garis langsung di sumber, tanpa baris, y0, y1, dan bersihkan)
//   frame:  { id, s (id sumber), x0, x1, y0, y1, ukur, balik, dx, dy, skala }
import * as db from './db.js';
import { salin } from './model.js';
import { analisis, bersihkan, BARIS } from './sprite.js';
import { FORMAT } from './format.js';

const KUNCI = 'susun';
const kunciGambar = (id) => `${KUNCI}:${id}`;
const SISI_MAKS = 2048;
const SISI_MINI = 480;

export const drafBaru = (id, appearance, n) => ({
  id, appearance, n, arah: 'kanan', cermin: true, tajam: false, bersihkan: true, bentukGame: false,
  sumber: [], frame: Object.fromEntries(BARIS.map((a) => [a, []])),
});

export async function muatDraf(kunci = KUNCI) {
  await antre;
  return (await db.ambil(kunci))[0] ?? null;
}

let antre = Promise.resolve();
export const tungguDraf = () => antre;
// baru: { idSumber: Blob }, buang: [idSumber]. Ditulis bersama drafnya, semua atau tidak sama sekali.
// draf null = kunci dihapus.
export function simpanDraf(draf, { baru = {}, buang = [] } = {}, kunci = KUNCI) {
  const isi = { [kunci]: draf ? salin(draf) : undefined };
  for (const [id, blob] of Object.entries(baru)) isi[kunciGambar(id)] = blob;
  for (const id of buang) {
    isi[kunciGambar(id)] = undefined;
    piksel.delete(id);
    piksel.delete(id + BERSIH);
  }
  const tugas = antre.then(() => db.tulisLepas(isi));
  antre = tugas.catch(() => {});
  return tugas;
}

// ---------- Lembar tempur ----------
// Satu draf per jenis, pemilik, dan penampilan. Isinya dijelaskan di tempur.js.
export const kunciTempur = (jenis, id, appearance) => `tempur:${jenis}:${id}:${appearance}`;

// ID kartu diganti: draf tempurnya ikut pindah.
export function pindahDrafTempur(lama, baru, penampilan) {
  const kunci = Object.keys(FORMAT).flatMap((j) => penampilan.map((p) => [kunciTempur(j, lama, p), kunciTempur(j, baru, p)]));
  const tugas = antre.then(async () => {
    const isi = await db.ambil(...kunci.map(([k]) => k));
    const pindah = {};
    isi.forEach((d, i) => { if (d) Object.assign(pindah, { [kunci[i][0]]: undefined, [kunci[i][1]]: { ...d, id: baru } }); });
    await db.tulisLepas(pindah);
  });
  antre = tugas.catch(() => {});
  return tugas;
}

// ---------- Piksel sumber ----------
// Paling banyak dua gambar terbuka di memori, sisanya dibaca lagi dari IndexedDB bila perlu.
const BERSIH = ':bersih';
const piksel = new Map();
function ingat(id, gambar) {
  piksel.delete(id);
  piksel.set(id, gambar);
  if (piksel.size > 2) piksel.delete(piksel.keys().next().value);
  return gambar;
}

export async function ambilPiksel(id, bersih = false) {
  if (bersih) return piksel.has(id + BERSIH) ? ingat(id + BERSIH, piksel.get(id + BERSIH)) : ingat(id + BERSIH, bersihkan(await ambilPiksel(id)));
  if (piksel.has(id)) return ingat(id, piksel.get(id));
  await antre;
  const [blob] = await db.ambil(kunciGambar(id));
  if (!blob) throw Object.assign(new Error('Gambar sumber hilang.'), { hilang: id });
  const { kanvas, gambar } = await keKanvas(blob);
  kanvas.width = 0;
  return ingat(id, gambar);
}

async function keKanvas(berkas) {
  const peta = await createImageBitmap(berkas);
  const k = Math.min(1, SISI_MAKS / Math.max(peta.width, peta.height));
  const kanvas = document.createElement('canvas');
  kanvas.width = Math.max(1, Math.round(peta.width * k));
  kanvas.height = Math.max(1, Math.round(peta.height * k));
  const ctx = kanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(peta, 0, 0, kanvas.width, kanvas.height);
  peta.close();
  const { width: w, height: h } = kanvas;
  return { kanvas, gambar: { rgba: ctx.getImageData(0, 0, w, h).data, w, h } };
}

function buatMini(kanvas, sisi) {
  const k = Math.min(1, sisi / Math.max(kanvas.width, kanvas.height));
  const kecil = document.createElement('canvas');
  kecil.width = Math.max(1, Math.round(kanvas.width * k));
  kecil.height = Math.max(1, Math.round(kanvas.height * k));
  kecil.getContext('2d').drawImage(kanvas, 0, 0, kecil.width, kecil.height);
  return kecil.toDataURL('image/png');
}

// Gambar untuk Potret: hanya di memori, tidak disimpan ke draf.
export async function bacaPotret(berkas) {
  const { kanvas, gambar } = await keKanvas(berkas);
  const mini = buatMini(kanvas, 1024);
  kanvas.width = 0;
  return { gambar, mini };
}

// Berkas dari galeri -> piksel yang sudah dikecilkan, PNG-nya, dan gambar mini untuk layar.
export async function bacaSumber(berkas) {
  const { kanvas, gambar } = await keKanvas(berkas);
  const { w, h } = gambar;
  const blob = await new Promise((ok, gagal) => kanvas.toBlob((b) => (b ? ok(b) : gagal(new Error('Gambar gagal dibaca.'))), 'image/png'));
  const mini = buatMini(kanvas, SISI_MINI);
  kanvas.width = 0;
  const id = crypto.randomUUID();
  ingat(id, gambar);
  return { id, gambar, blob, mini, hasil: analisis(gambar) };
}
