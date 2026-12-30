import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SISI, salahTitik, tempatkan, posisi, keKartu, dariKartu, warisi, acuanNormal, gambarPotret, kosongBawah,
  latarPadat, periksaPotret, namaPotret, pasBatas,
} from '../js/potret.js';
import { bacaBackup, dataKosong, tokohBaru, teksBackup } from '../js/model.js';

const TITIK = [[430, 420], [570, 424], [500, 180], [504, 640]];
const HITAM = [10, 10, 10];
// Potret karangan: kepala bulat telur, mata, dan bahu selebar gambar.
function wajah(w = 1000, h = 1000, { bahu = [0, w], latar = false } = {}) {
  const g = { rgba: new Uint8ClampedArray(w * h * 4), w, h };
  const titik = (x, y, warna) => g.rgba.set([...warna, 255], (y * w + x) * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (latar) titik(x, y, [240, 240, 240]);
    if (((x - 502) / 170) ** 2 + ((y - 410) / 230) ** 2 <= 1) titik(x, y, [220, 170, 140]);
    if (y >= 700 && x >= bahu[0] && x < bahu[1]) titik(x, y, [60, 80, 160]);
    if (y >= 600 && y < 700 && x >= 440 && x < 560) titik(x, y, [220, 170, 140]);
    for (const [mx, my] of TITIK.slice(0, 2)) if ((x + 0.5 - mx) ** 2 + (y + 0.5 - my) ** 2 <= 400) titik(x, y, HITAM);
  }
  return g;
}
const letakDari = (rgba) => {
  let [n, sx, sy, atas] = [0, 0, 0, SISI];
  for (let i = 0; i < SISI * SISI; i++) {
    if (rgba[i * 4 + 3] < 128) continue;
    atas = Math.min(atas, Math.floor(i / SISI));
    if (rgba[i * 4] < 60 && rgba[i * 4 + 2] < 60) { n++; sx += (i % SISI) + 0.5; sy += Math.floor(i / SISI) + 0.5; }
  }
  return { x: sx / n, y: sy / n, atas };
};

test('empat titik: hasil gambar masuk toleransi untuk berbagai ukuran sumber', () => {
  const g = wajah();
  const t = tempatkan(TITIK);
  const l = letakDari(gambarPotret(g, t));
  assert.ok(Math.abs(l.x - 247) <= 1 && Math.abs(l.y - 185) <= 1, `${l.x} ${l.y}`);
  const p = posisi(TITIK, t);
  assert.ok(Math.abs(p.kepala - 220) < 1e-9);
  assert.ok(Math.abs(l.atas - p.rambut) <= 1);
  assert.deepEqual(periksaPotret({ letak: p, bawah: 0, latar: false }), []);
  // Sumber kecil (diperbesar) memakai rumus yang sama.
  const kecil = TITIK.map((q) => q.map((v) => v / 4));
  const q = posisi(kecil, tempatkan(kecil));
  assert.ok(Math.abs(q.x - 247) < 1e-9 && Math.abs(q.y - 185) < 1e-9 && Math.abs(q.kepala - 220) < 1e-9);
});

test('warna tidak berubah', () => {
  const rgba = gambarPotret(wajah(), tempatkan(TITIK));
  const i = (150 * SISI + 247) * 4;
  assert.deepEqual([...rgba.subarray(i, i + 4)], [220, 170, 140, 255]);
});

test('titik yang tidak masuk akal ditolak', () => {
  assert.equal(salahTitik(TITIK), '');
  const [a, b, r, d] = TITIK;
  assert.match(salahTitik([a, b, d, r]), /Urutannya/);
  assert.match(salahTitik([a, a, r, d]), /berdekatan/);
});

test('sisi terpotong memudar, sisi yang utuh tidak disentuh', () => {
  const alpha = (rgba, x, y = 450) => rgba[(y * SISI + x) * 4 + 3];
  const t = tempatkan(TITIK);
  const penuh = gambarPotret(wajah(), t);
  const [kiri, kanan] = [Math.ceil(t.x), Math.floor(t.x + 1000 * t.skala)];
  assert.ok(kiri > 0 && kanan < SISI, 'tepi sumber ada di dalam kanvas');
  for (const [mulai, arah] of [[kiri, 1], [kanan - 1, -1]]) {
    const a = Array.from({ length: 60 }, (_, i) => alpha(penuh, mulai + arah * i));
    assert.ok(a[0] < 10 && a[59] === 255, a.join());
    for (let i = 1; i < 60; i++) assert.ok(a[i] >= a[i - 1] && a[i] - a[i - 1] <= 12, a.join());
  }
  // Terpotong oleh tepi kanvas.
  const besar = gambarPotret(wajah(), { ...t, x: -40, skala: 0.6 });
  assert.ok(alpha(besar, 0) < 10 && alpha(besar, SISI - 1) < 10 && alpha(besar, 100) === 255);
  // Bahu tidak menyentuh tepi: tetap utuh.
  const utuh = gambarPotret(wajah(1000, 1000, { bahu: [100, 900] }), t);
  assert.equal(alpha(utuh, Math.ceil(100 * t.skala + t.x) + 1), 255);
});

