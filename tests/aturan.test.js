import test from 'node:test';
import assert from 'node:assert/strict';
import { BAWAAN_ATURAN, aturanGame, aturGame, formatGame } from '../js/aturan.js';
import { bacaBackup, banding, dataKosong, gabung, hitungKosong, objekBaru, salin, teksBackup, tokohBaru } from '../js/model.js';
import { presetSaja } from '../js/game.js';
import { susunPrompt } from '../js/prompt.js';
import { drafTempurBaru, namaTempur } from '../js/tempur.js';
import { bacaKode, rincian, tambahAset } from '../js/aset.js';

const ubah = (data, fungsi) => {
  const a = salin(aturanGame(data));
  fungsi(a);
  aturGame(data, a);
  return data;
};
const contoh = () => {
  const d = dataKosong();
  d.characters.push({ ...tokohBaru('a', 'A'), group: 'companion' });
  return d;
};

test('aturan bawaan tidak menambah apa pun ke data', () => {
  const d = contoh();
  ubah(d, () => {});
  assert.deepEqual(d.settings, {});
});

test('hanya yang berbeda disimpan, dan hilang lagi bila dikembalikan', () => {
  const d = ubah(contoh(), (a) => { a.sel.tokoh = 64; a.zona.nama = 'Bab'; });
  assert.deepEqual(d.settings.aturan, { sel: { tokoh: 64 }, zona: { nama: 'Bab' } });
  ubah(d, (a) => { a.sel.tokoh = 128; a.zona.nama = 'Zona'; });
  assert.equal(d.settings.aturan, undefined);
});

test('kelompok buatan sendiri ikut backup; kelompok tak dikenal tetap ditolak', () => {
  const d = ubah(contoh(), (a) => { a.kelompok = [['murid', 'Murid']]; });
  d.characters[0].group = 'murid';
  assert.deepEqual(bacaBackup(teksBackup(d)).settings.aturan.kelompok, [['murid', 'Murid']]);
  d.characters[0].group = 'companion';
  assert.throws(() => bacaBackup(teksBackup(d)), /tidak dikenal/);
});

test('aturan rusak di backup ditolak', () => {
  for (const aturan of [{ sel: { tokoh: 5 } }, { kelompok: [['A B', 'x']] }, { kode: { akhir: '1' } }, []]) {
    const d = contoh();
    d.settings.aturan = aturan;
    assert.throws(() => bacaBackup(teksBackup(d)), JSON.stringify(aturan));
  }
});

test('gabung tidak membuang kelompok yang masih dipakai', () => {
  const lama = contoh(); // memakai "companion", aturan bawaan
  const baru = ubah(dataKosong(), (a) => { a.kelompok = [['murid', 'Murid']]; });
  baru.characters.push({ ...tokohBaru('b', 'B'), group: 'murid' });
  const hasil = gabung(lama, baru);
  assert.deepEqual(aturanGame(hasil).kelompok, [['murid', 'Murid'], ['companion', 'Companion']]);
  bacaBackup(teksBackup(hasil));
  assert.equal(banding(lama, baru).aturanBeda, true);
  assert.equal(banding(lama, contoh()).aturanBeda, false);
});

test('game baru menyalin aturan', () => {
  const d = ubah(contoh(), (a) => { a.awalan.tokoh = 'tokoh_'; });
  assert.deepEqual(presetSaja(d, 'menara_aeterna').settings.aturan, { awalan: { tokoh: 'tokoh_' } });
  assert.deepEqual(presetSaja(contoh(), 'menara_aeterna').settings, {});
});

test('ukuran sel, batas, dan nama berkas lembar mengikuti aturan', () => {
  const d = ubah(contoh(), (a) => { a.sel.tokoh = 64; a.sel.monsterBos = 192; a.kb.tokoh_tempur = 90; });
  const a = aturanGame(d);
  assert.deepEqual(formatGame(a, 'tokoh_tempur').sel, [64]);
  assert.equal(formatGame(a, 'tokoh_tempur').kb, 90);
  assert.equal(drafTempurBaru('tokoh_tempur', d.characters[0], 'p1', 96, a).tinggi, 48);
  const bos = { ...objekBaru('m', 'M'), type: 'monster', role: 'mini bos' };
  assert.equal(drafTempurBaru('monster_dasar', bos, 'dasar', 96, a).sel, 192);
  assert.equal(drafTempurBaru('monster_dasar', bos, 'dasar', 96).sel, 128);
  const awalan = { tokoh: 'h_', monster: 'm_' };
  assert.equal(namaTempur('tokoh_tempur', 'a', 2, awalan), 'h_a_s2_battle.webp');
  assert.equal(namaTempur('monster_dasar', 'slime', null, awalan), 'm_slime.png');
  assert.equal(namaTempur('monster_dasar', 'mon_slime'), 'mon_slime.png');
});

test('prompt pose tempur memakai ukuran sel game ini', () => {
  const opsi = { id: 'a', preset: 'tempur' };
  const asal = susunPrompt(contoh(), opsi).langkah[0].teks;
  assert.match(asal, /setara 96 px pada sel 128/);
  const teks = susunPrompt(ubah(contoh(), (a) => { a.sel.tokoh = 64; }), opsi).langkah[0].teks;
  assert.match(teks, /setara 48 px pada sel 64/);
  assert.match(teks, /sel 64×64/);
});

test('kode pekerjaan dan urutan kelompok mengikuti aturan', () => {
  assert.equal(bacaKode('AB.Z2 x', { awalan: 'AB.', akhir: 'Z' }).kode, 'AB.Z2');
  assert.equal(bacaKode('ABxZ2', { awalan: 'AB.', akhir: 'Z' }).kode, '');
  const d = ubah(contoh(), (a) => { a.kelompok.reverse(); });
  tambahAset(d, 'a', { appearance: 'p1', kind: 'portrait', variant: 'normal' });
  assert.equal(rincian(d)[0].kelompok, 2);
  assert.equal(rincian({ ...d, settings: {} })[0].kelompok, 1);
});

test('kolom yang disembunyikan tidak dihitung kosong', () => {
  const c = tokohBaru('a', 'A');
  const a = { ...BAWAAN_ATURAN, guild: { nama: 'Guild', tampil: false } };
  assert.equal(hitungKosong(c, false, a), hitungKosong(c) - 1);
});
