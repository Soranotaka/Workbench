// Skema data, validasi, migrasi, gabung/ganti. Tanpa DOM supaya bisa diuji di Node.
import { BAWAAN_ATURAN, aturanGame, aturGame, kelompokGame, periksaAturan } from './aturan.js';

export const VERSI = 1;

export const KELOMPOK = Object.fromEntries(BAWAAN_ATURAN.kelompok); // bawaan; tiap game bisa mengubahnya
export const JENIS_OBJEK = { monster: 'Monster', latar: 'Latar', prop: 'Prop', ubin: 'Ubin', faceless: 'Faceless' };
export const JENIS_ASET = ['portrait', 'walk', 'idle', 'combat', 'skill', 'reference', 'other'];
export const KEBUTUHAN = ['diperlukan', 'tidak', 'belum_ditentukan'];
export const STATUS = ['belum_dibuat', 'prompt_siap', 'menunggu_persetujuan', 'perlu_revisi', 'disetujui', 'terpasang'];
export const JENIS_SUARA = { lagu: 'Lagu', efek: 'Efek', seruan: 'Seruan dan geraman', jingle: 'Jingle', suasana: 'Suasana' };
export const STATUS_SUARA = { belum: 'Belum', bahan: 'Sudah ada bahan', selesai: 'Selesai' };
export const LISENSI = { cc0: 'CC0', cc_by: 'CC-BY', nc: 'NC (bukan untuk komersial)', lain: 'Lain / tidak jelas' };

// [kunci, label, tipe]  tipe: teks | panjang | angka | kelompok | jenis
export const IDENTITAS = [
  ['castNo', 'Nomor cast', 'angka'], ['name', 'Nama lengkap', 'teks'], ['displayName', 'Nama tampilan', 'teks'],
  ['group', 'Kelompok', 'kelompok'], ['debutZone', 'Zona debut', 'angka'], ['guild', 'Guild', 'teks'],
  ['personality', 'Kepribadian', 'panjang'],
];
export const CIRI = [
  ['gender', 'Jenis kelamin', 'teks'], ['age', 'Usia', 'teks'], ['body', 'Tubuh', 'panjang'], ['hair', 'Rambut', 'panjang'],
  ['eyes', 'Mata', 'panjang'], ['skin', 'Kulit', 'panjang'], ['marks', 'Ciri khas', 'panjang'], ['faceRef', 'Acuan wajah', 'teks'],
];
export const PENAMPILAN = [
  ['name', 'Nama penampilan', 'teks'], ['fromZone', 'Mulai zona', 'angka'], ['clothing', 'Pakaian', 'panjang'],
  ['accessories', 'Aksesori', 'panjang'], ['palette', 'Palet warna', 'panjang'], ['weapon', 'Senjata', 'panjang'],
  ['prohibitions', 'Larangan', 'panjang'], ['traitExceptions', 'Pengecualian ciri tetap', 'panjang'], ['bodyRef', 'Acuan badan', 'teks'],
];
export const OBJEK = [
  ['type', 'Jenis', 'jenis'], ['name', 'Nama', 'teks'], ['zone', 'Zona', 'angka'], ['description', 'Deskripsi', 'panjang'],
  ['palette', 'Palet warna', 'panjang'], ['prohibitions', 'Larangan', 'panjang'], ['ref', 'Acuan', 'teks'],
  ['linkedId', 'Terhubung ke (ID)', 'teks'], ['notes', 'Catatan', 'panjang'],
];

// Kolom tambahan opsional untuk objek berjenis monster; tidak dihitung sebagai "belum diisi".
export const MONSTER = [
  ['family', 'Keluarga', 'teks'], ['role', 'Peran (biasa, mini bos, bos)', 'teks'], ['shape', 'Bentuk', 'panjang'],
  ['height', 'Tinggi', 'teks'], ['weapon', 'Senjata', 'panjang'], ['motion', 'Cara bergerak', 'panjang'],
  ['skills', 'Jurus (satu per baris)', 'panjang'],
];