test('ekspresi memakai penempatan normal bila ukuran sumber sama', () => {
  const geser = tempatkan(TITIK);
  geser.x += 3;
  const normal = JSON.parse(JSON.stringify(keKartu({ w: 1000, h: 1000 }, TITIK, geser)));
  const sama = warisi(normal, { w: 1000, h: 1000 });
  const [a, b] = [gambarPotret(wajah(), dariKartu(normal).tempat), gambarPotret(wajah(), sama.tempat)];
  assert.deepEqual(a, b);
  const acuan = acuanNormal(normal);
  assert.ok(Math.abs(acuan.x - 250) < 0.1);
  assert.deepEqual(periksaPotret({ letak: posisi(sama.titik, sama.tempat), bawah: 0, latar: false, normal: acuan }), []);
  // Ukuran lain: harus diketuk, lalu disamakan dengan normal.
  assert.equal(warisi(normal, { w: 1200, h: 1000 }), null);
  const lain = TITIK.map(([x, y]) => [x * 1.5 + 20, y * 1.5]);
  const p = posisi(lain, tempatkan(lain, acuan));
  assert.ok(Math.abs(p.x - acuan.x) < 1e-6 && Math.abs(p.y - acuan.y) < 1e-6 && Math.abs(p.kepala - acuan.kepala) < 1e-6);
});

test('peringatan potret', () => {
  const baik = { x: 247, y: 185, kepala: 220, rambut: 60 };
  const cek = (letak, lain = {}) => periksaPotret({ letak: { ...baik, ...letak }, bawah: 0, latar: false, ...lain });
  assert.equal(cek({ x: 253, y: 179, kepala: 228 }, { bawah: 60 }).length, 0);
  assert.match(cek({ y: 192 })[0], /Garis mata/);
  assert.match(cek({ x: 240 })[0], /Tengah kedua mata/);
  assert.match(cek({ kepala: 229 })[0], /Tinggi kepala/);
  assert.match(cek({}, { bawah: 61 })[0], /kosong 61/);
  assert.match(cek({}, { latar: true })[0], /transparan/);
  assert.equal(cek({ x: 251, kepala: 223 }, { normal: baik }).length, 0);
  assert.match(cek({ x: 252 }, { normal: baik })[0], /dari normal/);
  assert.match(cek({ kepala: 224 }, { normal: baik })[0], /1,8%/);

  assert.equal(latarPadat(wajah()), false);
  assert.equal(latarPadat(wajah(1000, 1000, { latar: true })), true);
  const t = tempatkan(TITIK);
  assert.ok(Math.abs(kosongBawah(gambarPotret(wajah(), t)) - (SISI - (1000 * t.skala + t.y))) <= 1);
});

test('nama berkas dan batas ukuran', async () => {
  assert.equal(namaPotret('arka', 'normal', null), 'arka_normal.webp');
  assert.equal(namaPotret('arka', 'marah', 2), 'arka_s2_marah.webp');
  const buat = async (q) => ({ size: q * 200_000, q });
  assert.equal((await pasBatas(buat)).q, 0.6);
  assert.equal((await pasBatas(async (q) => ({ size: 9e6, q }))).q, 0.3);
  assert.equal((await pasBatas(async (q) => ({ size: 10, q }))).q, 0.92);
});

test('penempatan dan nomor skin ikut backup, data lama tetap sah, isi rusak ditolak', () => {
  const d = dataKosong();
  d.characters.push(tokohBaru('karangan', 'Karangan'));
  assert.doesNotThrow(() => bacaBackup(teksBackup(d)));
  const p = d.characters[0].appearances[0];
  p.portraitNormal = keKartu({ w: 1000, h: 1000 }, TITIK, tempatkan(TITIK));
  p.skinNo = 2;
  assert.deepEqual(bacaBackup(teksBackup(d)).characters[0].appearances[0], p);
  p.skinNo = 0;
  assert.throws(() => bacaBackup(teksBackup(d)), /nomor skin/);
  p.skinNo = null;
  p.portraitNormal = { w: 1 };
  assert.throws(() => bacaBackup(teksBackup(d)), /penempatan potret/);
});
