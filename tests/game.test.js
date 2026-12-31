import test from 'node:test';
import assert from 'node:assert/strict';

// IndexedDB tiruan di memori, hanya bagian yang dipakai db.js. Tulisan baru berlaku saat transaksi selesai.
const gudang = new Map(); // nama basis data -> Map kunci-nilai
globalThis.indexedDB = {
  open(nama) {
    const r = {};
    queueMicrotask(() => {
      const baru = !gudang.has(nama);
      if (baru) gudang.set(nama, new Map());
      r.result = {
        createObjectStore() {},
        close() {},
        transaction() {
          const isi = new Map(gudang.get(nama));
          const antre = [];
          let batal = false;
          const minta = (kerja) => {
            const q = {};
            antre.push(() => { q.result = kerja(); q.onsuccess?.(); });
            return q;
          };
          const tx = {
            abort() { batal = true; },
            objectStore: () => ({
              get: (k) => minta(() => structuredClone(isi.get(k))),
              put: (v, k) => minta(() => { isi.set(k, structuredClone(v)); }),
              delete: (k) => minta(() => { isi.delete(k); }),
              clear: () => minta(() => { isi.clear(); }),
            }),
          };
          setTimeout(() => {
            while (antre.length && !batal) antre.shift()();
            if (batal) return tx.onabort?.();
            gudang.set(nama, isi);
            return tx.oncomplete?.();
          });
          return tx;
        },
      };
      if (baru) r.onupgradeneeded?.();
      r.onsuccess?.();
    });
    return r;
  },
  deleteDatabase(nama) {
    const r = {};
    queueMicrotask(() => { gudang.delete(nama); r.onsuccess?.(); });
    return r;
  },
};

const {
  UTAMA, aktif, bacaDaftar, buatGame, bukaGame, dataGame, gantiNama, hapusGame, namaDb, pemilikBackup, periksaNama, presetSaja,
} = await import('../js/game.js');
const db = await import('../js/db.js');
const {
  bacaBackup, bacaBackupBerlabel, dataKosong, gabung, isiSama, teksBackup, tokohBaru,
} = await import('../js/model.js');

const lama = { ...dataKosong(), characters: [tokohBaru('uji_a', 'Uji A')], presets: [{ id: 'potret', gaya: 'gaya uji' }] };
gudang.set('wb_main', new Map([
  ['data', structuredClone(lama)], ['meta', { rev: 7, changes: 3, lastBackupAt: 5, since: null }],
  ['sebelum', dataKosong()], ['susun', { id: 'uji_a' }],
]));
const awal = structuredClone(gudang.get('wb_main'));
const tanpaDaftar = () => new Map([...gudang.get('wb_main')].filter(([k]) => k !== 'daftar_game'));

test('backup lama tanpa label tetap terbaca dan milik Menara Aeterna', () => {
  const { data, label } = bacaBackupBerlabel(JSON.stringify(lama));
  assert.equal(label, null);
  assert.ok(isiSama(data, lama));
  assert.equal(pemilikBackup(label, UTAMA.id, [UTAMA]).jenis, 'ini');
  assert.equal(pemilikBackup(label, 'coba', [UTAMA, { id: 'coba', nama: 'Coba' }]).jenis, 'lain');
});

test('label ditambahkan saat ekspor dan dilepas saat dibaca', () => {
  const teks = teksBackup(lama, new Date(), { id: 'coba', nama: 'Coba', tambahan: 1 });
  assert.deepEqual(JSON.parse(teks).game, { id: 'coba', nama: 'Coba' });
  const { data, label } = bacaBackupBerlabel(teks);
  assert.deepEqual(label, { id: 'coba', nama: 'Coba' });
  assert.equal('game' in data, false);
  assert.ok(isiSama(data, lama));
  assert.equal('game' in gabung(lama, bacaBackup(teks)), false);
  assert.equal('game' in JSON.parse(teksBackup({ ...lama, game: label })), false);
  assert.throws(() => bacaBackup(JSON.stringify({ ...lama, game: { id: 'Tidak Sah', nama: 'x' } })), /game/);
});

test('label game lain: ada di daftar atau belum ada di HP', () => {
  const daftar = [UTAMA, { id: 'coba', nama: 'Nama Baru' }];
  assert.deepEqual(pemilikBackup({ id: 'coba', nama: 'Coba' }, UTAMA.id, daftar), { jenis: 'lain', game: daftar[1] });
  assert.equal(pemilikBackup({ id: 'coba', nama: 'Coba' }, 'coba', daftar).jenis, 'ini');
  assert.deepEqual(pemilikBackup({ id: 'hilang', nama: 'Hilang' }, UTAMA.id, daftar), { jenis: 'baru', game: { id: 'hilang', nama: 'Hilang' } });
});

test('game terpisah, dan data wb_main tidak berubah', async () => {
  assert.equal((await bukaGame('tidak_ada')).id, UTAMA.id);
  assert.equal(namaDb(aktif.id), 'wb_main');
  assert.deepEqual(await bacaDaftar(), [UTAMA]);

  const coba = await buatGame('Coba', presetSaja(lama));
  assert.deepEqual(coba, { id: 'coba', nama: 'Coba' });
  const isi = (await dataGame('coba')).data;
  assert.deepEqual(isi.presets, lama.presets);
  assert.equal(isi.characters.length, 0);

  isi.characters.push(tokohBaru('uji_b', 'Uji B'));
  await db.isiUlang(namaDb('coba'), { data: isi });
  assert.deepEqual((await dataGame(UTAMA.id)).data.characters.map((c) => c.id), ['uji_a']);
  assert.deepEqual((await dataGame('coba')).data.characters.map((c) => c.id), ['uji_b']);

  // Game yang sedang dibuka tetap menulis ke wb_main saja.
  await db.tulisLepas({ tempur: 'x' });
  assert.equal(gudang.get('wb_game_coba').has('tempur'), false);
  await db.tulisLepas({ tempur: undefined });

  await gantiNama('coba', 'Coba Dua');
  await gantiNama(UTAMA.id, 'Menara');
  assert.match(periksaNama('coba dua', await bacaDaftar()), /dipakai/);
  await assert.rejects(gantiNama('coba', 'Menara'), /dipakai/);
  await assert.rejects(buatGame('Lain', dataKosong(), { id: 'coba' }), /sudah ada/);
  await assert.rejects(hapusGame(UTAMA.id), /tidak bisa dihapus/);
  assert.throws(() => db.isiUlang('wb_main', {}), /tidak boleh/);
  assert.throws(() => db.hapusDb('wb_main'), /tidak boleh/);

  await hapusGame('coba');
  assert.equal(gudang.has('wb_game_coba'), false);
  assert.deepEqual(await bacaDaftar(), [{ id: UTAMA.id, nama: 'Menara' }]);
  assert.deepEqual(tanpaDaftar(), awal);
});
