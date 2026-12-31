// Banyak game dalam satu Workbench: daftar game, game yang sedang dibuka, dan pemilik backup. Tanpa DOM.
// Daftar game disimpan di "wb_main" kunci "daftar_game": [{ id, nama }]. Menulisnya tidak menaikkan "rev".
import * as db from './db.js';
import { POLA_ID, dataKosong, idDariNama, jumlahKartu, jumlahSuara, migrasi, salin } from './model.js';
import { batasSuara } from './suara.js';

export const UTAMA = Object.freeze({ id: 'menara_aeterna', nama: 'Menara Aeterna' });
export const PANJANG_NAMA = 40;
const DB_UTAMA = 'wb_main';
const KUNCI_DAFTAR = 'daftar_game';
const HARI = 24 * 60 * 60 * 1000;

export const namaDb = (id) => (id === UTAMA.id ? DB_UTAMA : `wb_game_${id}`);
export const kunciPrompt = (id) => (id === UTAMA.id ? 'wb_prompt' : `wb_prompt:${id}`);

export function rapikanDaftar(isi) {
  const sah = (Array.isArray(isi) ? isi : []).filter((g) => typeof g?.id === 'string' && POLA_ID.test(g.id)
    && typeof g.nama === 'string' && g.nama.trim() !== '');
  return sah.some((g) => g.id === UTAMA.id) ? sah : [{ ...UTAMA }, ...sah];
}

export const bacaDaftar = async () => rapikanDaftar((await db.ambilDari(DB_UTAMA, KUNCI_DAFTAR))[0]);
const ubahDaftar = (fungsi) => db.ubahDi(DB_UTAMA, KUNCI_DAFTAR, (lama) => fungsi(rapikanDaftar(lama)));

export let aktif = { ...UTAMA };

// Dipanggil sekali saat halaman dimuat. ID yang tidak ada di daftar berarti Menara Aeterna.
export async function bukaGame(idTersimpan) {
  const daftar = await bacaDaftar();
  aktif = { ...(daftar.find((g) => g.id === idTersimpan) ?? daftar.find((g) => g.id === UTAMA.id)) };
  db.tetapkan(namaDb(aktif.id));
  return aktif;
}

// Sesudah kembali dari tab lain: 'hilang', 'nama' (diganti namanya), atau ''.
export async function periksaGame() {
  const g = (await bacaDaftar()).find((x) => x.id === aktif.id);
  if (!g) return 'hilang';
  if (g.nama === aktif.nama) return '';
  aktif = { ...g };
  return 'nama';
}

const namaSama = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Alasan nama ditolak, atau ''.
export function periksaNama(nama, daftar, kecuali) {
  if (!nama.trim()) return 'Nama game belum ditulis.';
  if (nama.trim().length > PANJANG_NAMA) return `Nama game paling panjang ${PANJANG_NAMA} huruf.`;
  return daftar.some((g) => g.id !== kecuali && namaSama(g.nama, nama)) ? 'Nama itu sudah dipakai.' : '';
}

export function namaBebas(nama, daftar) {
  let hasil = nama.trim();
  for (let n = 2; daftar.some((g) => namaSama(g.nama, hasil)); n++) hasil = `${nama.trim()} (${n})`;
  return hasil;
}

export function idGameBaru(nama, daftar) {
  const dasar = idDariNama(nama).slice(0, PANJANG_NAMA) || 'game';
  let id = dasar;
  for (let n = 2; daftar.some((g) => g.id === id); n++) id = `${dasar}_${n}`;
  return id;
}

// Game baru hanya membawa preset, batas suara, dan aturan dari game asal.
export function presetSaja(data, idAsal) {
  const batas = batasSuara(data, idAsal);
  const aturan = data.settings?.aturan;
  return {
    ...dataKosong(), presets: salin(data.presets ?? []), ...(batas ? { soundLimits: salin(batas) } : {}),
    ...(aturan ? { settings: { aturan: salin(aturan) } } : {}),
  };
}

// id diisi hanya saat memulihkan backup sebagai game baru.
export async function buatGame(nama, data, { id, since = null } = {}) {
  const daftar = await bacaDaftar();
  const game = { id: id ?? idGameBaru(nama, daftar), nama: namaBebas(nama, daftar) };
  if (daftar.some((g) => g.id === game.id)) throw new Error('Game itu sudah ada di HP.');
  await db.isiUlang(namaDb(game.id), { data, meta: { rev: 1, changes: 0, lastBackupAt: null, since } });
  await ubahDaftar((l) => [...l, game]);
  return game;
}

export async function dataGame(id) {
  const [data, meta] = await db.ambilDari(namaDb(id), 'data', 'meta');
  return { data: data ? migrasi(data) : dataKosong(), meta: meta ?? { rev: 0, changes: 0, lastBackupAt: null, since: null } };
}

export async function gantiNama(id, nama) {
  const baru = nama.trim();
  await ubahDaftar((daftar) => {
    const salah = periksaNama(baru, daftar, id);
    if (salah) throw new Error(salah);
    return daftar.map((g) => (g.id === id ? { ...g, nama: baru } : g));
  });
  if (id === aktif.id) aktif = { ...aktif, nama: baru };
}

export async function hapusGame(id) {
  if (id === UTAMA.id) throw new Error(`${UTAMA.nama} tidak bisa dihapus.`);
  await ubahDaftar((l) => l.filter((g) => g.id !== id));
  await db.hapusDb(namaDb(id));
}

export function perluBackup(data, meta, kini = Date.now()) {
  const acuan = meta.lastBackupAt ?? meta.since;
  return jumlahKartu(data) + jumlahSuara(data) > 0 && (meta.changes > 20 || (acuan !== null && kini - acuan > 7 * HARI));
}

// Nama game selain yang sedang dibuka yang sudah waktunya backup.
export async function gameLainPerluBackup() {
  const hasil = [];
  for (const g of await bacaDaftar()) {
    if (g.id === aktif.id) continue;
    try {
      const { data, meta } = await dataGame(g.id);
      if (perluBackup(data, meta)) hasil.push(g.nama);
    } catch (e) {
      console.warn(e);
    }
  }
  return hasil;
}

// Backup milik siapa: 'ini' (game yang dibuka), 'lain' (ada di daftar), atau 'baru' (belum ada di HP).
// Backup lama tanpa label dianggap milik Menara Aeterna.
export function pemilikBackup(label, idAktif, daftar) {
  const asal = label ?? UTAMA;
  const ada = daftar.find((g) => g.id === asal.id);
  return { jenis: asal.id === idAktif ? 'ini' : ada ? 'lain' : 'baru', game: ada ?? asal };
}