// Penempatan potret normal pada penampilan (opsional, ikut backup): kanvas = sumber * scale + (x, y).
// { w, h (ukuran sumber), scale, x, y, points: [mata kiri, mata kanan, puncak rambut, dagu] dalam piksel sumber }
export function penempatanSah(p) {
  const angka = (v) => typeof v === 'number' && Number.isFinite(v);
  return p !== null && typeof p === 'object' && [p.w, p.h, p.scale, p.x, p.y].every(angka) && p.w > 0 && p.h > 0 && p.scale > 0
    && Array.isArray(p.points) && p.points.length === 4
    && p.points.every((t) => Array.isArray(t) && t.length === 2 && t.every(angka)) && p.points[3][1] > p.points[2][1];
}
export const nomorSkinSah = (n) => Number.isInteger(n) && n > 0;

export const POLA_ID = /^[a-z0-9_]+$/;
export const kosong = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
export const salin = (v) => JSON.parse(JSON.stringify(v));

export function dataKosong() {
  return { app: 'workbench', wbVersion: VERSI, exportedAt: '', characters: [], objects: [], assets: [], presets: [], settings: {} };
}

export function idDariNama(nama) {
  return String(nama).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export function idTerpakai(data, id) {
  return data.characters.some((c) => c.id === id) || data.objects.some((o) => o.id === id);
}

export function tokohBaru(id, displayName) {
  const c = { id, castNo: null, name: '', displayName, group: '', debutZone: null, guild: '', personality: '', traits: {}, appearances: [], notes: '' };
  for (const [k] of CIRI) c.traits[k] = '';
  c.appearances.push(penampilanBaru('p1'));
  return c;
}
export function penampilanBaru(key) {
  const p = { key };
  for (const [k, , tipe] of PENAMPILAN) p[k] = tipe === 'angka' ? null : '';
  return p;
}
export function objekBaru(id, name) {
  return { id, type: '', name, zone: null, description: '', palette: '', prohibitions: '', ref: '', linkedId: '', notes: '' };
}
export function kunciPenampilanBaru(data, tokoh) {
  const dipakai = new Set((tokoh.appearances || []).map((p) => p.key));
  for (const a of data.assets) if (a.ownerId === tokoh.id) dipakai.add(a.appearance);
  let n = 1;
  while (dipakai.has('p' + n)) n++;
  return 'p' + n;
}

// Jumlah kolom yang belum diisi. Catatan, pengecualian ciri, dan tautan memang boleh kosong.
// Kolom zona dan guild yang disembunyikan di game ini tidak dihitung.
export function hitungKosong(kartu, objek = false, aturan = BAWAAN_ATURAN) {
  const tanpa = [...(aturan.zona.tampil ? [] : ['zone', 'debutZone', 'fromZone']), ...(aturan.guild.tampil ? [] : ['guild'])];
  const n = (isi, daftar, abaikan = []) => daftar.filter(([k]) => !abaikan.includes(k) && !tanpa.includes(k) && kosong(isi?.[k])).length;
  if (objek) return n(kartu, OBJEK, ['notes', 'linkedId']);
  const tampil = kartu.appearances || [];
  return n(kartu, IDENTITAS) + n(kartu.traits, CIRI)
    + (tampil.length ? tampil.reduce((t, p) => t + n(p, PENAMPILAN, ['traitExceptions']), 0) : 1);
}

// ---------- Ganti ID ----------
export function gantiId(data, lama, baru) {
  if (!POLA_ID.test(baru)) throw new Error('ID hanya boleh huruf kecil, angka, dan garis bawah.');
  if (lama !== baru && idTerpakai(data, baru)) throw new Error('ID itu sudah dipakai.');
  const petaAset = new Map();
  for (const a of data.assets) {
    if (a.ownerId !== lama) continue;
    a.ownerId = baru;
    if (a.id.startsWith(lama + ':')) {
      const id = baru + a.id.slice(lama.length);
      petaAset.set(a.id, id);
      a.id = id;
    }
  }
  const ganti = (o, k) => {
    if (!o) return;
    if (o[k] === lama) o[k] = baru;
    else if (petaAset.has(o[k])) o[k] = petaAset.get(o[k]);
  };
  for (const c of data.characters) {
    ganti(c, 'id');
    ganti(c.traits, 'faceRef');
    for (const p of c.appearances || []) ganti(p, 'bodyRef');
  }
  for (const o of data.objects) { ganti(o, 'id'); ganti(o, 'linkedId'); ganti(o, 'ref'); }
}

// ---------- Migrasi & validasi ----------
// Kunci = versi asal. Versi 1 adalah yang pertama, jadi belum ada langkah.
const MIGRASI = {};

export function migrasi(data, sampai = VERSI, langkah = MIGRASI) {
  let v = data.wbVersion;
  if (!Number.isInteger(v) || v < 1) throw new Error('Nomor versi data (wbVersion) tidak ada atau salah.');
  if (v > sampai) throw new Error('Data ini dibuat oleh Workbench yang lebih baru. Perbarui halaman dulu.');
  while (v < sampai) {
    if (!langkah[v]) throw new Error(`Tidak tahu cara memperbarui data versi ${v}.`);
    data = { ...langkah[v](data), wbVersion: ++v };
  }
  return data;
}

const objekBiasa = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function periksaKolom(o, daftar, di, kelompok = KELOMPOK) {
  for (const [k, label, tipe] of daftar) {
    const v = o[k];
    if (v === undefined || v === null) continue;
    if (tipe === 'angka') {
      if (typeof v !== 'number') throw new Error(`${di}: "${label}" harus berupa angka atau null.`);
      continue;
    }
    if (typeof v !== 'string') throw new Error(`${di}: "${label}" harus berupa teks.`);
    const pilihan = tipe === 'kelompok' ? kelompok : tipe === 'jenis' ? JENIS_OBJEK : null;
    if (pilihan && v !== '' && !Object.hasOwn(pilihan, v)) throw new Error(`${di}: "${label}" berisi nilai tidak dikenal "${v}".`);
  }
}

// Bagian suara boleh tidak ada (data dan backup lama).
function periksaSuara(data) {
  const daftar = (kunci, nama, kolom) => {
    if (data[kunci] === undefined) return;
    if (!Array.isArray(data[kunci])) throw new Error(`Bagian "${kunci}" rusak.`);
    const ids = new Set();
    data[kunci].forEach((x, i) => {
      if (!objekBiasa(x) || typeof x.id !== 'string' || !POLA_ID.test(x.id)) throw new Error(`${nama} ke-${i + 1} rusak.`);
      if (ids.has(x.id)) throw new Error(`${nama} "${x.id}" ganda.`);
      ids.add(x.id);
      if (x.resep !== undefined && x.resep !== null && !(objekBiasa(x.resep) && typeof x.resep.macam === 'string'
        && Object.entries(x.resep).every(([k, v]) => k === 'macam' || Number.isFinite(v)))) {
        throw new Error(`${nama} "${x.id}": resep bunyinya rusak.`);
      }
      for (const [k, pilihan] of kolom) {
        const v = x[k];
        if (v === undefined || v === null) continue;
        if (typeof v !== 'string') throw new Error(`${nama} "${x.id}": "${k}" harus berupa teks.`);
        if (pilihan && v !== '' && !Object.hasOwn(pilihan, v)) throw new Error(`${nama} "${x.id}": "${k}" berisi nilai tidak dikenal "${v}".`);
      }
    });
  };
  const teks = (...k) => k.map((x) => [x]);
  daftar('sounds', 'Suara', [...teks('kode', 'nama', 'catatan', 'judul', 'sumber', 'pembuat', 'tautan', 'berkas'),
    ['jenis', JENIS_SUARA], ['status', STATUS_SUARA], ['lisensi', LISENSI]]);
  daftar('soundTypes', 'Jenis pencarian', [...teks('nama', 'kata'), ['jenis', JENIS_SUARA]]);
  if (data.soundLimits !== undefined
    && !(objekBiasa(data.soundLimits) && Object.values(data.soundLimits).every(objekBiasa))) {
    throw new Error('Bagian "soundLimits" rusak.');
  }
}

export function validasi(data) {
  if (!objekBiasa(data) || data.app !== 'workbench') throw new Error('Ini bukan backup Workbench.');
  for (const k of ['characters', 'objects', 'assets', 'presets']) {
    if (!Array.isArray(data[k])) throw new Error(`Bagian "${k}" rusak atau tidak ada.`);
  }
  if (!objekBiasa(data.settings)) throw new Error('Bagian "settings" rusak.');
  periksaAturan(data.settings.aturan);
  const kelompok = kelompokGame(data);

  const ids = new Set();
  const periksaId = (o, di) => {
    if (!objekBiasa(o)) throw new Error(`${di} rusak.`);
    if (typeof o.id !== 'string' || !POLA_ID.test(o.id)) throw new Error(`${di}: ID "${o.id ?? ''}" tidak sah (hanya huruf kecil, angka, garis bawah).`);
    if (ids.has(o.id)) throw new Error(`ID "${o.id}" dipakai dua kali.`);
    ids.add(o.id);
  };

  data.characters.forEach((c, i) => {
    periksaId(c, `Tokoh ke-${i + 1}`);
    const di = `Tokoh "${c.id}"`;
    periksaKolom(c, IDENTITAS, di, kelompok);
    if (c.walkFrames != null && c.walkFrames !== 4 && c.walkFrames !== 6) throw new Error(`${di}: "Frame jalan" harus 4 atau 6.`);
    periksaKolom(c, [['notes', 'Catatan', 'teks']], di);
    if (c.expressionNotes != null) {
      if (!objekBiasa(c.expressionNotes)) throw new Error(`${di}: ekspresi khas rusak.`);
      periksaKolom(c.expressionNotes, Object.keys(c.expressionNotes).map((k) => [k, `Ekspresi khas ${k}`, 'teks']), di);
    }
    if (c.traits != null) {
      if (!objekBiasa(c.traits)) throw new Error(`${di}: ciri tetap rusak.`);
      periksaKolom(c.traits, CIRI, di);
    }
    if (c.appearances != null) {
      if (!Array.isArray(c.appearances)) throw new Error(`${di}: daftar penampilan rusak.`);
      const kunci = new Set();
      for (const p of c.appearances) {
        if (!objekBiasa(p) || typeof p.key !== 'string' || !p.key) throw new Error(`${di}: ada penampilan tanpa "key".`);
        if (kunci.has(p.key)) throw new Error(`${di}: penampilan "${p.key}" ganda.`);
        kunci.add(p.key);
        periksaKolom(p, PENAMPILAN, `${di}, penampilan ${p.key}`);
        if (p.portraitNormal != null && !penempatanSah(p.portraitNormal)) throw new Error(`${di}, penampilan ${p.key}: penempatan potret rusak.`);
        if (p.skinNo != null && !nomorSkinSah(p.skinNo)) throw new Error(`${di}, penampilan ${p.key}: nomor skin harus bilangan bulat mulai 1.`);
      }
    }
  });
  data.objects.forEach((o, i) => {
    periksaId(o, `Objek ke-${i + 1}`);
    periksaKolom(o, OBJEK, `Objek "${o.id}"`);
  });

  const aset = new Set();
  periksaSuara(data);

  data.assets.forEach((a, i) => {
    if (!objekBiasa(a) || typeof a.id !== 'string' || !a.id || typeof a.ownerId !== 'string') throw new Error(`Aset ke-${i + 1} rusak.`);
    if (aset.has(a.id)) throw new Error(`Aset "${a.id}" ganda.`);
    aset.add(a.id);
    for (const [k, sah] of [['kind', JENIS_ASET], ['need', KEBUTUHAN], ['status', STATUS]]) {
      if (!kosong(a[k]) && !sah.includes(a[k])) throw new Error(`Aset "${a.id}": "${k}" berisi nilai tidak dikenal "${a[k]}".`);
    }
  });
  return data;
}

// Label game di backup: ditambahkan saat ekspor, dilepas saat dibaca, jadi tidak ikut dibandingkan atau digabung.
const labelSah = (g) => objekBiasa(g) && typeof g.id === 'string' && POLA_ID.test(g.id) && typeof g.nama === 'string' && g.nama.trim() !== '';

// Teks tempelan -> { data, label }. label null = backup lama. Kolom tak dikenal dibiarkan apa adanya.
export function bacaBackupBerlabel(teks) {
  const bersih = String(teks).replace(/^\uFEFF/, '').trim();
  if (!bersih) throw new Error('Kotak masih kosong. Tempel teks backup dulu.');
  let isi;
  try {
    isi = JSON.parse(bersih);
  } catch {
    throw new Error('Teks rusak atau terpotong, jadi tidak bisa dibaca. Salin ulang seluruh backup.');
  }
  if (!objekBiasa(isi) || isi.app !== 'workbench') throw new Error('Ini bukan backup Workbench.');
  const { game = null, ...tanpaLabel } = isi;
  if (game !== null && !labelSah(game)) throw new Error('Keterangan game di backup ini rusak.');
  const data = migrasi(tanpaLabel);
  if (!Array.isArray(data.characters)) throw new Error('Bagian "characters" rusak atau tidak ada.');
  for (const k of ['objects', 'assets', 'presets']) data[k] ??= [];
  data.settings ??= {};
  return { data: validasi(data), label: game && { id: game.id, nama: game.nama } };
}

export const bacaBackup = (teks) => bacaBackupBerlabel(teks).data;

// ---------- Banding, gabung, ganti ----------
function stabil(v) {
  if (Array.isArray(v)) return '[' + v.map(stabil).join(',') + ']';
  if (objekBiasa(v)) return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stabil(v[k])).join(',') + '}';
  return JSON.stringify(v);
}

