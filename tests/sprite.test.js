import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEL, BARIS, ANGKA, angkaPreset, analisis, potong, ukurPose, skalaSet, cerminkan, gambarSel, buatLembar, namaLembar,
} from '../js/sprite.js';
import { BAWAAN } from '../js/preset.js';

const kanvas = (w, h) => ({ rgba: new Uint8ClampedArray(w * h * 4), w, h });
function titik(g, x, y, a = 255, warna = [200, 100, 50]) {
  if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.rgba.set([...warna, a], (y * g.w + x) * 4);
}
function kotak(g, x0, y0, w, h, a, warna) {
  for (let y = Math.round(y0); y < Math.round(y0 + h); y++) for (let x = Math.round(x0); x < Math.round(x0 + w); x++) titik(g, x, y, a, warna);
}
// Tokoh buatan, k = pembesaran. Melangkah: kaki terbuka dan tubuh lebih pendek.
function orang(g, cx, atas, k, { langkah = false, mencuat = false } = {}) {
  const r = 30 * k;
  for (let y = -r; y < r; y++) for (let x = -r; x < r; x++) if (x * x + y * y < r * r) titik(g, Math.round(cx + x), Math.round(atas + r + y));
  if (mencuat) kotak(g, cx + 20 * k, atas + 12 * k, 40 * k, 4 * k);
  kotak(g, cx - 8 * k, atas + 56 * k, 16 * k, 14 * k);
  kotak(g, cx - 22 * k, atas + 68 * k, 44 * k, 50 * k);
  const kaki = langkah ? 32 : 42;
  const buka = langkah ? 34 : 14;
  for (let y = 0; y < kaki * k; y++) {
    const geser = (buka * y) / kaki;
    for (const sisi of [-1, 1]) kotak(g, cx + sisi * geser - 6 * k, atas + 118 * k + y, 12 * k, 1);
  }
  return atas + (118 + kaki) * k; // batas bawah kaki
}
function berjajar(k, daftar, w = 900, h = 600) {
  const g = kanvas(w, h);
  const jarak = w / daftar.length;
  daftar.forEach((o, i) => o && orang(g, jarak * (i + 0.5), 40, k, o));
  return g;
}
const RAPAT = {};
const LANGKAH = { langkah: true };
const frame = (s, p) => ({ s, ...p, balik: false, dx: 0, dy: 0, skala: 1 });

function batasSel(sel) {
  let atas = SEL, bawah = -1, kiri = SEL, kanan = -1;
  for (let y = 0; y < SEL; y++) for (let x = 0; x < SEL; x++) {
    if (sel[(y * SEL + x) * 4 + 3] < 128) continue;
    atas = Math.min(atas, y); bawah = Math.max(bawah, y); kiri = Math.min(kiri, x); kanan = Math.max(kanan, x);
  }
  return { atas, bawah, kiri, kanan };
}
// Batas baris kepala saja.
function batasKepala(sel, y) {
  const x = Array.from({ length: SEL }, (_, i) => i).filter((i) => sel[(y * SEL + i) * 4 + 3] >= 128);
  return (x[0] + x.at(-1) + 1) / 2;
}

test('jumlah pose ditebak dari celah, lalu dari rasio bila menempel', () => {
  assert.equal(analisis(berjajar(2, [LANGKAH, RAPAT, LANGKAH])).tebakan, 3);
  assert.equal(analisis(berjajar(2, [LANGKAH, RAPAT])).tebakan, 2);
  assert.equal(analisis(berjajar(2, [RAPAT])).tebakan, 1);
  const g = berjajar(2, [LANGKAH, RAPAT, LANGKAH], 600, 400);
  kotak(g, 100, 200, 400, 6); // menyambungkan ketiganya
  assert.equal(analisis(g).kelompok.length, 1);
  assert.equal(analisis(g).tebakan, 3);
  assert.equal(potong(g, 3).pose.length, 3);
});

test('pose melangkah dan rapat pada dua gambar beda ukuran mendapat skala yang sama', () => {
  const a = berjajar(3, [LANGKAH, RAPAT, LANGKAH], 1200, 600);
  const b = berjajar(2, [LANGKAH, LANGKAH, LANGKAH], 1200, 600); // semua melangkah: tinggi kotaknya lain
  const pa = potong(a, 3);
  const pb = potong(b, 3);
  assert.equal(pa.pose.length, 3);
  const lebar = pa.pose.map((p) => p.ukur.kepala);
  assert.ok(Math.max(...lebar) - Math.min(...lebar) <= 2, lebar.join());
  const frames = [...pa.pose.map((p) => frame('a', p)), ...pb.pose.map((p) => frame('b', p))];
  const skala = skalaSet(frames, [{ id: 'a', kepala: pa.kepala, skala: 1 }, { id: 'b', kepala: pb.kepala, skala: 1 }]);
  assert.ok(Math.abs((skala.get('b') * 2) / (skala.get('a') * 3) - 1) < 0.02, 'skala mengikuti pembesaran asli');
  const tinggi = frames.map((f) => (f.ukur.bawah - f.ukur.atas) * skala.get(f.s));
  assert.ok(Math.abs(Math.max(...tinggi) - 96) < 1e-6);
  assert.ok(tinggi[0] < 92, 'pose melangkah tetap lebih pendek');
});

