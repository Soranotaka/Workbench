// Preset bawaan dan ubahan pemilik (data.presets). Tanpa DOM.
const GAYA = 'Cahaya hangat dari kiri atas, bayangan dingin kebiruan, garis tepi gelap (bukan hitam murni), tidak isometrik.';
const SPRITE = 'Pixel art, mengikuti gaya gambar lampiran. ';
const BADAN_SPRITE = 'Tinggi tubuh setara 96 px pada sel 128, semua kaki pada satu garis. ';
const BERSIH = 'Jangan ada latar, kotak-kotak transparansi palsu, teks, bingkai, efek, darah, atau bayangan tanah.';
const TRANSPARAN = 'Latar transparan asli (PNG).';

const p = (id, untuk, nama, senjata, gaya, larangan, teknis, ukuran) =>
  ({ id, untuk, nama, senjata, gaya, larangan, teknis, ukuran });

export const BAWAAN = [
  p('deskripsi', 'tokoh', 'Deskripsi gambar', null,
    'Tulis hanya yang terlihat di gambar. Bila sesuatu tidak ada, tulis "tidak terlihat". Jangan menebak.',
    'Jangan tulis raut wajah di ciri khas. Kiri dan kanan menurut tokohnya, bukan menurut yang melihat.',
    'Sebutkan apakah tokoh memakai kacamata.', ''),
  p('wajah', 'tokoh', 'Acuan wajah', 'tanpa',
    `Menghadap lurus ke depan, ekspresi datar. ${GAYA}`, BERSIH, TRANSPARAN, '2048×2048 (persegi)'),
  p('badan', 'tokoh', 'Acuan seluruh badan', 'ikut',
    `Berdiri tegak menghadap depan, seluruh badan dari kepala sampai kaki terlihat. ${GAYA}`, BERSIH, TRANSPARAN, 'tinggi ±2048, gambar tegak'),
  p('potret', 'tokoh', 'Potret', 'tanpa',
    `Setengah badan sampai perut, menghadap depan atau sedikit menyerong. Gaya mengikuti potret lampiran. ${GAYA}`, BERSIH,
    `Garis mata 36% dari atas, tengah wajah 48% dari kiri, tinggi kepala 43% dari tinggi kanvas, seluruh kepala terlihat. ${TRANSPARAN}`,
    '2048×2048 (persegi)'),
  p('jalan6', 'tokoh', 'Jalan 6 frame', 'tanpa', SPRITE + BADAN_SPRITE + GAYA, BERSIH,
    `Pose berjajar mendatar dengan jarak lebar, ukuran tokoh sama persis. Tiap pose nanti masuk sel 128×128 (lembar akhir 768×512). ${TRANSPARAN}`,
    'gambar mendatar, lebar ±2048'),
  p('jalan4', 'tokoh', 'Jalan 4 frame', 'tanpa', SPRITE + BADAN_SPRITE + GAYA, BERSIH,
    `Pose berjajar mendatar dengan jarak lebar, ukuran tokoh sama persis. Tiap pose nanti masuk sel 128×128 (lembar akhir 512×512). ${TRANSPARAN}`,
    'gambar mendatar, lebar ±2048'),
  p('diam', 'tokoh', 'Diam di peta', 'tanpa', SPRITE + BADAN_SPRITE + GAYA, BERSIH,
    `Satu pose saja, nanti masuk sel 128×128. ${TRANSPARAN}`, '1024×1024 (persegi)'),
  p('tempur', 'tokoh', 'Pose tempur', 'ikut', SPRITE + BADAN_SPRITE + GAYA, BERSIH,
    `Satu pose saja, nanti masuk sel 128×128 (lembar akhir 4×4). ${TRANSPARAN}`, '1024×1024 (persegi)'),
  p('monster_acuan', 'monster', 'Acuan monster', null,
    `Seluruh badan terlihat. Pixel art. ${GAYA}`, BERSIH, TRANSPARAN, '2048×2048 (persegi)'),
  p('monster_dasar', 'monster', 'Lembar dasar monster', null, SPRITE + GAYA, BERSIH,
    `Grid 4 kolom × 4 baris, tiap sel {sel}×{sel}, ukuran monster sama di semua sel, tanpa garis pemisah. ${TRANSPARAN}`, ''),
  p('monster_jurus', 'monster', 'Lembar jurus monster', null, SPRITE + GAYA, BERSIH,
    `Grid 4 kolom, satu baris per jurus, tiap sel {sel}×{sel}, ukuran monster sama di semua sel, tanpa garis pemisah. ${TRANSPARAN}`, ''),
  p('bos_tempur', 'monster', 'Lembar tempur bos', null, SPRITE + GAYA, BERSIH,
    `Grid 4 kolom × 3 baris, tiap sel {sel}×{sel}, ukuran bos sama di semua sel, tanpa garis pemisah. ${TRANSPARAN}`, ''),
  p('bos_jurus', 'monster', 'Lembar jurus bos', null, SPRITE + GAYA, BERSIH,
    `Grid 6 kolom, satu baris per jurus, tiap sel {sel}×{sel}, ukuran bos sama di semua sel, tanpa garis pemisah. ${TRANSPARAN}`, ''),
  p('latar', 'latar', 'Latar', null, GAYA, 'Jangan ada teks, bingkai, atau antarmuka.',
    'Gambar tegak, tidak transparan, penuh sampai ke tepi.', '720×1280 (tegak)'),
  p('ubin', 'ubin', 'Ubin', null, `Pixel art, dilihat sebagai ubin peta. ${GAYA}`, 'Jangan ada teks, bingkai, atau garis tepi ubin.',
    'Harus menyambung mulus di semua sisi (atas, bawah, kiri, kanan).', '64×64'),
  p('prop', 'prop', 'Prop', null, GAYA, BERSIH, TRANSPARAN, 'bebas'),
  p('faceless', 'faceless', 'NPC faceless', null,
    `Wajah tertutup bayangan lembut, tanpa mata, hidung, dan mulut. Tidak menyeramkan. ${GAYA}`, BERSIH, TRANSPARAN,
    'persegi ±1024 (hasil akhir 512×512)'),
];

