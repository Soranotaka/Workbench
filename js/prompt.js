// Penyusun prompt. Tanpa DOM supaya bisa diuji di Node.
// Urutan isi: jenis aset, ciri tetap, penampilan, pengecualian, instruksi tambahan, larangan, syarat teknis.
// Kolom "notes" tidak pernah dibaca. Kolom kosong tidak pernah diisi karangan.
import { kosong, idDariNama } from './model.js';
import { cariPreset } from './preset.js';
import { BAWAAN_ATURAN, aturanGame } from './aturan.js';

export const EKSPRESI = {
  normal: 'mulut tertutup lurus, alis rileks, mata tenang',
  serius: 'alis turun sedikit, mata fokus, mulut rapat',
  terkejut: 'mata melebar, alis naik, mulut sedikit terbuka',
  senyum: 'senyum yang sampai ke mata',
  sedih: 'alis bagian dalam naik, mata turun, mulut lemah',
  marah: 'alis menukik, mata menyipit, mulut berteriak atau gigi terkatup',
  cemas: 'alis dalam naik, mata gelisah, bibir sedikit terbuka atau tergigit',
  sakit: 'satu mata menyipit, gigi terkatup, napas berat, bahu sedikit turun, tanpa luka',
};

// Potret selain "normal" hanya mengubah wajah, jadi senjata tidak dibahas sama sekali.
export const pakaiSenjata = (preset, ekspresi) => !!preset.senjata
  && !(preset.jenis === 'potret' && Object.hasOwn(EKSPRESI, ekspresi) && ekspresi !== 'normal');

export const ARAH = { kanan: 'Kanan', bawah: 'Bawah', atas: 'Atas', kiri: 'Kiri' };
export const daftarArah = (cermin) => Object.keys(ARAH).filter((a) => a !== 'kiri' || !cermin);
const HADAP = {
  kanan: 'menghadap ke kanan (tampak samping)',
  kiri: 'menghadap ke kiri (tampak samping)',
  bawah: 'menghadap ke penonton (arah bawah)',
  atas: 'membelakangi penonton (arah atas)',
};

export const POSE = [
  ['Siaga', [
    ['siaga_1', 'Siaga 1', 'kuda-kuda siaga, awal tarikan napas'],
    ['siaga_2', 'Siaga 2', 'kuda-kuda siaga, dada dan bahu naik sedikit'],
    ['siaga_3', 'Siaga 3', 'kuda-kuda siaga, puncak napas'],
    ['siaga_4', 'Siaga 4', 'kuda-kuda siaga, bahu turun kembali'],
  ]],
  ['Serang', [
    ['ancang', 'Ancang-ancang', 'menarik senjata atau kepalan ke belakang, berat di kaki belakang'],
    ['tahan', 'Tahan', 'menahan sesaat di puncak ancang-ancang, badan tegang'],
    ['ayun', 'Ayun', 'mengayun cepat ke depan, badan ikut berputar'],
    ['kena', 'Kena', 'titik benturan, lengan menjulur penuh ke depan'],
  ]],
  ['Tangkis', [
    ['siap_tangkis', 'Siap tangkis', 'bersiap menahan serangan, pertahanan naik'],
    ['tangkis', 'Tangkis', 'menahan benturan, badan sedikit terdorong'],
    ['balas', 'Balas', 'membalas cepat sesudah menangkis'],
    ['kembali', 'Kembali', 'kembali ke kuda-kuda siaga'],
  ]],
  ['Kena serangan', [
    ['terkena', 'Terkena', 'badan tersentak ke belakang karena kena pukul'],
    ['terhuyung', 'Terhuyung', 'goyah, hampir kehilangan keseimbangan'],
    ['tumbang', 'Tumbang', 'terjatuh, terbaring tidak berdaya'],
    ['bangkit', 'Bangkit', 'bertumpu satu lutut untuk berdiri lagi'],
  ]],
  ['Lainnya', [['bebas', 'Pose bebas (tulis sendiri)', '']]],
];
const semuaPose = POSE.flatMap(([, isi]) => isi);

export const WALK = ['jalan6', 'jalan4'];
export const walkBawaan = (kartu) => (kartu?.walkFrames === 6 ? 'jalan6' : 'jalan4'); // kolom "Frame jalan" di kartu

