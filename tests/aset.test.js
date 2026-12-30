import test from 'node:test';
import assert from 'node:assert/strict';
import { dataKosong, tokohBaru, objekBaru, validasi } from '../js/model.js';
import {
  bacaKode, berikutnya, hitungSisa, kelompokAset, tambahAset, asetLembar, catatMenunggu, pilihanPrompt,
} from '../js/aset.js';

function contoh() {
  const d = dataKosong();
  const tokoh = (id, group, debutZone) => d.characters.push({ ...tokohBaru(id, id.toUpperCase()), group, debutZone });
  tokoh('pengisi', 'npc_pengisi', 1);
  tokoh('kawan', 'companion', 1);
  tokoh('utama', 'protagonis', 2);
  tokoh('nyata', 'dunia_nyata', 1);
  d.objects.push({ ...objekBaru('lumut', 'Lumut'), type: 'monster', zone: 1 });
  return d;
}
function aset(d, ownerId, variant, isi = {}) {
  const a = tambahAset(d, ownerId, { appearance: ownerId === 'lumut' ? 'dasar' : 'p1', kind: 'portrait', variant });
  return Object.assign(a, isi);
}
const urutan = (d) => berikutnya(d).map((r) => r.aset.ownerId + ':' + r.aset.variant);

test('kode dibaca hanya dari awal catatan', () => {
  assert.deepEqual(bacaKode('PT-A01 wajah'), { kode: 'PT-A01', huruf: 'A', nomor: 1, sisa: 'wajah' });
  assert.equal(bacaKode('PT-D27 — akhir').sisa, 'akhir');
  assert.equal(bacaKode('lihat PT-A01').kode, '');
  assert.equal(bacaKode(undefined).kode, '');
});

test('berikutnya: kode A-D lalu nomor, sesudahnya zona lalu kelompok', () => {
  const d = contoh();
  aset(d, 'utama', 'normal');
  aset(d, 'lumut', 'normal');
  aset(d, 'nyata', 'normal');
  aset(d, 'pengisi', 'normal');
  aset(d, 'kawan', 'normal', { status: 'perlu_revisi' });
  aset(d, 'utama', 'marah', { notes: 'PT-B01' });
  aset(d, 'pengisi', 'marah', { notes: 'PT-A10', status: 'prompt_siap' });
  aset(d, 'kawan', 'marah', { notes: 'PT-A02' });
  assert.deepEqual(urutan(d), ['kawan:marah', 'pengisi:marah', 'utama:marah', 'kawan:normal', 'pengisi:normal',
    'lumut:normal', 'nyata:normal', 'utama:normal']);
});

test('berikutnya: hanya yang diperlukan dan belum dikerjakan sampai menunggu', () => {
  const d = contoh();
  for (const [v, isi] of [['normal', { need: 'tidak' }], ['serius', { need: 'belum_ditentukan' }], ['senyum', { status: 'menunggu_persetujuan' }],
    ['sedih', { status: 'disetujui' }], ['marah', { status: 'terpasang' }], ['cemas', { status: '' }]]) aset(d, 'kawan', v, isi);
  assert.deepEqual(urutan(d), ['kawan:cemas']);
});

test('sisa dihitung per zona, jenis, dan huruf kode', () => {
  const d = contoh();
  aset(d, 'kawan', 'normal', { notes: 'PT-A01' });
  aset(d, 'utama', 'normal', { status: 'menunggu_persetujuan' });
  aset(d, 'utama', 'marah', { status: 'terpasang' });
  aset(d, 'utama', 'sedih', { need: 'tidak' });
  assert.deepEqual(hitungSisa(d), {
    total: 2, zona: [['Zona 1', 1], ['Zona 2', 1]], jenis: [['Potret', 2]], huruf: [['Kode A', 1], ['Tanpa kode', 1]],
  });
});

test('saringan dan pencarian, dikelompokkan per tokoh dan penampilan', () => {
  const d = contoh();
  aset(d, 'kawan', 'normal', { notes: 'PT-C05' });
  aset(d, 'kawan', 'marah', { status: 'terpasang' });
  aset(d, 'utama', 'normal');
  assert.deepEqual(kelompokAset(d).map((k) => [k.kunci, k.isi.length]), [['kawan:p1', 2], ['utama:p1', 1]]);
  assert.equal(kelompokAset(d, { cari: 'c05' })[0].isi.length, 1);
  assert.equal(kelompokAset(d, { cari: 'uta' })[0].kunci, 'utama:p1');
  assert.equal(kelompokAset(d, { status: 'terpasang' })[0].isi.length, 1);
  assert.deepEqual(kelompokAset(d, { zona: '2' }).map((k) => k.kunci), ['utama:p1']);
});

test('tambah aset tidak boleh ganda, juga bila ID lamanya berbentuk lain', () => {
  const d = contoh();
  assert.ok(aset(d, 'kawan', 'normal'));
  assert.equal(tambahAset(d, 'kawan', { appearance: 'p1', kind: 'portrait', variant: 'normal' }), null);
  d.assets[0].id = 'lama_1';
  assert.equal(tambahAset(d, 'kawan', { appearance: 'p1', kind: 'portrait', variant: 'normal' }), null);
  validasi(d);
});

test('lembar jalan: per arah, atau satu aset lembar bila datanya begitu', () => {
  const d = contoh();
  assert.deepEqual(asetLembar(d, 'kawan', 'p1', ['bawah', 'kiri', 'kanan'], ['kiri']).map((a) => a.variant), ['bawah', 'kanan']);
  tambahAset(d, 'kawan', { appearance: 'p1', kind: 'walk', variant: 'jalan4' });
  assert.deepEqual(asetLembar(d, 'kawan', 'p1', ['kanan']).map((a) => a.variant), ['jalan4']);
});

test('dari Susun: yang sudah jadi tidak diubah tanpa paksa', () => {
  const d = contoh();
  aset(d, 'kawan', 'normal', { status: 'disetujui', fileName: 'lama.webp' });
  const daftar = ['normal', 'marah'].map((variant) => ({ appearance: 'p1', kind: 'portrait', variant }));
  catatMenunggu(d, 'kawan', daftar, 'baru.webp');
  assert.deepEqual(d.assets.map((a) => [a.status, a.fileName]), [['disetujui', 'lama.webp'], ['menunggu_persetujuan', 'baru.webp']]);
  catatMenunggu(d, 'kawan', daftar, 'baru.webp', true);
  assert.equal(d.assets.length, 2);
  assert.equal(d.assets[0].status, 'menunggu_persetujuan');
  validasi(d);
});

test('Buat prompt memilih preset, ekspresi, arah, dan pose', () => {
  const d = contoh();
  const p = (ownerId, kind, variant) => pilihanPrompt(d, { ownerId, appearance: 'p1', kind, variant });
  assert.partialDeepStrictEqual(p('kawan', 'portrait', 'marah'), { preset: 'potret', ekspresi: 'marah', appearance: 'p1' });
  assert.partialDeepStrictEqual(p('kawan', 'walk', 'kiri'), { preset: 'jalan4', arah: 'kiri', cermin: false });
  assert.partialDeepStrictEqual(p('kawan', 'combat', 'ayun'), { preset: 'tempur', pose: 'ayun' });
  assert.partialDeepStrictEqual(p('kawan', 'reference', 'wajah'), { preset: 'wajah' });
  assert.partialDeepStrictEqual(p('lumut', 'skill', 'jurus_bos'), { preset: 'bos_jurus' });
  assert.equal(p('tidak_ada', 'portrait', 'normal'), null);
});
