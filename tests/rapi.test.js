import test from 'node:test';
import assert from 'node:assert/strict';
import { keMono, puncak, tepiBunyi, lufs, sambungUlang, olah, lajuBit, periksaBatas } from '../js/rapi.js';
import { buatanSendiri, masukKredit, pakaiBerkas, pakaiResep, namaBerkasRapi, ASAL_REKAMAN, ASAL_SENDIRI } from '../js/suara.js';
import { LAJU } from '../js/efek.js';

const nada = (detik, amp = 0.5, hz = 997) => Float32Array.from({ length: Math.round(detik * LAJU) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / LAJU));

test('mono adalah rata-rata saluran', () => {
  assert.deepEqual([...keMono([Float32Array.of(1, 0), Float32Array.of(0, -1)])], [0.5, -0.5]);
});

test('hening di tepi dibuang, hening total dibiarkan', () => {
  const s = new Float32Array(LAJU);
  s.set(nada(0.2), 0.4 * LAJU);
  const [a, b] = tepiBunyi(s);
  assert.ok(Math.abs(a / LAJU - 0.38) < 0.005 && Math.abs(b / LAJU - 0.62) < 0.005);
  assert.deepEqual(tepiBunyi(new Float32Array(100)), [0, 100]);
});

test('LUFS: sinus 997 Hz puncak penuh sekitar -3', () => {
  assert.ok(Math.abs(lufs(nada(3, 1)) + 3.01) < 0.1);
  assert.equal(lufs(nada(0.2)), null);
  assert.equal(lufs(new Float32Array(LAJU)), null);
});

test('potong, pudar, dan samakan keras', () => {
  const asli = nada(1, 0.1);
  const { sampel } = olah(asli, { awal: 0, akhir: LAJU / 2, masuk: 0.1, keluar: 0.1, samakan: true });
  assert.equal(sampel.length, LAJU / 2);
  assert.equal(sampel[0], 0);
  assert.ok(Math.abs(puncak(sampel) - 10 ** (-2 / 20)) < 0.001);
  assert.ok(puncak(sampel.subarray(0, 480)) < 0.1);
  assert.ok(Math.abs(puncak(asli) - 0.1) < 0.001, 'sumber tidak berubah');
  assert.ok(puncak(olah(asli, {}).sampel) < 0.11, 'tanpa samakan, keras tetap');
});

test('sasaran LUFS dipakai, dan ditahan oleh puncak', () => {
  const r = olah(nada(3, 0.8), { samakan: true, sasaranLufs: -20 });
  assert.ok(Math.abs(r.lufs + 20) < 0.2);
  assert.equal(r.kurangKeras, false);
  const tajam = nada(3, 0.01);
  tajam[LAJU] = 1;
  const s = olah(tajam, { samakan: true, sasaranLufs: -20 });
  assert.equal(s.kurangKeras, true);
  assert.ok(puncak(s.sampel) <= 10 ** (-2 / 20) + 0.001);
});

test('sambung ulang: akhir menyatu dengan awal', () => {
  const lereng = Float32Array.from({ length: LAJU }, (_, i) => i / LAJU);
  const s = sambungUlang(lereng, 0.2);
  assert.equal(s.length, LAJU * 0.8);
  assert.ok(Math.abs(s.at(-1) - s[0]) < 0.001);
  assert.equal(sambungUlang(lereng, 9).length, LAJU - Math.floor(LAJU / 3));
});

test('laju bit mengikuti batas ukuran', () => {
  assert.equal(lajuBit(1, 60000), 64000);
  assert.equal(lajuBit(40, 300000), 54000);
  assert.equal(lajuBit(100, 60000), 24000);
  assert.equal(lajuBit(10, undefined), 64000);
});

test('peringatan batas, termasuk seruan bos', () => {
  const b = { maksByte: 60000, maksDetik: 0.8, maksDetikBos: 1.5 };
  assert.deepEqual(periksaBatas(b, { detik: 0.8, byte: 100 }), []);
  assert.match(periksaBatas(b, { detik: 1.2 })[0], /bos/);
  assert.match(periksaBatas(b, { detik: 2 })[0], /Terlalu panjang/);
  assert.match(periksaBatas(b, { byte: 70000 })[0], /60 KB/);
  assert.match(periksaBatas({ minDetik: 5 }, { detik: 2 })[0], /pendek/);
  assert.deepEqual(periksaBatas(undefined, { detik: 9 }), []);
});

test('rekaman sendiri tidak masuk kredit; berkas luar menghapus resep', () => {
  const s = { id: 'a', status: 'belum', resep: { v: 1 }, sumber: ASAL_SENDIRI };
  pakaiBerkas(s, 'a.ogg', { rekaman: true });
  assert.equal(s.resep, undefined);
  assert.equal(s.sumber, ASAL_REKAMAN);
  assert.equal(s.status, 'bahan');
  assert.equal(buatanSendiri(s), true);
  assert.equal(masukKredit(s), false);
  pakaiBerkas(s, 'b.ogg');
  assert.equal(s.sumber, '');
  assert.equal(masukKredit(s), true);
  const r = { id: 'b', sumber: ASAL_REKAMAN };
  pakaiResep(r, { v: 1 }, 'b.ogg');
  assert.equal(r.sumber, ASAL_SENDIRI);
  const luar = { id: 'c', status: 'selesai', pembuat: 'X', lisensi: 'cc0', sumber: 'Situs' };
  pakaiBerkas(luar, 'c.ogg', { rekaman: true, gantiAsal: true });
  assert.deepEqual([luar.pembuat, luar.lisensi, luar.sumber, luar.status], ['', '', ASAL_REKAMAN, 'selesai']);
});

test('nama berkas hasil selalu .ogg', () => {
  assert.equal(namaBerkasRapi({ id: 'sf_01', berkas: 'sf_koin.wav' }), 'sf_koin.ogg');
  assert.equal(namaBerkasRapi({ id: 'sf_01', berkas: '' }), 'sf_01.ogg');
  assert.equal(namaBerkasRapi(null, 'a/b:c.mp3'), 'a_b_c.ogg');
  assert.equal(namaBerkasRapi(null, '  '), 'suara.ogg');
});
