import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaBackup, banding, dataKosong, gabung, gantiSemua, isiSama, teksBackup, tokohBaru } from '../js/model.js';
import { perluBackup, presetSaja } from '../js/game.js';
import {
  JENIS_CARI, alamatCari, bacaTempelan, batasSuara, kredit, saringSuara, siapkanBatas, tambahJenisCari, tambahSuara, teksBatas,
} from '../js/suara.js';

const isi = (...daftar) => {
  const d = dataKosong();
  for (const s of daftar) Object.assign(tambahSuara(d, s), s);
  return d;
};
const koin = { kode: 'X-01', nama: 'Uji koin', jenis: 'efek' };
const hujan = { kode: 'X-02', nama: 'Uji hujan', jenis: 'suasana' };

test('backup lama tanpa daftar suara tetap terbaca dan tidak berubah bentuk', () => {
  const lama = { ...dataKosong(), characters: [tokohBaru('uji_a', 'Uji A')] };
  const baca = bacaBackup(teksBackup(lama));
  assert.equal('sounds' in baca, false);
  assert.ok(isiSama(baca, lama));
  assert.equal('sounds' in gabung(lama, baca), false);
});

test('daftar suara ikut backup, dan nilai rusak ditolak', () => {
  const d = isi(koin);
  siapkanBatas(d, 'menara_aeterna');
  tambahJenisCari(d, { nama: 'Uji jenis', kata: 'test sound', jenis: 'efek' });
  assert.ok(isiSama(bacaBackup(teksBackup(d)), d));
  assert.throws(() => bacaBackup(JSON.stringify({ ...d, sounds: [{ ...d.sounds[0], lisensi: 'gratis' }] })), /lisensi/);
  assert.throws(() => bacaBackup(JSON.stringify({ ...d, sounds: [d.sounds[0], d.sounds[0]] })), /ganda/);
});

test('gabung dan ganti semua daftar suara', () => {
  const sini = isi(koin, hujan);
  const sana = isi({ ...koin, status: 'selesai' }, { kode: 'X-03', nama: 'Uji pintu', jenis: 'efek' });
  const g = gabung(sini, sana);
  assert.deepEqual(g.sounds.map((s) => [s.id, s.status]), [['x_01', 'selesai'], ['x_02', 'belum'], ['x_03', 'belum']]);
  assert.deepEqual(banding(sini, sana).suara, { baru: 1, berubah: 1, hilang: 1 });
  assert.equal(gabung(sini, dataKosong()).sounds.length, 2); // backup lama tidak menghapus
  assert.deepEqual(gantiSemua(sini, sana).sounds, sana.sounds);
  assert.equal(gantiSemua(sini, dataKosong()).sounds, undefined);
});

test('batas suara: bawaan Menara Aeterna, disalin ke game baru, game lain terpisah', () => {
  const d = dataKosong();
  assert.equal(batasSuara(d, 'lain'), null);
  assert.equal(d.soundLimits, undefined); // melihat saja tidak mengubah data
  assert.equal(teksBatas(batasSuara(d, 'menara_aeterna'), 'efek'), '.ogg, paling besar 60 KB');
  const baru = presetSaja({ ...isi(koin) }, 'menara_aeterna');
  assert.equal(baru.soundLimits.lagu.maksByte, 2500000);
  assert.equal(baru.sounds, undefined);
  assert.equal(presetSaja(d, 'lain').soundLimits, undefined);
  baru.soundLimits.efek.maksByte = 1;
  assert.equal(batasSuara(d, 'menara_aeterna').efek.maksByte, 60000);
});

test('pengingat backup juga berlaku untuk game yang hanya berisi suara', () => {
  const meta = { changes: 21, lastBackupAt: null, since: null };
  assert.equal(perluBackup(dataKosong(), meta), false);
  assert.equal(perluBackup(isi(koin), meta), true);
});

test('pembaca tempelan menampilkan baris yang tidak terbaca', () => {
  const ada = isi(koin).sounds;
  const teks = [
    'X-02, Uji hujan, Suasana', '', 'X-03 | Geram uji, keras | geraman', ', Tanpa kode, efek',
    'X-01, Kode ganda, efek', 'X-04, Salah jenis, musik', 'hanya nama', 'X-05, , efek', 'X-06, a, b, efek', 'X-02\tLagi\tefek',
  ].join('\r\n');
  const { masuk, gagal } = bacaTempelan(teks, ada);
  assert.deepEqual(masuk, [
    { kode: 'X-02', nama: 'Uji hujan', jenis: 'suasana' },
    { kode: 'X-03', nama: 'Geram uji, keras', jenis: 'seruan' },
    { kode: '', nama: 'Tanpa kode', jenis: 'efek' },
  ]);
  assert.deepEqual(gagal.map((g) => g.baris), [5, 6, 7, 8, 9, 10]);
});

test('teks kredit: yang dipakai dan semua CC-BY, dengan peringatan', () => {
  const d = isi(
    { ...koin, status: 'selesai', judul: 'Coin', pembuat: 'Si Uji', lisensi: 'cc0', tautan: 'https://contoh.test/1' },
    { ...hujan, lisensi: 'cc_by' },
    { kode: 'X-03', nama: 'Belum dipakai', jenis: 'efek', lisensi: 'cc0' },
    { kode: 'X-04', nama: 'Uji nc', jenis: 'efek', status: 'bahan', lisensi: 'nc', pembuat: 'B', tautan: 'u' },
    { kode: 'X-05', nama: 'Uji kosong', jenis: 'efek', status: 'bahan' },
  );
  const k = kredit(d.sounds);
  assert.equal(k.jumlah, 4);
  assert.match(k.teks, /"Coin" oleh Si Uji\. Lisensi: CC0\. https:\/\/contoh\.test\/1/);
  assert.match(k.teks, /"Uji hujan" oleh \(pembuat belum diisi\)\. Lisensi: CC-BY/);
  assert.doesNotMatch(k.teks, /Belum dipakai/);
  assert.equal(k.peringatan.length, 3);
  assert.ok(k.peringatan.some((p) => /X-04 Uji nc: .*NC/.test(p)));
});

test('saringan jenis dan status', () => {
  const d = isi(hujan, koin, { kode: '', nama: 'Tanpa kode', jenis: 'efek', status: 'selesai' });
  assert.deepEqual(saringSuara(d.sounds).map((s) => s.nama), ['Uji koin', 'Tanpa kode', 'Uji hujan']);
  assert.deepEqual(saringSuara(d.sounds, { jenis: 'efek', status: 'belum' }).map((s) => s.nama), ['Uji koin']);
});

test('jenis pencarian dan alamat situs', () => {
  assert.ok(JENIS_CARI.length >= 40);
  assert.equal(new Set(JENIS_CARI.map((t) => t.id)).size, JENIS_CARI.length);
  const [fs, oga, ov] = alamatCari(' coin pickup ');
  assert.equal(new URL(fs.url).searchParams.get('q'), 'coin pickup');
  assert.equal(new URL(fs.url).searchParams.get('f'), 'license:"Creative Commons 0"');
  assert.equal(new URL(oga.url).searchParams.get('keys'), 'coin pickup');
  assert.equal(new URL(ov.url).searchParams.get('q'), 'coin pickup');
  assert.equal(new URL(alamatCari('x', true)[1].url).searchParams.get('field_art_type_tid[]'), '12');
});
