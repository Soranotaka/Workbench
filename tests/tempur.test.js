import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT } from '../js/format.js';
import {
  drafTempurBaru, namaTempur, namaBaris, namaPose, punyaTitik, potongTempur, barisTujuan, pasangPose, rapikanSumber, skalaLembar, titikKaki,
  selTempur, sentuhTepi, periksaBaris, lembarTempur, persenSel, teksTitik, asetTempur, barisMaks,
} from '../js/tempur.js';

const kanvas = (w, h) => ({ rgba: new Uint8ClampedArray(w * h * 4), w, h });
function kotak(g, x0, y0, w, h, warna = [200, 100, 50, 255]) {
  for (let y = Math.max(0, y0); y < Math.min(g.h, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(g.w, x0 + w); x++) g.rgba.set(warna, (y * g.w + x) * 4);
}
// Tokoh k kali: kepala 40, leher 16, badan 44, tinggi 120 (kaki di alas). Rebah: 120×36.
function orang(g, cx, alas, k, pose = 'tegak') {
  if (pose === 'rebah') return kotak(g, cx - 60 * k, alas - 36 * k, 120 * k, 36 * k);
  const t = pose === 'runduk' ? 20 * k : 50 * k; // panjang kaki
  const y = alas - t - 70 * k;
  kotak(g, cx - 20 * k, y, 40 * k, 34 * k);
  kotak(g, cx - 8 * k, y + 34 * k, 16 * k, 8 * k);
  kotak(g, cx - 22 * k, y + 42 * k, 44 * k, 28 * k);
  return kotak(g, cx - 14 * k, y + 70 * k, 28 * k, t);
}
// daftar: baris berisi pose; naik: jarak dari tanah dalam piksel sumber.
function kisi(daftar, k = 1, pitch = 160 * k) {
  const g = kanvas(pitch * 4, pitch * daftar.length);
  daftar.forEach((r, b) => r.forEach((p, i) => {
    const [pose, naik = 0] = [p].flat();
    if (pose) orang(g, pitch * i + pitch / 2, pitch * (b + 1) - 10 * k - naik, k, pose);
  }));
  return g;
}
const EMPAT = Array(4).fill('tegak');
const PENUH = [EMPAT, EMPAT, ['tegak', 'runduk', 'runduk', 'tegak'], ['tegak', 'runduk', 'rebah', 'runduk']];
function batas(rgba, sel) {
  const b = { atas: sel, bawah: -1, kiri: sel, kanan: -1 };
  for (let y = 0; y < sel; y++) for (let x = 0; x < sel; x++) {
    if (rgba[(y * sel + x) * 4 + 3] < 128) continue;
    b.atas = Math.min(b.atas, y); b.bawah = Math.max(b.bawah, y); b.kiri = Math.min(b.kiri, x); b.kanan = Math.max(b.kanan, x);
  }
  return { ...b, tinggi: b.bawah - b.atas + 1 };
}
const draf = (jenis = 'tokoh_tempur', kartu = { id: 'a' }) => drafTempurBaru(jenis, kartu, 'p1');
function isi(d, id, g, baris = 0, jumlah) {
  const s = { id, mulai: baris, w: g.w, h: g.h, skala: 1 };
  d.sumber.push(s);
  pasangPose(d, s, potongTempur(g, jumlah, FORMAT[d.jenis].kolom, barisMaks(d.jenis)));
  return s;
}
const gambarkan = (d, g, f) => selTempur(g, f, skalaLembar(d).get(f.s), d.sel, false, FORMAT[d.jenis].pemilik === 'monster');

test('kisi penuh 4×4: baris tumbang tidak tergabung, semua frame masuk barisnya', () => {
  const p = potongTempur(kisi([EMPAT, EMPAT, EMPAT, Array(4).fill('rebah')]), null, 4, 4);
  assert.deepEqual(p.baris.map((b) => b.jumlah), [4, 4, 4, 4]);
  assert.equal(p.pose.length, 16);
  const d = draf();
  isi(d, 'g', kisi(PENUH), 2); // mulai baris 3, tetapi 4 baris: digeser supaya muat
  assert.deepEqual(d.frame.map((r) => r.length), [4, 4, 4, 4]);
  assert.deepEqual([barisTujuan(2, 1, 4), barisTujuan(3, 2, 4), barisTujuan(1, 4, 8)], [2, 2, 1]);
});

test('baris yang posenya menempel memakai garis dari baris yang jelas; pose tunggal lebar tidak dipecah', () => {
  const g = kisi([EMPAT, EMPAT]);
  kotak(g, 80, 200, 160, 4); // senjata menyambungkan pose 1 dan 2 di baris 2
  const p = potongTempur(g, null, 4, 4);
  assert.deepEqual(p.baris.map((b) => b.jumlah), [4, 4]);
  p.baris[1].garis.slice(1, -1).forEach((x, i) => assert.ok(Math.abs(x - 160 * (i + 1)) <= 40, String(x)));
  const satu = kanvas(300, 200);
  orang(satu, 150, 150, 2, 'rebah');
  assert.equal(potongTempur(satu, null, 4, 4).pose.length, 1);
  assert.equal(potongTempur(kanvas(50, 50), null, 4, 4).pose.length, 0);
});

test('satu skala untuk seluruh lembar: merunduk dan rebah tetap pendek', () => {
  const d = draf();
  const g = kisi(PENUH, 2);
  isi(d, 'g', g);
  assert.equal(skalaLembar(d).size, 1);
  const tinggi = (b, k) => batas(gambarkan(d, g, d.frame[b][k]), 128).tinggi;
  assert.ok(Math.abs(tinggi(0, 0) - 96) <= 1);
  assert.ok(Math.abs(tinggi(2, 1) - 72) <= 1); // 90 dari 120
  assert.ok(Math.abs(tinggi(3, 2) - 28.8) <= 1.5); // 36 dari 120
});

test('gambar sumber beda ukuran disamakan: lewat kepala, dan lewat luas tubuh bila rebah', () => {
  const d = draf();
  const [a, b, c] = [kisi([EMPAT], 1), kisi([['runduk', 'runduk', 'runduk', 'runduk']], 3), kisi([['rebah']], 2)];
  isi(d, 'a', a);
  isi(d, 'b', b, 1);
  const s = isi(d, 'c', c, 3);
  const skala = skalaLembar(d);
  assert.ok(Math.abs((skala.get('b') * 3) / skala.get('a') - 1) < 0.02);
  assert.ok(Math.abs((skala.get('c') * 2) / skala.get('a') - 1) < 0.25, 'rebah tidak mengecil karena "kepala" yang lebar');
  s.skala = 1.1;
  const baru = skalaLembar(d);
  assert.equal(baru.get('a'), skala.get('a'));
  assert.ok(Math.abs(baru.get('c') / skala.get('c') - 1.1) < 1e-9);
});

test('monster: tinggi tubuh bisa diisi, patokan baris pertama yang berisi', () => {
  const d = drafTempurBaru('monster_dasar', { id: 'mon_x', role: 'biasa' }, 'dasar');
  assert.deepEqual([d.sel, d.tinggi, d.n], [96, 72, 4]);
  const g = kisi([EMPAT], 2);
  isi(d, 'g', g, 1);
  d.tinggi = 60;
  assert.ok(Math.abs(batas(gambarkan(d, g, d.frame[1][0]), 96).tinggi - 60) <= 1);
});

test('titik kaki tiap ukuran sel: tokoh menurut kaki, monster menurut lebar tubuh, juga saat dibalik', () => {
  assert.deepEqual([96, 128, 256].map((s) => titikKaki(s)), [{ x: 48, y: 90 }, { x: 64, y: 120 }, { x: 128, y: 240 }]);
  const g = kisi([EMPAT], 3);
  kotak(g, 240, 250, 90, 10); // senjata ke kanan pada pose 1
  for (const [jenis, sel, role] of [['tokoh_tempur', 128, ''], ['monster_dasar', 96, 'biasa'], ['monster_dasar', 128, 'mini bos'], ['bos_tempur', 256, 'bos']]) {
    const d = drafTempurBaru(jenis, { id: 'x', role }, 'dasar');
    assert.equal(d.sel, sel);
    isi(d, 'g', g);
    for (const balik of [false, true]) {
      const r = gambarkan(d, g, { ...d.frame[0][0], balik });
      const b = batas(r, sel);
      assert.equal(b.bawah, sel * 0.9375);
      const kaki = Array.from({ length: sel }, (_, x) => x).filter((x) => r[(b.bawah * sel + x) * 4 + 3] >= 128);
      const tengahKaki = (kaki[0] + kaki.at(-1) + 1) / 2;
      if (jenis === 'tokoh_tempur') assert.ok(Math.abs(tengahKaki - sel / 2) <= 0.5);
      else assert.ok(Math.abs((b.kiri + b.kanan + 1) / 2 - sel / 2) <= 1);
      assert.equal(b.kanan - tengahKaki > tengahKaki - b.kiri, !balik, 'senjata ikut berbalik');
    }
    assert.equal(batas(gambarkan(d, g, { ...d.frame[0][1], dx: 3, dy: -2 }), sel).bawah, sel * 0.9375 - 2);
  }
});

test('frame melompat menjaga jarak dari tanah baris sumbernya', () => {
  const d = draf();
  const g = kisi([['tegak', ['tegak', 20], 'tegak', 'tegak'], EMPAT], 1);
  isi(d, 'g', g);
  const f = d.frame[0][1];
  assert.equal(batas(gambarkan(d, g, f), 128).bawah, 120);
  assert.equal(batas(gambarkan(d, g, { ...f, udara: true }), 128).bawah, 120 - 16); // 20 px × 0,8
  assert.equal(batas(gambarkan(d, g, { ...d.frame[1][0], udara: true }), 128).bawah, 120);
});

// Tubuh melompat 140×60 dengan satu kaki di ujung kiri atau kanannya.
function lompatan(ujung) {
  const g = kisi([['tegak', null, 'tegak', 'tegak']], 1, 200);
  kotak(g, 230, 70, 140, 60);
  kotak(g, ujung === 'kiri' ? 230 : 358, 130, 12, 30);
  return g;
}

test('pose melompat dengan satu kaki di ujung tubuh tidak terpotong', () => {
  for (const [jenis, role] of [['tokoh_tempur', ''], ['monster_dasar', 'biasa'], ['monster_dasar', 'bos'], ['bos_tempur', 'bos']]) {
    for (const ujung of ['kiri', 'kanan']) {
      const g = lompatan(ujung);
      const d = drafTempurBaru(jenis, { id: 'x', role }, 'dasar');
      isi(d, 'g', g);
      const f = d.frame[0][1];
      const lebar = 140 * skalaLembar(d).get('g');
      for (const balik of [false, true]) for (const udara of [false, true]) {
        const r = gambarkan(d, g, { ...f, balik, udara });
        const b = batas(r, d.sel);
        const di = `${jenis} ${d.sel} ${ujung} ${balik} ${udara}`;
        assert.ok(Math.abs(b.kanan - b.kiri + 1 - lebar) <= 1.5, di);
        assert.equal(sentuhTepi(r, d.sel), false, di);
        if (jenis !== 'tokoh_tempur') assert.ok(Math.abs((b.kiri + b.kanan + 1) / 2 - d.sel / 2) <= 1, di);
        const g2 = batas(gambarkan(d, g, { ...f, balik, udara, dx: 4, dy: -3 }), d.sel);
        assert.deepEqual([g2.bawah, g2.atas], [b.bawah - 3, b.atas - 3], 'geseran manual tetap berlaku');
        if (b.kanan + 4 < d.sel) assert.equal(g2.kiri, b.kiri + 4);
      }
    }
  }
});

test('geser otomatis juga ke atas dan bawah; yang tidak muat dibiarkan', () => {
  const d = draf();
  const g = kisi([EMPAT], 1);
  kotak(g, 76, 0, 6, 60); // senjata tinggi di atas kepala: tubuh menjadi 150 px, patokan 120 px
  isi(d, 'g', g);
  const f = d.frame[0][0];
  d.tinggi = 100; // tinggi pose ini 125 px: muat, tetapi dari titik kaki lewat 4 px di atas
  assert.equal(sentuhTepi(gambarkan(d, g, f), 128), false);
  d.tinggi = 110; // tinggi pose ini 137 px, tidak muat
  assert.equal(batas(gambarkan(d, g, f), 128).bawah, 120);
});

test('sentuh tepi sel', () => {
  for (const sel of [96, 128, 256]) {
    const g = kanvas(sel, sel);
    kotak(g, 1, 1, sel - 2, sel - 2);
    assert.equal(sentuhTepi(g.rgba, sel), false);
    for (const [x, y] of [[0, 5], [sel - 1, 5], [5, 0], [5, sel - 1]]) {
      const h = kanvas(sel, sel);
      kotak(h, x, y, 1, 1);
      assert.equal(sentuhTepi(h.rgba, sel), true);
    }
  }
});

test('potong ulang mengganti frame di tempatnya; sumber tak terpakai dibuang; baris jurus bertambah', () => {
  const d = draf('tokoh_jurus');
  assert.equal(d.n, 1);
  const g = kisi([EMPAT, EMPAT, EMPAT, EMPAT, EMPAT, EMPAT]);
  const s = isi(d, 'g', g);
  assert.equal(d.n, 6);
  isi(d, 'h', kisi([EMPAT]), 0);
  pasangPose(d, s, potongTempur(g, [2, 4, 4, 4, 4, 4], 4, 8));
  assert.deepEqual(d.frame[0].map((f) => f.s), ['g', 'g', 'h', 'h', 'h', 'h']);
  d.frame = d.frame.map((r) => r.filter((f) => f.s !== 'g'));
  assert.deepEqual(rapikanSumber(d), ['g']);
  assert.deepEqual(d.sumber.map((x) => x.id), ['h']);
  d.frame[1] = d.frame[0].splice(0, 1);
  d.n = 3;
  assert.deepEqual(periksaBaris(d), { kosong: [2], kurang: [[0, 3], [1, 1]], lengkap: [] });
});

test('nama berkas, nama baris, dan titik serang', () => {
  assert.equal(namaTempur('tokoh_tempur', 'a'), 'char_a_battle.webp');
  assert.equal(namaTempur('tokoh_tempur', 'a', 2), 'char_a_s2_battle.webp');
  assert.equal(namaTempur('tokoh_jurus', 'a', 2), 'char_a_s2_skill.webp');
  assert.equal(namaTempur('monster_dasar', 'mon_b'), 'mon_b.png');
  assert.equal(namaTempur('monster_dasar', 'raja'), 'mon_raja.png');
  assert.equal(namaTempur('monster_jurus', 'mon_b'), 'mon_b_skill.webp');
  assert.equal(namaTempur('bos_tempur', 'mon_b'), 'mon_b_battle.webp');
  assert.equal(namaTempur('bos_jurus', 'mon_b'), 'mon_b_skill.webp');
  assert.equal(namaBaris('monster_jurus', 1, { skills: 'Cakar\nTerkam' }), 'Terkam');
  assert.equal(namaBaris('tokoh_jurus', 1, {}), 'Jurus 2');
  assert.equal(namaPose('bos_jurus', 0, 5), 'Kena');
  assert.equal(namaPose('monster_dasar', 1, 3), 'Kena');
  assert.deepEqual([0, 1, 2, 3].map((b) => punyaTitik('monster_dasar', b)), [false, true, false, false]);
  assert.deepEqual([punyaTitik('tokoh_tempur', 1), punyaTitik('bos_tempur', 0), punyaTitik('bos_jurus', 7)], [false, false, true]);
  assert.equal(teksTitik({ x: persenSel(0.23456), y: persenSel(1.2) }), 'x 23.5%, y 100%');
});

test('lembar: ukuran dan letak sel', () => {
  const s = new Uint8ClampedArray(256 * 256 * 4).fill(9);
  const l = lembarTempur([[], [s, s]], 6, 256);
  assert.deepEqual([l.w, l.h], [1536, 512]);
  assert.equal(l.rgba[(256 * l.w + 256) * 4], 9);
  assert.equal(l.rgba[(256 * l.w + 512) * 4], 0);
  assert.equal(l.rgba[0], 0);
});

test('aset yang dicatat: pose dari baris lengkap, atau satu aset lembar', () => {
  const data = { assets: [] };
  const v = (...x) => asetTempur(data, ...x).map((a) => `${a.kind}:${a.variant}`);
  assert.deepEqual(v('tokoh_tempur', 'a', 'p1', [1]), ['combat:ancang', 'combat:tahan', 'combat:ayun', 'combat:kena']);
  assert.deepEqual(v('monster_dasar', 'b', 'dasar', [0]), ['combat:dasar']);
  assert.deepEqual(v('bos_jurus', 'b', 'dasar', [0]), ['skill:jurus_bos']);
  assert.deepEqual(v('bos_jurus', 'b', 'dasar', []), []);
  data.assets.push({ ownerId: 'a', appearance: 'p1', kind: 'combat', variant: 'lembar_4x4' }, { ownerId: 'b', appearance: 'dasar', kind: 'combat', variant: 'dasar' });
  assert.deepEqual(v('tokoh_tempur', 'a', 'p1', [1]), ['combat:lembar_4x4']);
  assert.deepEqual(v('bos_tempur', 'b', 'dasar', [0]), ['combat:bos']);
});
