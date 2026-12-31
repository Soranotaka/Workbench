// Keadaan aplikasi di memori + penyimpanan otomatis.
import * as db from './db.js';
import { dataKosong, migrasi, salin } from './model.js';

export const store = { data: dataKosong(), meta: { rev: 0, changes: 0, lastBackupAt: null, since: null }, adaSebelum: false };

const pendengar = { status: new Set(), muatUlang: new Set() };
export const padaStatus = (f) => { pendengar.status.add(f); return () => pendengar.status.delete(f); };
export const padaMuatUlang = (f) => pendengar.muatUlang.add(f);
const kabari = (s) => pendengar.status.forEach((f) => f(s));

export async function muat() {
  const [data, meta, sebelum] = await db.ambil('data', 'meta', 'sebelum');
  store.data = data ? migrasi(data) : dataKosong();
  store.meta = meta ?? { rev: 0, changes: 0, lastBackupAt: null, since: null };
  store.adaSebelum = !!sebelum;
}

let antre = Promise.resolve();
let menunggu = false;
let gagalTulis = false; // simpanan terakhir tidak sampai ke HP

async function tulisSekarang(tambahan) {
  const rev = store.meta.rev;
  await db.tulis(rev, () => {
    store.meta.rev = rev + 1;
    return { data: store.data, meta: store.meta, ...tambahan };
  }).catch((e) => {
    store.meta.rev = rev;
    throw e;
  });
  gagalTulis = false;
}

async function gagalSimpan(e) {
  if (e.bentrok) {
    await muat();
    pendengar.muatUlang.forEach((f) => f('Data diubah di tab lain, jadi dimuat ulang. Perubahan terakhir di sini tidak disimpan.'));
  } else {
    console.warn('Gagal menyimpan', e);
    gagalTulis = true;
    kabari('gagal');
  }
}

// Langsung menulis tanpa jeda. Ketikan yang datang saat menulis digabung ke tulisan berikutnya.
export function simpan() {
  kabari('menyimpan');
  if (menunggu) return antre;
  menunggu = true;
  antre = antre.then(async () => {
    menunggu = false;
    try {
      await tulisSekarang();
      if (!menunggu) kabari('tersimpan');
    } catch (e) {
      await gagalSimpan(e);
    }
  });
  return antre;
}

// Menunggu semua simpanan data. false bila yang terakhir gagal.
export async function tungguSimpan() {
  await antre;
  return !gagalTulis;
}

export function catatPerubahan() {
  store.meta.changes++;
  store.meta.since ??= Date.now();
}

export function ubah() {
  catatPerubahan();
  return simpan();
}

// Ganti seluruh data, sambil menyimpan salinan lama dalam satu transaksi.
export function pulihkan(dataBaru) {
  const tugas = antre.then(async () => {
    const lama = store.data;
    const metaLama = { ...store.meta };
    store.data = dataBaru;
    catatPerubahan();
    try {
      await tulisSekarang({ sebelum: salin(lama) });
      store.adaSebelum = true;
    } catch (e) {
      store.data = lama;
      store.meta = metaLama;
      throw e;
    }
  });
  antre = tugas.catch(() => {});
  return tugas;
}

export async function ambilSebelum() {
  const [s] = await db.ambil('sebelum');
  return s ? migrasi(s) : null;
}

export async function segarkanBilaBerubah() {
  await antre;
  const [meta] = await db.ambil('meta');
  if ((meta?.rev ?? 0) === store.meta.rev) return false;
  await muat();
  return true;
}
