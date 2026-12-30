// Penempatan potret 512×512. Tanpa DOM supaya bisa diuji di Node.
// titik: [mata kiri, mata kanan, puncak rambut, dagu], masing-masing [x, y] dalam piksel sumber.
// tempat: { skala, x, y }; kanvas = sumber * skala + (x, y).
export const SISI = 512;
export const ACUAN = { x: 247, y: 185, kepala: 220 };
const TOLERANSI = { mata: 6, kepala: 8, bawah: 60, geser: 4, skala: 0.015 };
export const MAKS_BYTE = 120 * 1000;
export const NAMA_TITIK = ['mata kiri', 'mata kanan', 'puncak rambut', 'dagu'];
const AMBANG = 40; // sama dengan sprite.js
const PUDAR = 48; // lebar pudar di sisi yang terpotong

export function salahTitik([a, b, rambut, dagu]) {
  const mata = (a[1] + b[1]) / 2;
  if (rambut[1] >= mata || mata >= dagu[1]) return 'Urutannya harus puncak rambut di atas, lalu mata, lalu dagu. Periksa titiknya.';
  if (Math.abs(a[0] - b[0]) < (dagu[1] - rambut[1]) * 0.05) return 'Kedua mata terlalu berdekatan. Periksa titiknya.';
  return '';
}

export function tempatkan([a, b, rambut, dagu], acuan = ACUAN) {
  const skala = acuan.kepala / (dagu[1] - rambut[1]);
  return { skala, x: acuan.x - ((a[0] + b[0]) / 2) * skala, y: acuan.y - ((a[1] + b[1]) / 2) * skala };
}

// Letak wajah di kanvas menurut titik yang diketuk.
export function posisi([a, b, rambut, dagu], t) {
  return {
    x: ((a[0] + b[0]) / 2) * t.skala + t.x,
    y: ((a[1] + b[1]) / 2) * t.skala + t.y,
    kepala: (dagu[1] - rambut[1]) * t.skala,
    rambut: rambut[1] * t.skala + t.y,
  };
}

// ---------- Penempatan "normal" di kartu ----------
const bulat = (v, n) => Number(v.toFixed(n));
export const keKartu = ({ w, h }, titik, t) => ({
  w, h, scale: bulat(t.skala, 6), x: bulat(t.x, 2), y: bulat(t.y, 2), points: titik.map((p) => p.map((v) => bulat(v, 1))),
});
export const dariKartu = (p) => ({ titik: p.points.map((t) => [...t]), tempat: { skala: p.scale, x: p.x, y: p.y } });

// Ekspresi lain: ukuran sumber sama memakai penempatan normal apa adanya, selain itu null (harus diketuk).
export const warisi = (normal, { w, h }) => (normal.w === w && normal.h === h ? dariKartu(normal) : null);
export function acuanNormal(normal) {
  const { titik, tempat } = dariKartu(normal);
  return posisi(titik, tempat);
}

// ---------- Menggambar ----------
// Bobot segitiga, melebar saat mengecilkan. Luar gambar dihitung transparan.
function bobot(panjang, geser, skala) {
  const jangkau = Math.max(1, 1 / skala);
  return Array.from({ length: SISI }, (_, i) => {
    const c = (i + 0.5 - geser) / skala - 0.5;
    const isi = [];
    let total = 0;
    for (let j = Math.ceil(c - jangkau); j <= c + jangkau; j++) {
      const b = 1 - Math.abs(j - c) / jangkau;
      total += b;
      if (b > 0 && j >= 0 && j < panjang) isi.push([j, b]);
    }
    for (const p of isi) p[1] /= total;
    return isi;
  });
}

export function gambarPotret({ rgba, w, h }, t) {
  const kolom = bobot(w, t.x, t.skala);
  const baris = bobot(h, t.y, t.skala);
  const dipakai = new Uint8Array(h);
  for (const b of baris) for (const [j] of b) dipakai[j] = 1;
  const antara = new Float32Array(SISI * h * 4); // sudah dikali alpha
  for (let y = 0; y < h; y++) {
    if (!dipakai[y]) continue;
    for (let x = 0; x < SISI; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const [j, k] of kolom[x]) {
        const i = (y * w + j) * 4;
        const q = rgba[i + 3] * k;
        r += rgba[i] * q;
        g += rgba[i + 1] * q;
        b += rgba[i + 2] * q;
        a += q;
      }
      const o = (y * SISI + x) * 4;
      antara[o] = r; antara[o + 1] = g; antara[o + 2] = b; antara[o + 3] = a;
    }
  }
  const hasil = new Uint8ClampedArray(SISI * SISI * 4);
  for (let y = 0; y < SISI; y++) {
    for (let x = 0; x < SISI; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const [j, k] of baris[y]) {
        const i = (j * SISI + x) * 4;
        r += antara[i] * k;
        g += antara[i + 1] * k;
        b += antara[i + 2] * k;
        a += antara[i + 3] * k;
      }
      if (a < 0.5) continue;
      const o = (y * SISI + x) * 4;
      hasil[o] = r / a; hasil[o + 1] = g / a; hasil[o + 2] = b / a; hasil[o + 3] = a;
    }
  }
  pudarkan(hasil, t.x, t.x + w * t.skala);
  return hasil;
}