const teks = (v) => (kosong(v) ? '' : (Array.isArray(v) ? v.join('\n') : String(v)).trim());
export const daftarJurus = (kartu) => teks(kartu.skills).split('\n').map((s) => s.trim()).filter(Boolean);
export const monsterBos = (kartu) => /\bbos\b|\bboss\b/i.test(teks(kartu.role));
export const selMonster = (kartu, sel = BAWAAN_ATURAN.sel) => (monsterBos(kartu) ? sel.monsterBos : sel.monster);

export function cariKartuPrompt(data, id) {
  const c = data.characters.find((x) => x.id === id);
  if (c) return { kartu: c, objek: false };
  const o = data.objects.find((x) => x.id === id);
  return o ? { kartu: o, objek: true } : null;
}

const cariPenampilan = (kartu, key) => (kartu.appearances ?? []).find((a) => a.key === key) ?? kartu.appearances?.[0];

const CIRI_TETAP = [['gender', 'Jenis kelamin'], ['age', 'Usia'], ['body', 'Tubuh'], ['hair', 'Rambut'], ['eyes', 'Mata'], ['skin', 'Kulit'], ['marks', 'Ciri khas']];

// ---------- Frame (dipakai juga oleh "Perbaiki gambar") ----------
const nomor = (nama) => nama.map((t, i) => `${i + 1}. ${t}`).join(' ');
const KOLOM_SERANG = ['ancang-ancang', 'tahan', 'ayun', 'kena'];

export function daftarBagian(jenis, kartu) {
  const pose = (n) => Array.from({ length: n }, (_, i) => `pose ${i + 1} dari kiri`);
  if (jenis === 'jalan6') return pose(3);
  if (jenis === 'jalan4') return pose(2);
  const grid = (baris, kolom) => baris.flatMap((b, i) => Array.from({ length: kolom }, (_, j) => `baris ${i + 1} (${b}) kolom ${j + 1}`));
  if (jenis === 'monster_dasar') return grid(['diam', 'serangan', 'terkena', 'tumbang'], 4);
  if (jenis === 'bos_tempur') return grid(['diam', 'terkena', 'tumbang'], 4);
  if (jenis === 'monster_jurus') return grid(daftarJurus(kartu ?? {}), 4);
  if (jenis === 'bos_jurus') return grid(daftarJurus(kartu ?? {}), 6);
  return ['seluruh gambar', 'wajah', 'rambut', 'pakaian', 'tangan atau lengan', 'kaki', 'senjata'];
}

