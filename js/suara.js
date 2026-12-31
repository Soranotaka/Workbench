// Daftar suara: batas per jenis, tempelan, saringan, kredit, dan pencarian di web. Tanpa DOM.
// Bidang data (semuanya boleh tidak ada): data.sounds, data.soundTypes (jenis pencarian tambahan), data.soundLimits.
// Satu suara boleh punya resep (efek buatan sendiri, lihat efek.js).
import { JENIS_SUARA, STATUS_SUARA, LISENSI, idDariNama, kosong, salin } from './model.js';

// Bawaan Menara Aeterna. Disalin ke data game saat suara pertama dicatat. 1 KB = 1000 byte.
const BATAS_MENARA = {
  lagu: { ekstensi: 'mp3', maksByte: 2500000, ulang: true },
  efek: { ekstensi: 'ogg', maksByte: 60000 },
  seruan: { ekstensi: 'ogg', mono: true, maksByte: 60000, maksDetik: 0.8, maksDetikBos: 1.5 },
  jingle: { ekstensi: 'ogg', maksByte: 100000 },
  suasana: { ekstensi: 'ogg', mono: true, maksByte: 300000, minDetik: 5, maksDetik: 40, lufs: -20, puncakDb: -1, ulang: true },
};

// Batas yang berlaku untuk sebuah game, atau null bila game itu tidak punya.
export const batasSuara = (data, idGame) => data.soundLimits ?? (idGame === 'menara_aeterna' ? BATAS_MENARA : null);

export function siapkanBatas(data, idGame) {
  const batas = batasSuara(data, idGame);
  if (batas && !data.soundLimits) data.soundLimits = salin(batas);
}

const angka = (n) => String(n).replace('.', ',');
const besar = (b) => (b >= 1000000 ? `${angka(b / 1000000)} MB` : `${angka(b / 1000)} KB`);

export function teksBatas(batas, jenis) {
  const b = batas?.[jenis];
  if (!b) return '';
  return [
    b.ekstensi ? `.${b.ekstensi}${b.mono ? ' mono' : ''}` : '',
    b.maksByte ? `paling besar ${besar(b.maksByte)}` : '',
    b.maksDetik ? `${b.minDetik ? `${angka(b.minDetik)} sampai ` : 'paling lama '}${angka(b.maksDetik)} detik${b.maksDetikBos ? ` (bos ${angka(b.maksDetikBos)})` : ''}` : '',
    b.lufs !== undefined ? `sekitar ${b.lufs} LUFS` : '',
    b.puncakDb !== undefined ? `puncak ${b.puncakDb} dB` : '',
    b.ulang ? 'bisa diulang' : '',
  ].filter(Boolean).join(', ');
}

// ---------- Daftar ----------
export const statusSuara = (s) => (kosong(s.status) ? 'belum' : s.status);
export const namaSuara = (s) => s.nama?.trim() || s.kode?.trim() || s.id;
const urut = Object.keys(JENIS_SUARA);
const banding = (a, b) => a.localeCompare(b, 'id', { numeric: true });

export function saringSuara(daftar, { jenis = '', status = '' } = {}) {
  return daftar.filter((s) => (!jenis || s.jenis === jenis) && (!status || statusSuara(s) === status))
    .sort((a, b) => urut.indexOf(a.jenis) - urut.indexOf(b.jenis)
      || !a.kode - !b.kode || banding(a.kode ?? '', b.kode ?? '') || banding(namaSuara(a), namaSuara(b)));
}

export const kodeTerpakai = (daftar, kode, kecualiId) => !kosong(kode)
  && daftar.some((s) => s.id !== kecualiId && String(s.kode ?? '').trim().toLowerCase() === kode.trim().toLowerCase());

function idBebas(dasar, daftar) {
  const awal = dasar.slice(0, 40) || 'suara';
  let id = awal;
  for (let n = 2; daftar.some((s) => s.id === id); n++) id = `${awal}_${n}`;
  return id;
}

// ID diambil dari kode (atau nama), supaya daftar yang sama di dua tempat menyatu saat digabung.
export function tambahSuara(data, { kode = '', nama, jenis }) {
  data.sounds ??= [];
  const baru = {
    id: idBebas(idDariNama(kode || nama), data.sounds), kode: kode.trim(), nama: nama.trim(), jenis,
    status: 'belum', catatan: '', judul: '', sumber: '', pembuat: '', lisensi: '', tautan: '', berkas: '',
  };
  data.sounds.push(baru);
  return baru;
}

// ---------- Tempel daftar ----------
const NAMA_JENIS_TEMPEL = {
  lagu: 'lagu', efek: 'efek', seruan: 'seruan', geraman: 'seruan', 'seruan dan geraman': 'seruan', jingle: 'jingle', suasana: 'suasana',
};

