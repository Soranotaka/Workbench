import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEL, BARIS, ANGKA, angkaPreset, analisis, potong, ukurPose, skalaSet, cerminkan, gambarSel, periksaFrame, bersihkan, buatLembar, namaLembar,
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

// Dua baris pose; topi: pita terpisah sedikit di atas kepala.
function duaBaris(daftar, { topi = false, syal = false } = {}) {
  const g = kanvas(1000, 900);
  daftar.forEach((isi, b) => isi.forEach((o, i) => {
    const [cx, atas] = [(1000 / isi.length) * (i + 0.5), 60 + b * 430];
    orang(g, cx, atas, 2, o);
    if (topi) kotak(g, cx - 40, atas - 40, 80, 32);
    if (syal) kotak(g, cx + 60, atas + 150, 30, 40);
  }));
  return g;
}

test('dua baris: urut kiri ke kanan lalu atas ke bawah, topi dan syal tidak terpecah', () => {
  for (const hiasan of [{}, { topi: true }, { topi: true, syal: true }]) {
    const g = duaBaris([[LANGKAH, RAPAT, LANGKAH], [RAPAT, LANGKAH]], hiasan);
    assert.equal(analisis(g).tebakanBaris, 2);
    const p = potong(g);
    assert.deepEqual(p.baris.map((b) => b.jumlah), [3, 2]);
    assert.equal(p.pose.length, 5);
    const urut = p.pose.map((x) => [x.y0 > 0 ? 1 : 0, Math.round(x.ukur.tengah)]);
    assert.deepEqual(urut.map(([b]) => b), [0, 0, 0, 1, 1]);
    [167, 500, 833, 250, 750].forEach((x, i) => assert.ok(Math.abs(urut[i][1] - x) <= 3, `${urut[i]}`));
    if (hiasan.topi) assert.equal(p.pose[3].ukur.atas, 450);
    // Sel hanya memuat barisnya sendiri.
    const skala = skalaSet(p.pose.map((x) => frame('a', x)), [{ id: 'a', kepala: p.kepala, skala: 1 }]).get('a');
    for (const x of p.pose) for (const tajam of [false, true]) {
      const b = batasSel(gambarSel(g, frame('a', x), skala, ANGKA, tajam));
      assert.equal(b.bawah, 120);
      assert.ok(b.bawah - b.atas <= 97, String(b.atas));
    }
  }
});

test('satu pose bertopi terpisah tetap satu baris; jumlah baris bisa diubah', () => {
  const g = berjajar(2, [RAPAT, LANGKAH]);
  kotak(g, 200, 5, 60, 28);
  assert.equal(analisis(g).tebakanBaris, 1);
  const rapat = duaBaris([[RAPAT, LANGKAH], [RAPAT, LANGKAH]]);
  kotak(rapat, 245, 100, 10, 500); // menyambungkan kedua baris
  assert.equal(potong(rapat).baris.length, 1);
  const p = potong(rapat, [2, 2]);
  assert.equal(p.pose.length, 4);
  assert.ok(p.baris[1].y0 > 380 && p.baris[1].y0 <= 490, String(p.baris[1].y0));
  assert.equal(potong(duaBaris([[RAPAT], [RAPAT]]), [0]).baris.length, 1);
});

test('frame draf lama tanpa batas baris tetap tergambar sama', () => {
  const g = berjajar(2, [RAPAT, LANGKAH]);
  const [{ y0, y1, ...lama }] = potong(g, 2).pose;
  assert.deepEqual([y0, y1], [0, g.h]);
  assert.deepEqual(gambarSel(g, frame('a', lama), 0.3), gambarSel(g, frame('a', { ...lama, y0, y1 }), 0.3));
});

test('peringatan frame hampir sama dan tinggi berbeda jauh', () => {
  const g = berjajar(3, [RAPAT, LANGKAH, RAPAT], 1200, 600);
  const p = potong(g, 3);
  const sel = (tambah = {}) => p.pose.map((x, i) => gambarSel(g, { ...frame('a', x), ...(i === 1 ? tambah : {}) }, 0.2));
  const a = periksaFrame(sel());
  assert.deepEqual(a.mirip, [[0, 2]]);
  assert.equal(a.tinggi, null);
  const b = periksaFrame(sel({ skala: 0.85 }));
  assert.ok(b.tinggi.beda > 8);
  assert.equal(b.tinggi.daftar.length, 3);
  assert.deepEqual(periksaFrame([]), { mirip: [], tinggi: null });
});

test('bersihkan: bintik dan pinggiran putih hilang, syal dan baju putih tetap', () => {
  const g = kanvas(600, 600);
  kotak(g, 198, 98, 204, 304, 255, [250, 250, 250]); // pinggiran putih 2 px
  kotak(g, 200, 100, 200, 300, 255, [90, 40, 30]);
  kotak(g, 200, 250, 60, 60, 255, [255, 255, 255]); // baju putih sampai ke tepi
  kotak(g, 420, 200, 20, 20, 255, [200, 30, 30]); // ujung syal lepas
  kotak(g, 20, 20, 4, 4); // bintik
  const asli = g.rgba.slice();
  const b = bersihkan(g);
  const a = (x, y) => b.rgba[(y * 600 + x) * 4 + 3];
  assert.deepEqual([a(21, 21), a(300, 98), a(401, 200), a(300, 401)], [0, 0, 0, 0]);
  assert.deepEqual([a(300, 101), a(430, 210), a(202, 280), a(230, 280)], [255, 255, 255, 255]);
  assert.deepEqual(g.rgba, asli, 'gambar asal tidak berubah');
});