// ---------- Penyusun ----------
// opsi: { id, appearance, preset, ekspresi, arah, pose, poseTeks, cermin, senjata, senjataTeks, ukuran }
// Hasil: { langkah: [{ judul, lampiran, teks }], kosong: [label], aset: {appearance, kind, variant} | null, ukuranBawaan }
export function susunPrompt(data, opsi) {
  const temu = cariKartuPrompt(data, opsi.id);
  const preset = cariPreset(data, opsi.preset);
  if (!temu || !preset) return null;
  const { kartu, objek } = temu;
  const jenis = preset.jenis;
  const kurang = [];
  const perlu = (nilai, label) => { if (!teks(nilai) && !kurang.includes(label)) kurang.push(label); return teks(nilai); };

  const rujukan = (label, nilai) => {
    const v = teks(nilai);
    if (!v) return '';
    const file = data.assets.find((a) => a.id === v)?.fileName;
    return `${label}: ${v}${teks(file) ? ` (${teks(file)})` : ''}`;
  };

  if (jenis === 'deskripsi') {
    const nama = teks(kartu.displayName) || teks(kartu.name) || kartu.id;
    const isi = [
      `Deskripsikan tokoh pada gambar yang saya lampirkan.\n${preset.gaya}`,
      `Jawab persis dengan bentuk ini:\n### ${nama}\nTubuh:\nRambut (warna, panjang, gaya):\nMata (warna, bentuk):\nKulit:\nCiri khas:\nPakaian (dari dalam ke luar, dengan warna):\nAksesori:\nPalet (3-5 warna utama):\nSenjata yang terlihat:`,
      preset.larangan && `Larangan:\n${preset.larangan}`,
      preset.teknis,
    ];
    return {
      langkah: [{ judul: '', lampiran: ['Gambar yang ingin dideskripsikan'], teks: isi.filter(Boolean).join('\n\n') }],
      kosong: [], aset: null, ukuranBawaan: '',
    };
  }

  const tampil = objek ? null : cariPenampilan(kartu, opsi.appearance);
  if (!objek && !tampil) kurang.push('Penampilan');
  const p = tampil ?? {};
  const atur = aturanGame(data);
  const sel = jenis === 'bos_tempur' || jenis === 'bos_jurus' ? atur.sel.bos : selMonster(kartu, atur.sel);
  // Preset pose tempur menyebut sel 128; bila sel tokoh game ini lain, angkanya disesuaikan.
  const sesuaiSel = (t) => {
    const s = atur.sel.tokoh;
    if (jenis !== 'tempur' || s === 128) return t;
    return t.replace(/setara\s+(\d+)\s*px pada sel 128/g, (_, n) => `setara ${Math.round((n * s) / 128)} px pada sel ${s}`)
      .replace(/sel 128×128/g, `sel ${s}×${s}`);
  };
  const jurus = daftarJurus(kartu);
  const senjata = pakaiSenjata(preset, opsi.ekspresi) ? opsi.senjata ?? (preset.senjata === 'tanpa' ? 'tanpa' : 'penampilan') : null;

  // Ciri tetap dan penampilan
  const ciri = [];
  const penampilan = [];
  const baris = (daftar, label, nilai) => { if (teks(nilai)) daftar.push(`${label}: ${teks(nilai)}`); };
  if (!objek) {
    const wajibCiri = jenis === 'wajah' || jenis === 'badan';
    for (const [k, label] of CIRI_TETAP) {
      if (wajibCiri) perlu(kartu.traits?.[k], label);
      baris(ciri, label, kartu.traits?.[k]);
    }
    if (jenis === 'badan') perlu(p.clothing, 'Pakaian');
    baris(penampilan, 'Pakaian', p.clothing);
    baris(penampilan, 'Aksesori', p.accessories);
    baris(penampilan, 'Palet warna', p.palette);
    if (senjata === null) {
      // tidak ada baris senjata
    } else if (senjata === 'tanpa') {
      penampilan.push('Senjata: tidak ada. Hapus semua senjata beserta sarungnya (sarung pedang, holster, tempat anak panah, tali pengikat), walau terlihat pada gambar lampiran.');
    } else if (senjata === 'penampilan') baris(penampilan, 'Senjata', perlu(p.weapon, 'Senjata'));
    else baris(penampilan, 'Senjata', perlu(opsi.senjataTeks, 'Senjata khusus (tulis di atas)'));
  } else {
    baris(ciri, 'Nama', kartu.name);
    if (preset.untuk === 'monster') {
      if (jenis === 'monster_acuan') { perlu(kartu.shape, 'Bentuk'); perlu(kartu.description, 'Deskripsi'); }
      for (const [k, label] of [['family', 'Keluarga'], ['role', 'Peran'], ['shape', 'Bentuk'], ['height', 'Tinggi']]) baris(ciri, label, kartu[k]);
      baris(ciri, 'Deskripsi', kartu.description);
      baris(penampilan, 'Palet warna', kartu.palette);
      baris(penampilan, 'Senjata', kartu.weapon);
      baris(penampilan, 'Cara bergerak', kartu.motion);
    } else {
      perlu(kartu.description, 'Deskripsi');
      baris(ciri, 'Deskripsi', kartu.description);
      baris(penampilan, 'Palet warna', kartu.palette);
    }
  }

  // Lampiran
  const lampiran = [];
  const tambah = (t) => { if (t) lampiran.push(t); };
  const ikuti = [];
  if (!objek) {
    if (jenis === 'wajah' || jenis === 'badan' || jenis === 'potret') {
      if (jenis === 'potret') perlu(kartu.traits?.faceRef, 'Acuan wajah');
      tambah(rujukan('Acuan wajah', kartu.traits?.faceRef));
      if (teks(kartu.traits?.faceRef)) ikuti.push('Wajah harus sama dengan gambar acuan wajah yang dilampirkan.');
    } else {
      perlu(p.bodyRef, 'Acuan badan');
      tambah(rujukan('Acuan badan', p.bodyRef));
      if (teks(p.bodyRef)) ikuti.push('Tubuh, wajah, pakaian, dan warna harus sama dengan gambar acuan badan yang dilampirkan.');
    }
  } else {
    if (['monster_dasar', 'monster_jurus', 'bos_tempur', 'bos_jurus'].includes(jenis)) perlu(kartu.ref, 'Acuan');
    tambah(rujukan('Acuan', kartu.ref));
    if (teks(kartu.ref)) ikuti.push('Bentuk, warna, dan gaya harus sama dengan gambar acuan yang dilampirkan.');
  }

  // Jenis aset, instruksi, dan catatan aset
  let kepala = '';
  let aset = null;
  let ukuran = preset.ukuran;
  let langkah = [{ judul: '', instruksi: [], lampiran: [] }];
  const catat = (kind, variant) => ({ appearance: objek ? 'dasar' : tampil?.key ?? 'p1', kind, variant });
  const isiLangkah = (...t) => { langkah[0].instruksi.push(...t); };

  if (jenis === 'wajah') {
    kepala = 'Buat 1 gambar acuan wajah: wajah dan bahu satu tokoh.';
    aset = catat('reference', 'wajah');
  } else if (jenis === 'badan') {
    kepala = 'Buat 1 gambar acuan seluruh badan satu tokoh.';
    aset = catat('reference', 'badan');
  } else if (jenis === 'potret') {
    const e = Object.hasOwn(EKSPRESI, opsi.ekspresi) ? opsi.ekspresi : 'normal';
    kepala = `Buat 1 potret satu tokoh dengan ekspresi ${e}.`;
    // Teks khas menggantikan gambaran umum sepenuhnya, supaya tidak ada dua aturan yang bertentangan.
    const khas = teks(kartu.expressionNotes?.[e]);
    if (khas) isiLangkah(`Wajah (aturan utama, ekspresi khas tokoh ini; mengalahkan gambaran umum ekspresi ${e}): ${khas}`);
    else {
      isiLangkah(`Wajah: ${EKSPRESI[e]}.`);
      if (e === 'normal') isiLangkah('Ekspresi datar dan netral.');
      isiLangkah('Sesuaikan cara mengekspresikannya dengan kepribadian tokoh ini, jangan memakai raut marah atau emosi yang seragam.');
    }
    if (e !== 'normal') {
      lampiran.push('Potret normal tokoh ini (hasil sebelumnya)');
      isiLangkah('Pakai potret normal yang dilampirkan. HANYA wajah yang berubah: rambut, pakaian, sudut kepala, besar, dan letak tidak boleh bergeser.');
      if (teks(kartu.personality)) isiLangkah(`Warnai ekspresi sesuai kepribadiannya: ${teks(kartu.personality)}`);
    }
    aset = catat('portrait', e);
  } else if (WALK.includes(jenis) || jenis === 'diam') {
    const arah = daftarArah(opsi.cermin !== false).includes(opsi.arah) ? opsi.arah : 'kanan';
    const samping = arah === 'kanan' || arah === 'kiri';
    if (jenis === 'diam') {
      kepala = `Buat 1 pose diam di peta, tokoh ${HADAP[arah]}.`;
      isiLangkah('Berdiri santai, kedua kaki menapak, lengan di samping badan.');
      aset = catat('idle', arah);
    } else {
      const n = jenis === 'jalan6' ? 3 : 2;
      kepala = `Buat 1 gambar berisi ${n} pose berjalan berjajar dari tokoh yang sama, ${HADAP[arah]}.`;
      const A = samping ? 'kaki DEKAT (dari penonton)' : 'kaki di sisi kiri gambar';
      const B = samping ? 'kaki JAUH (dari penonton)' : 'kaki di sisi kanan gambar';
      const pose = (depan, belakang) => [
        `Langkah lebar: ${depan} di depan, ${belakang} di belakang.`,
        n === 3 ? `Berat turun: badan paling rendah, bertumpu pada ${depan}.` : '',
        `Kaki melewati: ${belakang} mengayun melewati ${depan} yang menapak.`,
      ].filter(Boolean);
      const umum = ['Lengan berayun berlawanan dengan kaki.', samping ? 'Kaki JAUH diberi warna lebih gelap daripada kaki DEKAT.' : ''];
      langkah = [
        { judul: 'Langkah 1', lampiran: [], instruksi: [`Pose dari kiri ke kanan: ${nomor(pose(A, B))}`, ...umum] },
        {
          judul: 'Langkah 2',
          lampiran: ['Hasil Langkah 1'],
          instruksi: [
            `Lampiran berisi hasil Langkah 1. Buat ${n === 3 ? 'tiga' : 'dua'} pose yang sama, tetapi dengan kaki KEBALIKAN dari lampiran.`,
            `Pose dari kiri ke kanan: ${nomor(pose(B, A))}`, ...umum,
          ],
        },
      ];
      aset = catat('walk', arah);
    }
  } else if (jenis === 'tempur') {
    const [id, nama, rinci] = semuaPose.find(([k]) => k === opsi.pose) ?? semuaPose[0];
    const bebas = id === 'bebas' ? perlu(opsi.poseTeks, 'Pose bebas (tulis di atas)') : '';
    kepala = 'Buat 1 pose tempur satu tokoh, menghadap ke kanan.';
    if (id !== 'bebas') isiLangkah(`Pose: ${nama.toLowerCase()}, ${rinci}.`);
    else if (bebas) isiLangkah(`Pose: ${bebas}`);
    const jadi = data.assets.filter((a) => a.ownerId === kartu.id && a.appearance === tampil?.key && a.kind === 'combat'
      && TERKUNCI.includes(a.status));
    if (jadi.length) {
      lampiran.push(`Pose tempur yang sudah disetujui: ${jadi.map((a) => teks(a.fileName) || teks(a.variant) || a.id).join(', ')}`);
      isiLangkah('Samakan gaya dan ukuran tokoh dengan pose tempur yang sudah jadi (dilampirkan).');
    }
    aset = catat('combat', id === 'bebas' ? `bebas_${idDariNama(bebas).slice(0, 40)}` : id);
  } else if (jenis === 'monster_acuan') {
    kepala = 'Buat 1 gambar acuan monster, seluruh badan, menghadap ke kiri.';
    aset = catat('reference', 'badan');
  } else if (jenis === 'monster_dasar' || jenis === 'bos_tempur') {
    const bos = jenis === 'bos_tempur';
    const isiBaris = ['diam (4 frame berurutan)', ...(bos ? [] : [`serangan: ${KOLOM_SERANG.join(', ')}`]),
      'terkena (4 frame berurutan)', 'tumbang (4 frame berurutan)'];
    kepala = `Buat 1 lembar sprite ${bos ? 'tempur bos' : 'dasar monster'} 4 kolom × ${isiBaris.length} baris, menghadap ke kiri.`;
    isiLangkah(...isiBaris.map((t, i) => `Baris ${i + 1}: ${t}.`));
    ukuran = `${4 * sel}×${isiBaris.length * sel}`;
    aset = catat('combat', bos ? 'bos' : 'dasar');
  } else if (jenis === 'monster_jurus' || jenis === 'bos_jurus') {
    const bos = jenis === 'bos_jurus';
    const kolom = bos ? 6 : 4;
    perlu(kartu.skills, 'Jurus');
    kepala = `Buat 1 lembar sprite jurus ${bos ? 'bos' : 'monster'}, ${kolom} kolom${jurus.length ? ` × ${jurus.length} baris` : ''}, menghadap ke kiri.`;
    isiLangkah(bos ? 'Tiap baris berisi 6 frame berurutan satu jurus, dari ancang-ancang sampai selesai.' : `Kolom tiap baris: ${KOLOM_SERANG.join(', ')}.`,
      ...jurus.map((j, i) => `Baris ${i + 1}: ${j}`));
    lampiran.push(`Lembar ${bos ? 'tempur bos' : 'dasar monster'} yang sudah jadi (bila ada)`);
    ukuran = jurus.length ? `${kolom * sel}×${jurus.length * sel}` : '';
    aset = catat('skill', bos ? 'jurus_bos' : 'jurus');
  } else {
    kepala = {
      latar: 'Buat 1 gambar latar.', ubin: 'Buat 1 ubin peta.', prop: 'Buat 1 gambar benda (prop).',
      faceless: 'Buat 1 gambar NPC tanpa wajah (faceless).',
    }[jenis];
    aset = catat('other', jenis);
  }

  const bagian = (judul, isi) => (isi.length ? `${judul}:\n${isi.join('\n')}` : '');
  const ukuranPakai = teks(opsi.ukuran) || ukuran;
  return {
    kosong: kurang,
    aset,
    ukuranBawaan: ukuran,
    langkah: langkah.map((l) => ({
      judul: l.judul,
      lampiran: [...lampiran, ...l.lampiran],
      teks: [
        kepala,
        bagian(objek ? 'Ciri' : 'Ciri tetap', ciri),
        bagian('Penampilan', penampilan),
        bagian('Pengecualian untuk penampilan ini (mengalahkan ciri tetap di atas)', teks(p.traitExceptions) ? [teks(p.traitExceptions)] : []),
        bagian('Instruksi', [...ikuti, ...l.instruksi, sesuaiSel(teks(preset.gaya))].filter(Boolean)),
        bagian('Larangan', [teks(objek ? kartu.prohibitions : p.prohibitions), teks(preset.larangan)].filter(Boolean)),
        bagian('Syarat teknis', [ukuranPakai && `Ukuran gambar: ${ukuranPakai}.`, sesuaiSel(teks(preset.teknis)).replaceAll('{sel}', sel)].filter(Boolean)),
      ].filter(Boolean).join('\n\n'),
    })),
  };
}