// Satu baris: kode, nama, jenis (kode boleh kosong). Pemisah: tab, "|", ";", atau koma.
// Hasil: { masuk: [{ kode, nama, jenis }], gagal: [{ baris, teks, alasan }] }. Tidak ada yang ditebak.
export function bacaTempelan(teks, daftar = []) {
  const masuk = [];
  const gagal = [];
  const semua = [...daftar];
  String(teks).split(/\r?\n/).forEach((mentah, i) => {
    const t = mentah.trim();
    if (!t) return;
    const tolak = (alasan) => gagal.push({ baris: i + 1, teks: t, alasan });
    const pemisah = ['\t', '|', ';', ','].find((p) => mentah.includes(p));
    const bagian = pemisah ? mentah.split(pemisah).map((x) => x.trim()) : [t];
    if (bagian.length !== 3) return tolak('harus tiga bagian: kode, nama, jenis');
    const [kode, nama, tulisanJenis] = bagian;
    const jenis = NAMA_JENIS_TEMPEL[tulisanJenis.toLowerCase().replace(/\s+/g, ' ')];
    if (!nama) return tolak('nama kosong');
    if (!jenis) return tolak(`jenis "${tulisanJenis}" tidak dikenal`);
    if (kodeTerpakai(semua, kode)) return tolak(`kode "${kode}" sudah ada`);
    if (!kode && semua.some((s) => s.jenis === jenis && String(s.nama).trim().toLowerCase() === nama.toLowerCase())) return tolak('nama itu sudah ada');
    masuk.push({ kode, nama, jenis });
    semua.push({ id: '', kode, nama, jenis });
    return undefined;
  });
  return { masuk, gagal };
}

// ---------- Kredit ----------
export const ASAL_SENDIRI = 'Buatan sendiri (Workbench)';
export const ASAL_REKAMAN = 'Rekaman sendiri';

// Buatan sendiri: punya resep atau direkam sendiri, dan tidak mencatat asal dari luar.
export const buatanSendiri = (s) => (!!s.resep || s.sumber === ASAL_REKAMAN) && ['pembuat', 'lisensi', 'tautan'].every((k) => kosong(s[k]));

// Suara yang dipakai: sudah ada bahan atau selesai. CC-BY selalu ikut, apa pun statusnya.
export const masukKredit = (s) => !buatanSendiri(s) && (statusSuara(s) !== 'belum' || s.lisensi === 'cc_by');

// Peringatan lisensi satu suara, atau ''.
export function peringatan(s) {
  if (s.lisensi === 'nc') return 'Lisensi NC: tidak boleh dipakai untuk game yang menghasilkan uang.';
  if (s.lisensi === 'lain') return 'Lisensi tidak jelas: sebaiknya jangan dipakai.';
  if (!masukKredit(s)) return '';
  if (kosong(s.lisensi)) return 'Lisensi belum diisi.';
  const kurang = [kosong(s.pembuat) ? 'pembuat' : '', kosong(s.tautan) ? 'tautan' : ''].filter(Boolean);
  return s.lisensi === 'cc_by' && kurang.length ? `CC-BY wajib dikredit, tetapi ${kurang.join(' dan ')} belum diisi.` : '';
}

const atauKosong = (v, apa) => (kosong(v) ? `(${apa} belum diisi)` : v.trim());

// { teks, jumlah, peringatan: [..] }. Baris yang sama persis hanya ditulis sekali.
export function kredit(daftar) {
  const dipakai = saringSuara(daftar.filter(masukKredit));
  const baris = dipakai.map((s) => `"${s.judul?.trim() || namaSuara(s)}" oleh ${atauKosong(s.pembuat, 'pembuat')}. `
    + `Lisensi: ${kosong(s.lisensi) ? '(belum diisi)' : LISENSI[s.lisensi]}. ${atauKosong(s.tautan, 'tautan')}`);
  const unik = [...new Set(baris)];
  return {
    teks: unik.join('\n'),
    jumlah: unik.length,
    peringatan: dipakai.filter(peringatan).map((s) => `${[s.kode, namaSuara(s)].filter((x, i, a) => x && a.indexOf(x) === i).join(' ')}: ${peringatan(s)}`),
  };
}

// ---------- Berkas yang dibuat di alat ----------
const namaBersih = (nama) => String(nama ?? '').trim().replace(/\.(ogg|mp3|wav|webm|m4a)$/i, '');

// Nama berkas dari kebutuhan (kolom "Nama berkas" menang), atau dari resepnya.
export function namaBerkasEfek(s, resep) {
  if (!s) return `efek_${resep.macam}_${resep.acak}.ogg`;
  return `${namaBersih(s.berkas) || s.id}.ogg`;
}

// Tanpa kebutuhan: dari nama berkas asal. ekstensi: 'ogg' untuk hasil olahan.
export const namaBerkasRapi = (s, asal) => `${s ? namaBersih(s.berkas) || s.id : namaBersih(asal).replace(/[\\/:*?"<>|]+/g, '_') || 'suara'}.ogg`;