// Isi dua data sama, tanpa melihat tanggal backup.
export const isiSama = (a, b) => stabil(salin({ ...a, exportedAt: '' })) === stabil(salin({ ...b, exportedAt: '' }));

const semuaKartu = (d) => [...d.characters, ...d.objects];

export function banding(lama, baru) {
  const peta = (d) => new Map([
    ...d.characters.map((c) => [c.id, ['tokoh', c]]),
    ...d.objects.map((o) => [o.id, ['objek', o]]),
  ]);
  const a = peta(lama);
  const b = peta(baru);
  const hasil = { baru: [], berubah: [], sama: [], hilang: [] };
  for (const [id, isi] of b) {
    if (!a.has(id)) hasil.baru.push(isi[1]);
    else hasil[stabil(a.get(id)) === stabil(isi) ? 'sama' : 'berubah'].push(isi[1]);
  }
  for (const [id, isi] of a) if (!b.has(id)) hasil.hilang.push(isi[1]);
  const suaraLama = new Map((lama.sounds ?? []).map((s) => [s.id, stabil(s)]));
  const suaraBaru = baru.sounds ?? [];
  const idSuara = new Set(suaraBaru.map((s) => s.id));
  hasil.suara = {
    baru: suaraBaru.filter((s) => !suaraLama.has(s.id)).length,
    berubah: suaraBaru.filter((s) => suaraLama.has(s.id) && suaraLama.get(s.id) !== stabil(s)).length,
    hilang: [...suaraLama.keys()].filter((id) => !idSuara.has(id)).length,
  };
  const idAset = new Set(baru.assets.map((x) => x.id));
  hasil.asetHilang = lama.assets.filter((x) => !idAset.has(x.id)).length;
  hasil.aturanBeda = stabil(aturanGame(lama)) !== stabil(aturanGame(baru));
  return hasil;
}

