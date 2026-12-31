import test from 'node:test';
import assert from 'node:assert/strict';
import { dataKosong, tokohBaru, objekBaru, bacaBackup, teksBackup, hitungKosong } from '../js/model.js';
import { BAWAAN, daftarPreset, cariPreset, simpanPreset, gandakanPreset, aturAktif, kembalikanPreset } from '../js/preset.js';
import { susunPrompt, susunPerbaikan, tandaiSiap, walkBawaan, daftarArah, selMonster } from '../js/prompt.js';
import { bacaCatatan, bacaEkspresi, susunEkspresi } from '../js/catatan.js';

function contoh() {
  const d = dataKosong();
  const c = tokohBaru('rekaan', 'Rekaan');
  Object.assign(c.traits, { gender: 'G1', age: 'U1', body: 'T1', hair: 'R1', eyes: 'M1', skin: 'K1', marks: 'C1', faceRef: 'wajah.png' });
  Object.assign(c.appearances[0], { clothing: 'BAJU1', accessories: 'AKS1', palette: 'PAL1', weapon: 'PEDANG1', prohibitions: 'LARANG1', traitExceptions: 'KECUALI1', bodyRef: 'badan.png' });
  c.personality = 'PRIBADI1';
  c.notes = 'RAHASIA-CATATAN';
  d.characters.push(c);
  d.objects.push({ ...objekBaru('lumut', 'Lumut'), type: 'monster', description: 'D1', shape: 'BENTUK1', ref: 'lumut.png', skills: 'JURUS-A\n\nJURUS-B', notes: 'RAHASIA-CATATAN' });
  for (const t of ['latar', 'ubin', 'prop', 'faceless']) d.objects.push({ ...objekBaru('o_' + t, 'O ' + t), type: t, description: 'D-' + t, notes: 'RAHASIA-CATATAN' });
  return d;
}
const buat = (d, preset, tambahan = {}) => susunPrompt(d, { id: 'rekaan', preset, cermin: true, ...tambahan });
const satu = (d, preset, tambahan) => buat(d, preset, tambahan).langkah[0].teks;
const pemilik = (p) => (p.untuk === 'tokoh' ? 'rekaan' : p.untuk === 'monster' ? 'lumut' : 'o_' + p.untuk);

test('tiap preset menghasilkan prompt, tanpa notes, tanpa "undefined"', () => {
  const d = contoh();
  for (const p of BAWAAN) {
    const h = buat(d, p.id, { id: pemilik(p) });
    assert.ok(h.langkah.length, p.id);
    for (const l of h.langkah) {
      assert.ok(!/RAHASIA|undefined|null|NaN|\{sel\}/.test(l.teks), p.id + '\n' + l.teks);
      for (const k of ['R1', 'BAJU1', 'D1']) assert.ok(l.teks.split(k).length <= 2, `${p.id}: ${k} ganda`);
    }
    assert.deepEqual(h.kosong, [], p.id);
  }
});

test('urutan isi', () => {
  const t = satu(contoh(), 'badan');
  const urut = ['Buat 1 gambar', 'Ciri tetap:', 'Penampilan:', 'Pengecualian', 'Instruksi:', 'Larangan:', 'LARANG1', 'Syarat teknis:'];
  const posisi = urut.map((u) => t.indexOf(u));
  assert.ok(posisi.every((v, i) => v >= 0 && (!i || v > posisi[i - 1])), t);
});