// ---------- Perbaiki gambar ----------
export const ALASAN = {
  kaki: ['Kaki tertukar', 'Kakinya tertukar: tukar posisi kaki kiri dan kanan, lengan tetap berlawanan dengan kaki.'],
  sama: ['Pose sama', 'Posenya sama dengan pose lain: buat pose yang jelas berbeda sesuai urutan gerak.'],
  pakaian: ['Pakaian berubah', 'Pakaiannya berubah: kembalikan seperti pada gambar acuan.'],
  ukuran: ['Ukuran beda', 'Ukuran tokohnya beda: samakan tinggi, proporsi, dan garis kaki dengan bagian lain.'],
  senjata: ['Senjata muncul', 'Ada senjata yang tidak diminta: hapus senjata beserta sarungnya.'],
  lain: ['Lainnya', ''],
};

// pilihan: { bagian: [teks], bagianLain, alasan: [kunci], alasanLain, langkah }
export function susunPerbaikan(data, opsi, pilihan) {
  const hasil = susunPrompt(data, opsi);
  if (!hasil) return null;
  const { kartu, objek } = cariKartuPrompt(data, opsi.id);
  const p = (objek ? null : cariPenampilan(kartu, opsi.appearance)) ?? {};
  const bagian = [...pilihan.bagian, teks(pilihan.bagianLain)].filter(Boolean);
  const masalah = pilihan.alasan.filter((k) => k !== 'lain' && ALASAN[k]).map((k) => ALASAN[k][1]);
  if (pilihan.alasan.includes('pakaian') && teks(p.clothing)) masalah.push(`Pakaian yang benar: ${teks(p.clothing)}`);
  if (pilihan.alasan.includes('lain') && teks(pilihan.alasanLain)) masalah.push(teks(pilihan.alasanLain));
  if (!bagian.length || !masalah.length) return null;
  const rujukan = hasil.langkah[pilihan.langkah ?? 0] ?? hasil.langkah[0];
  return {
    lampiran: ['Gambar sebelumnya yang mau diperbaiki', ...rujukan.lampiran.filter((t) => t !== 'Hasil Langkah 1')],
    teks: [
      'Perbaiki gambar sebelumnya yang saya lampirkan. Jangan membuat gambar baru dari awal.',
      `Perbaiki HANYA: ${bagian.join('; ')}.`,
      `Masalah:\n${masalah.join('\n')}`,
      'Yang harus tetap sama persis: semua bagian lain, wajah, rambut, pakaian, warna, gaya, arah hadap, susunan dan jumlah pose, ukuran gambar, dan latar.',
    ].join('\n\n'),
  };
}

// ---------- Catatan aset "prompt siap" ----------
export const idAset = (ownerId, a) => `${ownerId}:${a.appearance}:${a.kind}:${a.variant}`;
export const TERKUNCI = ['disetujui', 'terpasang'];

// Mengembalikan status lama bila perlu ditanyakan dulu (paksa = false), selain itu null.
export function tandaiSiap(data, ownerId, aset, paksa = false) {
  const id = idAset(ownerId, aset);
  const ada = data.assets.find((a) => a.id === id);
  if (!ada) {
    data.assets.push({ id, ownerId, ...aset, need: 'diperlukan', status: 'prompt_siap', fileName: '', notes: '' });
  } else {
    if (TERKUNCI.includes(ada.status) && !paksa) return ada.status;
    ada.status = 'prompt_siap';
  }
  return null;
}