function gabungDaftar(lama, baru) {
  const kunci = (x) => x?.id ?? stabil(x);
  const masuk = new Map(baru.map((x) => [kunci(x), x]));
  const hasil = lama.map((x) => {
    const k = kunci(x);
    if (!masuk.has(k)) return x;
    const y = masuk.get(k);
    masuk.delete(k);
    return y;
  });
  return [...hasil, ...masuk.values()];
}

// Data tempelan menang per kartu; kartu yang hanya ada di sini tetap ada.
export function gabung(lama, baru) {
  // Kartu yang pindah jenis (tokoh <-> objek) dibuang dari tempat lamanya.
  const idTokoh = new Set(baru.characters.map((c) => c.id));
  const idObjek = new Set(baru.objects.map((o) => o.id));
  // Bagian suara hanya ditulis bila salah satu sisi punya, supaya data lama tidak berubah bentuk.
  const suara = {};
  for (const k of ['sounds', 'soundTypes']) {
    if (lama[k] || baru[k]) suara[k] = gabungDaftar(lama[k] ?? [], baru[k] ?? []);
  }
  if (lama.soundLimits || baru.soundLimits) suara.soundLimits = { ...lama.soundLimits, ...baru.soundLimits };
  const hasil = salin({
    ...lama,
    ...baru,
    ...suara,
    characters: gabungDaftar(lama.characters.filter((c) => !idObjek.has(c.id)), baru.characters),
    objects: gabungDaftar(lama.objects.filter((o) => !idTokoh.has(o.id)), baru.objects),
    assets: gabungDaftar(lama.assets, baru.assets),
    presets: gabungDaftar(lama.presets, baru.presets),
    settings: { ...lama.settings, ...baru.settings },
  });
  lengkapiKelompok(hasil, lama, baru);
  return hasil;
}