test('kolom kosong disebut dan barisnya hilang', () => {
  const d = contoh();
  const c = d.characters[0];
  c.traits.hair = '  ';
  c.traits.faceRef = '';
  Object.assign(c.appearances[0], { clothing: '', weapon: '' });
  const h = buat(d, 'badan');
  assert.deepEqual(h.kosong, ['Rambut', 'Pakaian', 'Senjata']);
  assert.ok(!/Rambut:|Pakaian:|Senjata:|acuan wajah/i.test(h.langkah[0].teks));
  assert.deepEqual(h.langkah[0].lampiran, []);
  assert.deepEqual(buat(d, 'potret').kosong, ['Acuan wajah']);
  c.appearances[0].bodyRef = '';
  assert.deepEqual(buat(d, 'jalan4').kosong, ['Acuan badan']);
  assert.deepEqual(buat(d, 'tempur', { pose: 'bebas', senjata: 'tanpa' }).kosong, ['Acuan badan', 'Pose bebas (tulis di atas)']);
  c.appearances = [];
  assert.ok(buat(d, 'badan').kosong.includes('Penampilan'));
});

test('tiga mode senjata dan bawaan preset', () => {
  const d = contoh();
  assert.match(satu(d, 'badan'), /Senjata: PEDANG1/);
  assert.match(satu(d, 'tempur'), /Senjata: PEDANG1/);
  for (const p of ['wajah', 'potret', 'jalan6', 'jalan4', 'diam']) {
    assert.match(satu(d, p), /Hapus semua senjata beserta sarungnya/, p);
    assert.ok(!satu(d, p).includes('PEDANG1'), p);
  }
  assert.match(satu(d, 'badan', { senjata: 'tanpa' }), /sarungnya/);
  assert.match(satu(d, 'potret', { senjata: 'penampilan' }), /Senjata: PEDANG1/);
  const k = satu(d, 'badan', { senjata: 'khusus', senjataTeks: 'TOMBAK9' });
  assert.ok(k.includes('Senjata: TOMBAK9') && !k.includes('PEDANG1'));
  assert.deepEqual(buat(d, 'badan', { senjata: 'khusus' }).kosong, ['Senjata khusus (tulis di atas)']);
  assert.equal(d.characters[0].appearances[0].weapon, 'PEDANG1');
});

test('potret selain normal: tidak ada baris senjata sama sekali', () => {
  const d = contoh();
  const salinan = gandakanPreset(d, 'potret');
  for (const preset of ['potret', salinan]) {
    for (const senjata of [undefined, 'tanpa', 'penampilan', 'khusus']) {
      const h = buat(d, preset, { ekspresi: 'marah', senjata, senjataTeks: 'TOMBAK9' });
      assert.ok(!/Senjata|sarung|PEDANG1|TOMBAK9/i.test(h.langkah[0].teks), `${preset} ${senjata}`);
      assert.deepEqual(h.kosong, []);
    }
  }
  d.characters[0].appearances[0].weapon = '';
  assert.deepEqual(buat(d, 'potret', { ekspresi: 'marah', senjata: 'penampilan' }).kosong, []);
  assert.match(satu(d, 'potret', { ekspresi: 'normal' }), /Senjata: tidak ada/);
});

test('ukuran boleh diganti, sel akhir tidak ikut', () => {
  const t = satu(contoh(), 'jalan6', { ukuran: '999×111' });
  assert.match(t, /Ukuran gambar: 999×111\./);
  assert.match(t, /sel 128×128/);
});

test('potret: normal dan ekspresi lain', () => {
  const d = contoh();
  const n = buat(d, 'potret', { ekspresi: 'normal' });
  assert.ok(!n.langkah[0].teks.includes('PRIBADI1'));
  assert.equal(n.aset.variant, 'normal');
  const m = buat(d, 'potret', { ekspresi: 'marah' });
  assert.match(m.langkah[0].teks, /alis menukik/);
  assert.match(m.langkah[0].teks, /HANYA wajah/);
  assert.match(m.langkah[0].teks, /PRIBADI1/);
  assert.ok(m.langkah[0].lampiran.some((l) => l.startsWith('Potret normal')));
});