test('kaki di y 120 dan tengah kepala di x 64, halus dan tajam', () => {
  const g = berjajar(3, [LANGKAH, RAPAT, LANGKAH], 1200, 600);
  const p = potong(g, 3);
  const fs = p.pose.map((x) => frame('a', x));
  const skala = skalaSet(fs, [{ id: 'a', kepala: p.kepala, skala: 1 }]).get('a');
  for (const tajam of [false, true]) {
    for (const f of [...fs, ...fs.map(cerminkan)]) {
      const sel = gambarSel(g, f, skala, ANGKA, tajam);
      const b = batasSel(sel);
      assert.equal(b.bawah, 120);
      assert.ok(Math.abs(batasKepala(sel, b.atas + 15) - 64) <= 0.5);
    }
    const tegak = batasSel(gambarSel(g, fs[1], skala, ANGKA, tajam));
    assert.ok(Math.abs(tegak.bawah - tegak.atas + 1 - 96) <= 1);
    const geser = batasSel(gambarSel(g, { ...fs[1], dx: 3, dy: -2 }, skala, ANGKA, tajam));
    assert.equal(geser.bawah, 118);
    assert.equal(geser.kiri, tegak.kiri + 3);
  }
});

test('frame kosong, piksel samar, dan bintik lepas diabaikan', () => {
  const g = berjajar(2, [RAPAT, null, LANGKAH], 1200, 600);
  const bersih = potong(berjajar(2, [RAPAT, null, LANGKAH], 1200, 600), 3);
  kotak(g, 600, 300, 5, 5); // bintik di tengah
  kotak(g, 195, 500, 6, 6); // bintik di bawah kaki
  kotak(g, 0, 560, 1200, 20, 20); // kabut hampir transparan
  assert.equal(analisis(g).tebakan, 2);
  const p = potong(g, 3);
  assert.equal(p.pose.length, 2);
  assert.deepEqual(p.pose.map((x) => x.ukur), bersih.pose.map((x) => x.ukur));
  assert.equal(potong(kanvas(300, 200), 3).pose.length, 0);
  assert.equal(ukurPose(kanvas(30, 20)), null);
});

test('rambut mencuat tidak mengubah lebar kepala', () => {
  const [a, b] = potong(berjajar(3, [RAPAT, { mencuat: true }], 1200, 600), 2).pose.map((p) => p.ukur);
  assert.ok(Math.abs(a.kepala / b.kepala - 1) < 0.05, `${a.kepala} ${b.kepala}`);
  assert.ok(Math.abs(b.tengah - 900) < 4, String(b.tengah));
});

test('skala manual gambar sumber: perbandingan berubah, yang tertinggi tetap 96', () => {
  const ukur = { atas: 0, bawah: 200 };
  const f = [{ s: 'a', ukur }, { s: 'b', ukur }];
  const s = skalaSet(f, [{ id: 'a', kepala: 50, skala: 1 }, { id: 'b', kepala: 50, skala: 1.1 }]);
  assert.ok(Math.abs(s.get('b') * 200 - 96) < 1e-9);
  assert.ok(Math.abs(s.get('b') / s.get('a') - 1.1) < 1e-9);
});

test('dua peringatan: latar tidak transparan dan terpotong di tepi', () => {
  const baik = analisis(berjajar(2, [RAPAT, LANGKAH]));
  assert.deepEqual([baik.latar, baik.tepi], [false, false]);
  const putih = kanvas(300, 200);
  kotak(putih, 0, 0, 300, 200);
  assert.deepEqual([analisis(putih).latar, analisis(putih).tepi], [true, false]);
  assert.ok(Number.isFinite(potong(putih, 2).kepala));
  const potongan = kanvas(400, 400);
  orang(potongan, 20, 40, 2);
  assert.deepEqual([analisis(potongan).latar, analisis(potongan).tepi], [false, true]);
});

test('lembar: ukuran, urutan baris, dan nama berkas', () => {
  const warna = (v) => new Uint8ClampedArray(SEL * SEL * 4).fill(v);
  const isi = Object.fromEntries(BARIS.map((a, i) => [a, [warna(10 * (i + 1)), warna(100 + i)]]));
  assert.deepEqual(BARIS, ['bawah', 'kiri', 'kanan', 'atas']);
  const l = buatLembar(isi, 6);
  assert.deepEqual([l.w, l.h], [768, 512]);
  BARIS.forEach((_, i) => {
    assert.equal(l.rgba[i * SEL * l.w * 4], 10 * (i + 1));
    assert.equal(l.rgba[(i * SEL * l.w + SEL) * 4], 100 + i);
    assert.equal(l.rgba[(i * SEL * l.w + 2 * SEL) * 4], 0);
  });
  assert.deepEqual([buatLembar({}, 4).w, buatLembar({}, 4).h], [512, 512]);
  assert.deepEqual([buatLembar(isi, 4, true).w, buatLembar(isi, 4, true).h], [512, 640]);
  assert.equal(namaLembar('x', 6), 'char_x_jalan6.png');
  assert.equal(namaLembar('x', 4), 'char_x_jalan4.png');
  assert.equal(namaLembar('x', 4, true), 'char_x.png');
});

test('angka diambil dari teks preset, kalau tidak ada pakai bawaan', () => {
  assert.deepEqual(angkaPreset(BAWAAN.find((p) => p.id === 'jalan6')), ANGKA);
  assert.deepEqual(angkaPreset({ gaya: 'Tinggi tubuh setara 90 px', teknis: 'kepala di x 60, kaki di y 118' }), { tinggi: 90, kepalaX: 60, kakiY: 118 });
  assert.deepEqual(angkaPreset(undefined), ANGKA);
});
