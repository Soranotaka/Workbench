import test from 'node:test';
import assert from 'node:assert/strict';
import { kemas, kePiksel, dariPiksel, teksKePiksel, pikselKeTeks, adalahPng } from '../js/gambar.js';
import { dataKosong, tokohBaru, teksBackup, bacaBackup, isiSama } from '../js/model.js';

// Byte acak semu yang tetap, supaya uji bisa diulang.
function acak(n) {
  let x = 12345;
  return Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) % 2147483648) >> 16);
}
const bungkus = async (n) => kePiksel(await kemas(acak(n)));
const baca = ({ rgba, sisi }) => dariPiksel(rgba, sisi, sisi);

test('kepala: WBB1, panjang big-endian, SHA-256, lalu isi', async () => {
  const paket = await kemas(new TextEncoder().encode('abc'));
  assert.equal(new TextDecoder().decode(paket.slice(0, 4)), 'WBB1');
  assert.deepEqual([...paket.slice(4, 8)], [0, 0, 0, 3]);
  assert.equal(Buffer.from(paket.slice(8, 40)).toString('hex'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(new TextDecoder().decode(paket.slice(40)), 'abc');
});

test('bit <-> piksel: 2 bit per kanal, bit tertinggi dulu, blok 2×2, alpha 255, sisa hitam', () => {
  const { sisi, rgba } = kePiksel(Uint8Array.of(0b00011011, 0b11000000));
  assert.equal(sisi, 4); // 8 simbol = 3 piksel data -> 2×2 piksel data -> 4×4
  assert.equal(sisi % 2, 0);
  const piksel = (x, y) => [...rgba.slice((y * sisi + x) * 4, (y * sisi + x) * 4 + 4)];
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) assert.deepEqual(piksel(x, y), [0, 85, 170, 255]);
});

test('bolak-balik untuk berbagai ukuran', async () => {
  for (const n of [0, 1, 2, 3, 5, 80, 1000, 30000]) assert.deepEqual(await baca(await bungkus(n)), acak(n), `n=${n}`);
});

test('geseran warna kecil dibulatkan ke tingkat terdekat', async () => {
  const g = await bungkus(500);
  g.rgba.forEach((v, i) => { if (i % 4 !== 3) g.rgba[i] = v + (i % 8 < 4 ? 30 : -30); });
  assert.deepEqual(await baca(g), acak(500));
});

test('data rusak ditolak', async () => {
  const g = await bungkus(3000);
  const { sisi, rgba } = g;
  const salinan = () => rgba.slice();

  const hitam = new Uint8ClampedArray(100 * 100 * 4);
  await assert.rejects(dariPiksel(hitam, 100, 100), /bukan gambar backup/);
  await assert.rejects(dariPiksel(hitam, 100, 50), /bukan gambar backup/);
  await assert.rejects(dariPiksel(new Uint8ClampedArray(16), 2, 2), /bukan gambar backup/);
  await assert.rejects(dariPiksel(rgba, sisi, sisi - 2), /bukan gambar backup/); // dipotong

  // Diperkecil separuh (satu piksel per blok).
  const kecil = new Uint8ClampedArray((sisi / 2) ** 2 * 4);
  for (let y = 0; y < sisi / 2; y++) {
    for (let x = 0; x < sisi / 2; x++) kecil.set(rgba.subarray((y * 2 * sisi + x * 2) * 4, (y * 2 * sisi + x * 2) * 4 + 4), (y * (sisi / 2) + x) * 4);
  }
  await assert.rejects(dariPiksel(kecil, sisi / 2, sisi / 2), /bukan gambar backup/);

  // Satu blok di tengah data berubah: SHA-256 tidak cocok.
  const ubah = salinan();
  const x = 10;
  const y = 10;
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ubah[((y + dy) * sisi + x + dx) * 4] ^= 255;
  await assert.rejects(dariPiksel(ubah, sisi, sisi), /tidak utuh/);

  // Separuh bawah hilang (jadi hitam).
  const separuh = salinan();
  separuh.fill(0, separuh.length / 2);
  await assert.rejects(dariPiksel(separuh, sisi, sisi), /tidak utuh/);

  // Kepala menyebut isi lebih panjang daripada yang muat.
  const paket = await kemas(acak(10));
  new DataView(paket.buffer).setUint32(4, 1e6);
  const p = kePiksel(paket);
  await assert.rejects(baca(p), /terpotong/);
});

test('isi utuh tapi bukan gzip ditolak', async () => {
  const g = await bungkus(100);
  await assert.rejects(pikselKeTeks(g.rgba, g.sisi, g.sisi), /tidak utuh/);
});

test('backup 63 tokoh -> gambar -> sama persis', async () => {
  const d = dataKosong();
  for (let i = 1; i <= 63; i++) d.characters.push(tokohBaru('karangan_' + i, 'Karangan é ' + i));
  const teks = teksBackup(d);
  const g = await teksKePiksel(teks);
  const hasil = await pikselKeTeks(g.rgba, g.sisi, g.sisi);
  assert.equal(hasil, teks);
  assert.ok(isiSama(bacaBackup(hasil), d));
  d.characters[0].notes = 'berubah';
  assert.ok(!isiSama(bacaBackup(hasil), d));
});

test('tanda tangan PNG', () => {
  assert.ok(adalahPng(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)));
  assert.ok(!adalahPng(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0)));
});