test('jalan: dua langkah, kaki, arah, bawaan 6/4', () => {
  const d = contoh();
  const h = buat(d, 'jalan6', { arah: 'kanan' });
  assert.deepEqual(h.langkah.map((l) => l.judul), ['Langkah 1', 'Langkah 2']);
  assert.match(h.langkah[0].teks, /3 pose/);
  assert.match(h.langkah[0].teks, /kaki DEKAT \(dari penonton\) di depan/);
  assert.match(h.langkah[1].teks, /KEBALIKAN[\s\S]*kaki JAUH \(dari penonton\) di depan/);
  assert.ok(h.langkah[1].lampiran.includes('Hasil Langkah 1'));
  const b = buat(d, 'jalan4', { arah: 'bawah' });
  assert.match(b.langkah[0].teks, /2 pose[\s\S]*kaki di sisi kiri gambar di depan/);
  assert.ok(!/DEKAT|3\. /.test(b.langkah[0].teks));
  assert.deepEqual(daftarArah(true), ['kanan', 'bawah', 'atas']);
  assert.equal(buat(d, 'jalan4', { arah: 'kiri', cermin: true }).aset.variant, 'kanan');
  assert.equal(buat(d, 'jalan4', { arah: 'kiri', cermin: false }).aset.variant, 'kiri');
  assert.equal(walkBawaan({ id: 'rekaan', walkFrames: 6 }), 'jalan6');
  assert.equal(walkBawaan({ id: 'rekaan' }), 'jalan4');
});

test('pose tempur melampirkan pose yang sudah disetujui', () => {
  const d = contoh();
  d.assets.push({ id: 'rekaan:p1:combat:ayun', ownerId: 'rekaan', appearance: 'p1', kind: 'combat', variant: 'ayun', status: 'disetujui', fileName: 'ayun.png' });
  const h = buat(d, 'tempur', { pose: 'tahan' });
  assert.ok(h.langkah[0].lampiran.some((l) => l.includes('ayun.png')));
  assert.match(h.langkah[0].teks, /menghadap ke kanan/);
  assert.equal(h.aset.variant, 'tahan');
  assert.equal(buat(d, 'tempur', { pose: 'bebas', poseTeks: 'Lompat tinggi' }).aset.variant, 'bebas_lompat_tinggi');
});

test('monster: menghadap kiri, ukuran sel, jurus', () => {
  const d = contoh();
  const o = d.objects[0];
  const m = (p) => buat(d, p, { id: 'lumut' });
  for (const p of ['monster_acuan', 'monster_dasar', 'monster_jurus', 'bos_tempur', 'bos_jurus']) assert.match(m(p).langkah[0].teks, /menghadap ke kiri/);
  assert.equal(m('monster_dasar').ukuranBawaan, '384×384');
  assert.equal(m('monster_jurus').ukuranBawaan, '384×192');
  assert.equal(m('bos_tempur').ukuranBawaan, '1024×768');
  assert.equal(m('bos_jurus').ukuranBawaan, '1536×512');
  assert.match(m('monster_jurus').langkah[0].teks, /Baris 2: JURUS-B/);
  o.role = 'Mini Bos';
  assert.equal(selMonster(o), 128);
  assert.equal(m('monster_dasar').ukuranBawaan, '512×512');
  o.skills = '';
  assert.deepEqual(m('monster_jurus').kosong, ['Jurus']);
  assert.match(buat(d, 'latar', { id: 'o_latar' }).langkah[0].teks, /720×1280[\s\S]*tidak transparan/);
});

