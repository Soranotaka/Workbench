// Backup <-> piksel gambar. Tanpa DOM supaya bisa diuji di Node.
// Kepala: "WBB1", panjang isi (uint32 big-endian), SHA-256 isi (32 byte), lalu isi (teks backup, gzip).
// Tiap kanal R, G, B menyimpan 2 bit (0, 85, 170, 255), bit tertinggi dulu. Tiap piksel data = blok 2×2.
const TANDA = [0x57, 0x42, 0x42, 0x31]; // "WBB1"
const PANJANG_KEPALA = 40;
const TINGKAT = 85;
const BLOK = 2;
export const SISI_MAKS = 4096;

export const BUKAN_BACKUP = 'Ini bukan gambar backup Workbench, atau sudah diperkecil, dipotong, atau dimampatkan ulang.';
const TERPOTONG = 'Gambar backup terpotong, jadi tidak bisa dibaca.';
const TIDAK_UTUH = 'Gambar backup rusak: isinya tidak utuh (mungkin dimampatkan ulang atau diedit).';

const sha256 = async (b) => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const alirkan = async (b, pengubah) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(pengubah)).arrayBuffer());

export const adalahPng = (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v);

export async function kemas(isi) {
  const paket = new Uint8Array(PANJANG_KEPALA + isi.length);
  paket.set(TANDA, 0);
  new DataView(paket.buffer).setUint32(4, isi.length);
  paket.set(await sha256(isi), 8);
  paket.set(isi, PANJANG_KEPALA);
  return paket;
}

// Paket byte -> RGBA persegi. Sisa diisi hitam, alpha selalu 255.
export function kePiksel(paket) {
  const sisiData = Math.ceil(Math.sqrt(Math.ceil((paket.length * 4) / 3)));
  const sisi = sisiData * BLOK;
  const rgba = new Uint8ClampedArray(sisi * sisi * 4);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  for (let j = 0; j < paket.length * 4; j++) {
    const nilai = ((paket[j >> 2] >> (6 - 2 * (j % 4))) & 3) * TINGKAT;
    const p = Math.floor(j / 3);
    const x = (p % sisiData) * BLOK;
    const y = Math.floor(p / sisiData) * BLOK;
    for (let dy = 0; dy < BLOK; dy++) {
      for (let dx = 0; dx < BLOK; dx++) rgba[((y + dy) * sisi + x + dx) * 4 + (j % 3)] = nilai;
    }
  }
  return { sisi, rgba };
}

export function ukuranSah(lebar, tinggi) {
  return lebar === tinggi && lebar % BLOK === 0 && lebar > 0 && lebar <= SISI_MAKS;
}

// RGBA -> isi (masih gzip). Melempar Error berpesan jelas bila gambar tidak sah.
export async function dariPiksel(rgba, lebar, tinggi) {
  if (!ukuranSah(lebar, tinggi)) throw new Error(BUKAN_BACKUP);
  const sisiData = lebar / BLOK;
  const muat = Math.floor((sisiData * sisiData * 3) / 4);

  // Rata-rata satu blok, dibulatkan ke tingkat terdekat.
  const simbol = (j) => {
    const p = Math.floor(j / 3);
    const x = (p % sisiData) * BLOK;
    const y = Math.floor(p / sisiData) * BLOK;
    let jumlah = 0;
    for (let dy = 0; dy < BLOK; dy++) {
      for (let dx = 0; dx < BLOK; dx++) jumlah += rgba[((y + dy) * lebar + x + dx) * 4 + (j % 3)];
    }
    return Math.round(jumlah / (BLOK * BLOK) / TINGKAT);
  };
  const baca = (awal, n) => {
    const hasil = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const j = (awal + i) * 4;
      hasil[i] = (simbol(j) << 6) | (simbol(j + 1) << 4) | (simbol(j + 2) << 2) | simbol(j + 3);
    }
    return hasil;
  };

  if (muat < PANJANG_KEPALA) throw new Error(BUKAN_BACKUP);
  const kepala = baca(0, PANJANG_KEPALA);
  if (!TANDA.every((v, i) => kepala[i] === v)) throw new Error(BUKAN_BACKUP);
  const panjang = new DataView(kepala.buffer).getUint32(4);
  if (panjang > muat - PANJANG_KEPALA) throw new Error(TERPOTONG);
  const isi = baca(PANJANG_KEPALA, panjang);
  const cap = await sha256(isi);
  if (!cap.every((v, i) => kepala[8 + i] === v)) throw new Error(TIDAK_UTUH);
  return isi;
}

export async function teksKePiksel(teks) {
  const isi = await alirkan(new TextEncoder().encode(teks), new CompressionStream('gzip'));
  return kePiksel(await kemas(isi));
}

export async function pikselKeTeks(rgba, lebar, tinggi) {
  const isi = await dariPiksel(rgba, lebar, tinggi);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await alirkan(isi, new DecompressionStream('gzip')));
  } catch {
    throw new Error(TIDAK_UTUH);
  }
}