// Sesudah digabung, kelompok yang dipakai tokoh mana pun harus tetap ada di daftar.
function lengkapiKelompok(hasil, lama, baru) {
  const atur = aturanGame(hasil);
  const ada = new Set(atur.kelompok.map((k) => k[0]));
  const kurang = [...new Set(hasil.characters.map((c) => c.group))].filter((k) => k && !ada.has(k));
  if (!kurang.length) return;
  const nama = { ...KELOMPOK, ...kelompokGame(lama), ...kelompokGame(baru) };
  aturGame(hasil, { ...atur, kelompok: [...atur.kelompok, ...kurang.map((k) => [k, nama[k] ?? k])] });
}

export const gantiSemua = (lama, baru) => salin(baru);
export const jumlahKartu = (d) => semuaKartu(d).length;
export const jumlahSuara = (d) => d.sounds?.length ?? 0;
// "3 kartu", ditambah "5 suara" bila ada.
export const ringkasIsi = (d) => `${jumlahKartu(d)} kartu${jumlahSuara(d) ? `, ${jumlahSuara(d)} suara` : ''}`;

export function waktuLokal(t = new Date()) {
  const d2 = (n) => String(n).padStart(2, '0');
  const z = -t.getTimezoneOffset();
  return `${t.getFullYear()}-${d2(t.getMonth() + 1)}-${d2(t.getDate())}T${d2(t.getHours())}:${d2(t.getMinutes())}:${d2(t.getSeconds())}`
    + `${z < 0 ? '-' : '+'}${d2(Math.floor(Math.abs(z) / 60))}:${d2(Math.abs(z) % 60)}`;
}

export function teksBackup(data, t = new Date(), label = null) {
  const { game, ...isi } = data;
  return JSON.stringify({ ...isi, ...(label ? { game: { id: label.id, nama: label.nama } } : {}), exportedAt: waktuLokal(t) });
}