test('deskripsi gambar cocok dengan pembaca catatan', () => {
  const t = satu(contoh(), 'deskripsi');
  assert.match(t, /### Rekaan\nTubuh:\nRambut \(warna, panjang, gaya\):/);
  assert.ok(!t.includes('BAJU1'));
  const isi = t.slice(t.indexOf('### '), t.indexOf('\n\nLarangan')).replace(/:$/gm, ': x');
  assert.equal(Object.keys(bacaCatatan(isi)[0].kolom).length, 9);
});

test('preset: ubah, gandakan, nonaktif, kembali ke bawaan, ikut backup', () => {
  const d = contoh();
  const asli = cariPreset(d, 'potret').gaya;
  simpanPreset(d, 'potret', { gaya: 'GAYA-BARU' });
  assert.match(satu(d, 'potret'), /GAYA-BARU/);
  const salinan = gandakanPreset(d, 'potret');
  assert.match(satu(d, salinan), /GAYA-BARU/);
  aturAktif(d, 'potret', false);
  assert.equal(cariPreset(d, 'potret').aktif, false);
  const pulih = bacaBackup(teksBackup(d));
  assert.deepEqual(daftarPreset(pulih), daftarPreset(d));
  kembalikanPreset(d, 'potret');
  assert.equal(cariPreset(d, 'potret').gaya, asli);
  assert.equal(cariPreset(d, 'potret').aktif, true);
  assert.equal(d.presets.length, 1);
  kembalikanPreset(d, salinan);
  assert.equal(cariPreset(d, salinan).gaya, asli);
  simpanPreset(d, 'potret', { gaya: 'x' });
  simpanPreset(d, 'potret', { gaya: asli });
  assert.equal(d.presets.length, 1, 'teks sama dengan bawaan tidak disimpan');
});

test('tandai prompt siap tidak menurunkan status tanpa izin', () => {
  const d = contoh();
  const aset = buat(d, 'potret').aset;
  assert.equal(tandaiSiap(d, 'rekaan', aset), null);
  assert.equal(d.assets[0].id, 'rekaan:p1:portrait:normal');
  assert.equal(d.assets[0].status, 'prompt_siap');
  for (const s of ['disetujui', 'terpasang']) {
    d.assets[0].status = s;
    assert.equal(tandaiSiap(d, 'rekaan', aset), s);
    assert.equal(d.assets[0].status, s);
  }
  tandaiSiap(d, 'rekaan', aset, true);
  assert.equal(d.assets[0].status, 'prompt_siap');
  assert.equal(d.assets.length, 1);
  assert.doesNotThrow(() => bacaBackup(teksBackup(d)));
});

test('perbaiki gambar hanya meminta bagian itu', () => {
  const d = contoh();
  const opsi = { id: 'rekaan', preset: 'jalan6', arah: 'kanan' };
  assert.equal(susunPerbaikan(d, opsi, { bagian: [], alasan: ['kaki'] }), null);
  const h = susunPerbaikan(d, opsi, { bagian: ['pose 2 dari kiri'], alasan: ['pakaian', 'lain'], alasanLain: 'TANGAN-ANEH', langkah: 1 });
  assert.match(h.teks, /HANYA: pose 2 dari kiri/);
  assert.match(h.teks, /BAJU1[\s\S]*TANGAN-ANEH[\s\S]*tetap/);
  assert.ok(!h.teks.includes('R1'));
  assert.equal(h.lampiran[0], 'Gambar sebelumnya yang mau diperbaiki');
});

test('kartu monster: kolom tambahan opsional, data lama tetap sah', () => {
  const d = contoh();
  const lama = objekBaru('x', 'X');
  assert.ok(!('family' in lama));
  assert.equal(hitungKosong({ ...lama, type: 'monster' }, true), hitungKosong({ ...lama, type: 'monster', family: 'F' }, true));
  d.objects.push(lama);
  assert.doesNotThrow(() => bacaBackup(teksBackup(d)));
});

test('tempel catatan: judul tanpa ### dan label ganda', () => {
  const daftar = [{ id: 'arka', displayName: 'Arka' }, { id: 'bima', displayName: 'Bima' }];
  const h = bacaCatatan('**Arka**\nKulit: A\n\n2. Bima\nKulit: B', daftar);
  assert.deepEqual(h, [{ judul: 'Arka', kolom: { skin: 'A' } }, { judul: 'Bima', kolom: { skin: 'B' } }]);
  assert.equal(bacaCatatan('1. **Arka**\nKulit: A', daftar)[0].judul, 'Arka');
  const g = bacaCatatan('**Zed**\nKulit: A\n\n2. Yan\nKulit: B', daftar);
  assert.equal(g.length, 1);
  assert.equal(g[0].ganda, true);
  assert.equal(bacaCatatan('| Aspek | Isi |\n| Kulit | A |\n| Kulit | tidak terlihat |')[0].ganda, true);
  assert.equal(bacaCatatan('### Arka\nKulit: A')[0].ganda, undefined);
});

const SERAGAM = 'jangan memakai raut marah atau emosi yang seragam';

test('potret: teks khas menggantikan gambaran umum', () => {
  const d = contoh();
  d.characters[0].expressionNotes = { marah: 'KHAS-MARAH', normal: 'KHAS-NORMAL' };
  for (const preset of ['potret', gandakanPreset(d, 'potret')]) {
    const m = satu(d, preset, { ekspresi: 'marah' });
    assert.match(m, /Wajah \(aturan utama.*mengalahkan gambaran umum ekspresi marah\): KHAS-MARAH/);
    assert.ok(!/alis menukik/.test(m) && !m.includes(SERAGAM));
    assert.match(m, /HANYA wajah/);
    const n = satu(d, preset, { ekspresi: 'normal' });
    assert.ok(n.includes('KHAS-NORMAL') && !/alis rileks|datar dan netral/.test(n));
  }
  const s = satu(d, 'potret', { ekspresi: 'sedih' });
  assert.ok(s.includes('alis bagian dalam naik') && s.includes(SERAGAM) && !s.includes('KHAS'));
  d.characters[0].expressionNotes.marah = '  ';
  assert.ok(satu(d, 'potret', { ekspresi: 'marah' }).includes('alis menukik'));
  assert.ok(!satu(d, 'badan').includes('KHAS'));
});

test('ekspresi khas: data lama sah, ikut backup, tidak dihitung kosong', () => {
  const d = contoh();
  const c = d.characters[0];
  assert.ok(!('expressionNotes' in c));
  assert.doesNotThrow(() => bacaBackup(teksBackup(d)));
  assert.ok(satu(d, 'potret', { ekspresi: 'marah' }).includes(SERAGAM));
  const n = hitungKosong(c);
  c.expressionNotes = { marah: 'X' };
  assert.equal(hitungKosong(c), n);
  assert.deepEqual(bacaBackup(teksBackup(d)).characters[0].expressionNotes, { marah: 'X' });
  c.expressionNotes = { marah: 5 };
  assert.throws(() => bacaBackup(teksBackup(d)), /teks/);
  c.expressionNotes = [];
  assert.throws(() => bacaBackup(teksBackup(d)), /ekspresi khas rusak/);
});

test('tempel ekspresi khas', () => {
  const { bagian, asing } = bacaEkspresi(`Berikut:
marah: sebelum judul

### Rekaan
- **Marah**: diam, rahang mengeras
  suara rendah
sedih: -
bangga: dagu naik

Semoga membantu.
### 2. **tak_ada**
senyum: tipis`);
  assert.deepEqual(bagian, [
    { judul: 'Rekaan', kolom: { marah: 'diam, rahang mengeras suara rendah' } },
    { judul: 'tak_ada', kolom: { senyum: 'tipis' } },
  ]);
  assert.deepEqual(asing, ['Rekaan: bangga']);
  const daftar = [{ id: 'rekaan', displayName: 'Rekaan', name: 'Rekaan Panjang' }];
  const h = susunEkspresi(bagian, daftar);
  assert.deepEqual(h.cocok, [{ id: 'rekaan', kolom: { marah: 'diam, rahang mengeras suara rendah' }, ganda: false }]);
  assert.deepEqual(h.lewat, ['tak_ada']);
  const g = susunEkspresi(bacaEkspresi('### rekaan\nmarah: a\n### Rekaan Panjang\nmarah: b').bagian, daftar);
  assert.equal(g.cocok.length, 1);
  assert.equal(g.cocok[0].ganda, true);
  assert.deepEqual(bacaEkspresi('marah: a').bagian, []);
});