// gantiAsal: buang catatan asal dari luar, karena bunyinya sekarang buatan sendiri.
export function pakaiResep(s, resep, berkas, gantiAsal = false) {
  s.resep = salin(resep);
  s.berkas = berkas;
  if (statusSuara(s) === 'belum') s.status = 'bahan';
  if (gantiAsal) Object.assign(s, { judul: '', sumber: '', pembuat: '', lisensi: '', tautan: '' });
  if (kosong(s.sumber) || s.sumber === ASAL_REKAMAN) s.sumber = ASAL_SENDIRI;
}

// Suara dari berkas atau rekaman menggantikan bahan lama, jadi resep tidak berlaku lagi.
export function pakaiBerkas(s, berkas, { rekaman = false, gantiAsal = false } = {}) {
  delete s.resep;
  s.berkas = berkas;
  if (statusSuara(s) === 'belum') s.status = 'bahan';
  if (s.sumber === ASAL_SENDIRI || s.sumber === ASAL_REKAMAN) s.sumber = '';
  if (gantiAsal) Object.assign(s, { judul: '', sumber: '', pembuat: '', lisensi: '', tautan: '' });
  if (rekaman && kosong(s.sumber)) s.sumber = ASAL_REKAMAN;
}

// ---------- Cari di web ----------
const j = (jenis, daftar) => daftar.map(([nama, kata]) => ({ id: idDariNama(nama), jenis, nama, kata }));

export const JENIS_CARI = [
  ...j('efek', [
    ['Tombol menu', 'menu click'], ['Tombol batal', 'menu back'], ['Pilihan disetujui', 'confirm'], ['Salah / tidak bisa', 'error buzz'],
    ['Koin didapat', 'coin pickup'], ['Barang didapat', 'item pickup'], ['Naik level', 'level up'], ['Peti dibuka', 'chest open'],
    ['Pintu dibuka', 'door open'], ['Langkah kaki', 'footsteps'], ['Ayunan pedang', 'sword swing'], ['Pukulan', 'punch hit'],
    ['Panah ditembak', 'arrow shoot'], ['Tangkisan perisai', 'shield block'], ['Sihir api', 'fire spell'], ['Sihir es', 'ice spell'],
    ['Sihir petir', 'lightning spell'], ['Penyembuhan', 'healing spell'], ['Penguat (buff)', 'power up'], ['Efek buruk (debuff)', 'debuff curse'],
    ['Ledakan', 'explosion'], ['Teleport', 'teleport'], ['Lonceng kecil', 'small bell'], ['Minum ramuan', 'potion drink'],
  ]),
  ...j('seruan', [
    ['Seruan menyerang', 'attack grunt'], ['Teriakan kesakitan', 'pain grunt'], ['Geraman monster', 'monster growl'],
    ['Auman bos', 'monster roar'], ['Monster mati', 'monster death'],
  ]),
  ...j('jingle', [['Menang', 'victory jingle'], ['Kalah', 'game over jingle'], ['Dapat hadiah', 'reward jingle']]),
  ...j('lagu', [
    ['Lagu judul', 'title theme'], ['Lagu kota', 'town theme'], ['Lagu penjelajahan', 'adventure theme'],
    ['Lagu pertempuran', 'battle theme'], ['Lagu bos', 'boss battle'], ['Lagu sedih', 'sad theme'],
  ]),
  ...j('suasana', [
    ['Hujan', 'rain loop'], ['Angin', 'wind loop'], ['Hutan', 'forest ambience'], ['Air mengalir', 'stream water loop'],
    ['Gua', 'cave ambience'], ['Api unggun', 'campfire loop'], ['Keramaian pasar', 'market crowd'], ['Malam (jangkrik)', 'night crickets'],
  ]),
];

export function tambahJenisCari(data, { nama, kata, jenis }) {
  data.soundTypes ??= [];
  const dipakai = [...JENIS_CARI, ...data.soundTypes];
  const baru = { id: idBebas(idDariNama(nama), dipakai), jenis, nama: nama.trim(), kata: kata.trim() };
  data.soundTypes.push(baru);
  return baru;
}

// Halaman pencarian biasa di tiap situs (bukan API). musik: true untuk lagu dan jingle.
export function alamatCari(kata, musik = false) {
  const q = encodeURIComponent(kata.trim());
  return [
    { nama: 'Freesound (hanya CC0)', url: `https://freesound.org/search/?q=${q}&f=${encodeURIComponent('license:"Creative Commons 0"')}` },
    { nama: 'OpenGameArt', url: `https://opengameart.org/art-search-advanced?keys=${q}&field_art_type_tid%5B%5D=${musik ? 12 : 13}` },
    { nama: 'Openverse', url: `https://openverse.org/search/audio?q=${q}` },
  ];
}

export { JENIS_SUARA, STATUS_SUARA, LISENSI };
