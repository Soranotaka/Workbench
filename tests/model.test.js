import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bacaBackup, migrasi, gabung, gantiSemua, banding, teksBackup, dataKosong, tokohBaru, objekBaru, gantiId,
  hitungKosong, idDariNama,
} from '../js/model.js';

function contoh(n = 3) {
  const d = dataKosong();
  for (let i = 1; i <= n; i++) {
    const c = tokohBaru('karangan_' + i, 'Karangan ' + i);
    c.castNo = i;
    d.characters.push(c);
  }
  d.objects.push({ ...objekBaru('lumut_batu', 'Lumut Batu'), type: 'monster', linkedId: 'karangan_1' });
  d.assets.push({ id: 'karangan_1:p1:portrait:normal', ownerId: 'karangan_1', appearance: 'p1', kind: 'portrait', variant: 'normal', need: 'diperlukan', status: 'terpasang', fileName: 'a.webp', notes: '' });
  return d;
}
const tanpaWaktu = ({ exportedAt, ...d }) => d;

test('63 tokoh masuk utuh dan disalin lagi sama, termasuk kolom tak dikenal', () => {
  const d = contoh(63);
  d.kolomBaru = { x: 1 };
  d.characters[0].warnaFavorit = 'biru';
  d.characters[0].traits.tinggi = 170;
  delete d.characters[1].guild;
  const teks = teksBackup(d);
  assert.ok(!teks.includes('\n'));
  const hasil = gantiSemua(dataKosong(), bacaBackup(teks));
  assert.equal(hasil.characters.length, 63);
  assert.deepEqual(tanpaWaktu(JSON.parse(teksBackup(hasil))), tanpaWaktu(JSON.parse(teks)));
  assert.deepEqual(tanpaWaktu(JSON.parse(teksBackup(gabung(dataKosong(), bacaBackup(teks))))), tanpaWaktu(JSON.parse(teks)));
});

test('teks rusak, terpotong, atau salah ditolak dengan pesan jelas', () => {
  const teks = teksBackup(contoh());
  assert.throws(() => bacaBackup(teks.slice(0, teks.length - 20)), /terpotong/);
  assert.throws(() => bacaBackup(''), /kosong/);
  assert.throws(() => bacaBackup('halo'), /rusak/);
  assert.throws(() => bacaBackup('[]'), /bukan backup/);
  assert.throws(() => bacaBackup('{"app":"lain","wbVersion":1}'), /bukan backup/);
});

test('validasi: ID, ID ganda lintas jenis, tipe kolom, dan pilihan', () => {
  const rusak = (ubah) => {
    const d = contoh();
    ubah(d);
    return () => bacaBackup(JSON.stringify(d));
  };
  assert.throws(rusak((d) => { d.characters[0].id = 'Ada Spasi'; }), /tidak sah/);
  assert.throws(rusak((d) => { d.objects[0].id = 'karangan_1'; }), /dua kali/);
  assert.throws(rusak((d) => { d.characters[0].debutZone = '1'; }), /angka/);
  assert.throws(rusak((d) => { d.characters[0].traits.hair = 5; }), /teks/);
  assert.throws(rusak((d) => { d.characters[0].group = 'lain'; }), /tidak dikenal/);
  assert.throws(rusak((d) => { d.characters[0].appearances.push({ key: 'p1' }); }), /ganda/);
  assert.throws(rusak((d) => { d.assets[0].status = 'entah'; }), /tidak dikenal/);
  assert.throws(rusak((d) => { d.characters = {}; }), /characters/);
  assert.doesNotThrow(rusak((d) => { d.characters[0].debutZone = null; d.characters[0].group = ''; }));
});

test('migrasi', () => {
  const d = contoh();
  assert.equal(migrasi(d), d);
  assert.throws(() => migrasi({ wbVersion: 2 }), /lebih baru/);
  assert.throws(() => migrasi({}), /wbVersion/);
  assert.deepEqual(migrasi({ wbVersion: 1 }, 2, { 1: (x) => ({ ...x, pindah: true }) }), { wbVersion: 2, pindah: true });
});

test('gabung dan ganti semua', () => {
  const lama = contoh();
  const baru = dataKosong();
  const ubah = { ...tokohBaru('karangan_2', 'Nama Baru'), castNo: 2 };
  baru.characters.push(ubah, lama.characters[2], tokohBaru('karangan_9', 'Sembilan'));
  const asli = JSON.stringify(lama);

  const h = banding(lama, baru);
  assert.deepEqual([h.baru.length, h.berubah.length, h.sama.length, h.hilang.length, h.asetHilang], [1, 1, 1, 2, 1]);

  const g = gabung(lama, baru);
  assert.deepEqual(g.characters.map((c) => c.id), ['karangan_1', 'karangan_2', 'karangan_3', 'karangan_9']);
  assert.equal(g.characters[1].displayName, 'Nama Baru');
  assert.equal(g.objects.length, 1);
  assert.equal(g.assets.length, 1);

  const s = gantiSemua(lama, baru);
  assert.deepEqual(s.characters.map((c) => c.id), ['karangan_2', 'karangan_3', 'karangan_9']);
  assert.equal(s.objects.length, 0);
  assert.equal(JSON.stringify(lama), asli, 'data lama tidak boleh tersentuh');
});

test('gabung: kartu yang pindah dari objek ke tokoh tidak jadi ganda', () => {
  const baru = dataKosong();
  baru.characters.push(tokohBaru('lumut_batu', 'Lumut'));
  const g = gabung(contoh(), baru);
  assert.equal(g.objects.length, 0);
  assert.doesNotThrow(() => bacaBackup(JSON.stringify(g)));
});

test('ganti ID ikut mengganti semua rujukan', () => {
  const d = contoh();
  d.characters[0].traits.faceRef = 'karangan_1:p1:portrait:normal';
  gantiId(d, 'karangan_1', 'arka');
  assert.equal(d.characters[0].id, 'arka');
  assert.equal(d.assets[0].id, 'arka:p1:portrait:normal');
  assert.equal(d.assets[0].ownerId, 'arka');
  assert.equal(d.objects[0].linkedId, 'arka');
  assert.equal(d.characters[0].traits.faceRef, 'arka:p1:portrait:normal');
  assert.throws(() => gantiId(d, 'arka', 'karangan_2'), /dipakai/);
  assert.throws(() => gantiId(d, 'arka', 'A B'), /huruf kecil/);
});

test('hitung kolom kosong dan ID dari nama', () => {
  const c = tokohBaru('a', '');
  const awal = hitungKosong(c);
  c.displayName = 'A';
  c.notes = 'x';
  assert.equal(hitungKosong(c), awal - 1);
  assert.equal(idDariNama(' Sérin  Dewi-2 '), 'serin_dewi_2');
});