export const KOLOM_UBAH = ['gaya', 'larangan', 'teknis'];
const bawaan = (id) => BAWAAN.find((x) => x.id === id);
const ubahan = (data, id) => data.presets.find((x) => x?.id === id);

function gabungkan(dasar, u, id) {
  const hasil = { ...dasar, id, jenis: dasar.id, salinan: id !== dasar.id, diubah: false, aktif: !u?.nonaktif };
  for (const k of [...KOLOM_UBAH, 'nama']) {
    if (typeof u?.[k] === 'string') { hasil[k] = u[k]; hasil.diubah = true; }
  }
  return hasil;
}

// Semua preset: bawaan (dengan ubahannya), lalu salinan.
export function daftarPreset(data) {
  return [
    ...BAWAAN.map((b) => gabungkan(b, ubahan(data, b.id), b.id)),
    ...data.presets.filter((u) => u && !bawaan(u.id) && bawaan(u.dasar)).map((u) => gabungkan(bawaan(u.dasar), u, u.id)),
  ];
}
export const cariPreset = (data, id) => daftarPreset(data).find((x) => x.id === id);

function catatan(data, id) {
  let u = ubahan(data, id);
  if (!u) data.presets.push(u = { id });
  return u;
}
// Hanya yang berbeda dari bawaan yang disimpan.
export function simpanPreset(data, id, isi) {
  const u = catatan(data, id);
  const dasar = bawaan(u.dasar ?? id);
  for (const [k, v] of Object.entries(isi)) {
    if (k !== 'nama' && v === dasar[k]) delete u[k];
    else u[k] = v;
  }
  rapikan(data);
}
export function aturAktif(data, id, aktif) {
  const u = catatan(data, id);
  if (aktif) delete u.nonaktif;
  else u.nonaktif = true;
  rapikan(data);
}
export function gandakanPreset(data, id) {
  const asal = cariPreset(data, id);
  let n = 1;
  while (ubahan(data, `${asal.jenis}_salinan_${n}`)) n++;
  const u = { id: `${asal.jenis}_salinan_${n}`, dasar: asal.jenis, nama: `${bawaan(asal.jenis).nama} (salinan ${n})` };
  for (const k of KOLOM_UBAH) u[k] = asal[k];
  data.presets.push(u);
  return u.id;
}
export function kembalikanPreset(data, id) {
  const u = ubahan(data, id);
  if (!u) return;
  for (const k of [...KOLOM_UBAH, 'nonaktif']) delete u[k];
  if (!u.dasar) delete u.nama;
  rapikan(data);
}
// Catatan kosong untuk preset bawaan dibuang.
function rapikan(data) {
  data.presets = data.presets.filter((u) => !bawaan(u?.id) || Object.keys(u).length > 1);
}
