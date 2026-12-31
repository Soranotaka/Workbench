import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaBackup, dataKosong, isiSama, teksBackup } from '../js/model.js';
import { LAJU, MACAM, buatSampel, resepAcak, resepBawaan } from '../js/efek.js';
import { bungkusOgg, crcOgg, kepalaOpus, sampelPaket } from '../js/ogg.js';
import { ASAL_SENDIRI, kredit, namaBerkasEfek, pakaiResep, peringatan, tambahSuara } from '../js/suara.js';

test('tiap macam bunyi: sah, tidak melebihi puncak, dan sama bila diulang', () => {
  for (const macam of Object.keys(MACAM)) {
    for (const resep of [resepBawaan(macam), resepAcak(macam, 7), resepAcak(macam, 99999)]) {
      const s = buatSampel(resep);
      assert.equal(s.length, Math.round(resep.panjang * LAJU), macam);
      let puncak = 0;
      for (const x of s) puncak = Math.max(puncak, Math.abs(x));
      assert.ok(puncak > 0.75 && puncak <= 0.8, `${macam}: puncak ${puncak}`);
      assert.equal(Math.abs(s[0]), 0);
      assert.equal(Math.abs(s.at(-1)), 0);
      assert.deepEqual(buatSampel({ ...resep }), s);
    }
  }
});

test('Acak mengubah bunyi; nilai di luar batas dijepit; macam tidak dikenal ditolak', () => {
  assert.notDeepEqual(resepAcak('koin', 1), resepAcak('koin', 2));
  assert.equal(buatSampel({ ...resepBawaan('tombol'), panjang: 99 }).length, 0.3 * LAJU);
  assert.equal(buatSampel({ macam: 'tidak_ada' }), null);
});

// Membaca halaman Ogg sambil memeriksa CRC.
function bacaOgg(b) {
  const halaman = [];
  for (let di = 0; di < b.length;) {
    const v = new DataView(b.buffer, di);
    assert.equal(String.fromCharCode(...b.subarray(di, di + 4)), 'OggS');
    const lacing = b.subarray(di + 27, di + 27 + b[di + 26]);
    const panjang = 27 + lacing.length + lacing.reduce((n, x) => n + x, 0);
    const salinan = b.slice(di, di + panjang);
    salinan.fill(0, 22, 26);
    assert.equal(v.getUint32(22, true), crcOgg(salinan));
    halaman.push({
      jenis: b[di + 5], posisi: Number(v.getBigUint64(6, true)), urutan: v.getUint32(18, true),
      paket: [...lacing].filter((x) => x < 255).length,
    });
    di += panjang;
  }
  return halaman;
}

test('pembungkus ogg: CRC, urutan, posisi akhir memotong sisa, paket panjang', () => {
  assert.equal(crcOgg(new TextEncoder().encode('123456789')), 0x89A1897F);
  // config 31, satu bingkai = 960 sampel. Panjang 255 dan 600 menguji pembagian segmen.
  const paket = Array.from({ length: 120 }, (_, i) => Uint8Array.from({ length: [3, 255, 600][i % 3] }, (_, k) => (k ? i : 0xF8)));
  assert.equal(sampelPaket(paket[0]), 960);
  const hasil = bacaOgg(bungkusOgg(paket, { sampel: 100000, kepala: kepalaOpus(312) }));
  assert.deepEqual(hasil.map((h) => h.urutan), hasil.map((_, i) => i));
  assert.deepEqual([hasil[0].jenis, hasil.at(-1).jenis], [2, 4]);
  assert.equal(hasil.at(-1).posisi, 100312);
  assert.equal(hasil.slice(2).reduce((n, h) => n + h.paket, 0), 105); // ceil(100312 / 960)
  assert.throws(() => bungkusOgg(paket.slice(0, 3), { sampel: 100000 }), /terpotong/);
});

test('resep disimpan pada kebutuhan, ikut backup, dan tidak masuk kredit', () => {
  const d = dataKosong();
  const s = tambahSuara(d, { kode: 'X-01', nama: 'Uji koin', jenis: 'efek' });
  assert.equal(namaBerkasEfek(s, resepBawaan('koin')), 'x_01.ogg');
  assert.equal(namaBerkasEfek(null, resepBawaan('koin')), 'efek_koin_1.ogg');
  pakaiResep(s, resepAcak('koin', 5), 'x_01.ogg');
  assert.deepEqual([s.status, s.berkas, s.sumber], ['bahan', 'x_01.ogg', ASAL_SENDIRI]);
  assert.equal(peringatan(s), '');
  assert.equal(kredit(d.sounds).jumlah, 0);
  assert.ok(isiSama(bacaBackup(teksBackup(d)), d));
  assert.throws(() => bacaBackup(JSON.stringify({ ...d, sounds: [{ ...s, resep: { macam: 'koin', panjang: 'lama' } }] })), /resep/);
});

test('asal dari luar hanya dibuang bila diminta', () => {
  const d = dataKosong();
  const s = tambahSuara(d, { nama: 'Uji pintu', jenis: 'efek' });
  Object.assign(s, { status: 'selesai', berkas: 'pintu.mp3', pembuat: 'Si Uji', lisensi: 'cc_by', tautan: 'u' });
  assert.equal(namaBerkasEfek(s), 'pintu.ogg');
  pakaiResep(s, resepBawaan('pukulan'), 'pintu.ogg');
  assert.equal(kredit(d.sounds).jumlah, 1);
  pakaiResep(s, resepBawaan('pukulan'), 'pintu.ogg', true);
  assert.deepEqual([s.status, s.pembuat, s.lisensi, s.sumber], ['selesai', '', '', ASAL_SENDIRI]);
  assert.equal(kredit(d.sounds).jumlah, 0);
});