// Sisi yang terpotong (oleh tepi gambar sumber atau tepi kanvas) dibuat memudar.
function pudarkan(rgba, kiri, kanan) {
  const terpotong = (x0) => {
    let n = 0;
    for (let y = 0; y < SISI; y++) {
      for (let x = Math.max(0, x0); x < Math.min(SISI, x0 + 4); x++) {
        if (rgba[(y * SISI + x) * 4 + 3] >= AMBANG) { n++; break; }
      }
    }
    return n >= 8;
  };
  const a = Math.max(0, Math.floor(kiri));
  const b = Math.min(SISI, Math.ceil(kanan));
  const [diKiri, diKanan] = [terpotong(a), terpotong(b - 4)];
  const halus = (v) => { const k = Math.min(1, Math.max(0, v / PUDAR)); return k * k * (3 - 2 * k); };
  for (let x = 0; x < SISI; x++) {
    const k = (diKiri ? halus(x - a) : 1) * (diKanan ? halus(b - 1 - x) : 1);
    if (k < 1) for (let y = 0; y < SISI; y++) rgba[(y * SISI + x) * 4 + 3] *= k;
  }
}

// ---------- Memeriksa ----------
export function kosongBawah(rgba) {
  for (let i = SISI * SISI - 1; i >= 0; i--) if (rgba[i * 4 + 3] >= AMBANG) return SISI - 1 - Math.floor(i / SISI);
  return SISI;
}

// Latar dianggap padat bila kedua pojok atas atau lebih dari separuh tepi atas berisi.
export function latarPadat({ rgba, w }) {
  let n = 0;
  for (let x = 0; x < w; x++) if (rgba[x * 4 + 3] >= AMBANG) n++;
  return n > w / 2 || (rgba[3] >= AMBANG && rgba[(w - 1) * 4 + 3] >= AMBANG);
}

// Daftar peringatan. normal = acuanNormal(...) untuk ekspresi selain normal.
export function periksaPotret({ letak, bawah, latar, normal = null }) {
  const lewat = (v, batas) => Math.abs(v) > batas + 0.05;
  const px = (v) => v.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  const hasil = [];
  if (latar) hasil.push('Latar gambar tidak transparan.');
  if (lewat(letak.y - ACUAN.y, TOLERANSI.mata)) hasil.push(`Garis mata di y ${px(letak.y)}, seharusnya 185 ±6.`);
  if (lewat(letak.x - ACUAN.x, TOLERANSI.mata)) hasil.push(`Tengah kedua mata di x ${px(letak.x)}, seharusnya 247 ±6.`);
  if (lewat(letak.kepala - ACUAN.kepala, TOLERANSI.kepala)) hasil.push(`Tinggi kepala ${px(letak.kepala)} px, seharusnya 220 ±8.`);
  if (letak.rambut < -0.5) hasil.push('Puncak rambut terpotong di atas.');
  if (bawah > TOLERANSI.bawah) hasil.push(`Bagian bawah kosong ${bawah} px, paling banyak 60.`);
  if (normal) {
    const [dx, dy] = [letak.x - normal.x, letak.y - normal.y];
    if (lewat(dx, TOLERANSI.geser) || lewat(dy, TOLERANSI.geser)) {
      hasil.push(`Bergeser ${px(dx)}, ${px(dy)} px dari normal, paling banyak 4. Bila letak wajah di gambarnya memang lain, ketuk ulang.`);
    }
    const beda = letak.kepala / normal.kepala - 1;
    if (Math.abs(beda) > TOLERANSI.skala + 0.0005) hasil.push(`Ukuran kepala berbeda ${px(beda * 100)}% dari normal, paling banyak 1,5%.`);
  }
  return hasil;
}

// ---------- Menyimpan ----------
export const namaPotret = (id, ekspresi, skin) => `${id}_${skin ? `s${skin}_` : ''}${ekspresi}.webp`;

// buat(kualitas) -> Blob. Kualitas tertinggi yang muat dalam batas, atau yang terkecil bila tidak ada yang muat.
export async function pasBatas(buat, maks = MAKS_BYTE) {
  let blob;
  for (const q of [0.92, 0.88, 0.84, 0.8, 0.75, 0.7, 0.6, 0.5, 0.4, 0.3]) {
    blob = await buat(q);
    if (blob.size <= maks) break;
  }
  return blob;
}
