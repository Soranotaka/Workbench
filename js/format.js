// Aturan lembar tempur, jurus, dan monster (P0 game 5.2, 5.2c, 5.2d, 5.7). Bila aturan berubah, ubah di sini saja.
// pemilik: 'tokoh' | 'monster'    berkas: {id} diganti ID (tokoh ditambah _s<n> bila ada nomor skin)
// sel: ukuran yang boleh (px); yang kedua dipakai mini bos dan bos    kb: batas ukuran berkas (1 KB = 1000 byte)
// baris: { nama, pose: nama kolom, varian: varian aset tiap kolom (tokoh) }; null = satu jurus per baris
// serang: nomor frame "kena" (mulai 1); barisSerang: baris yang punya titik serang (mulai 0), null = semua
// aset: jenis dan varian untuk daftar aset
export const KAKI = 0.0625; // jarak titik kaki dari tepi bawah sel
export const JURUS_MAKS = 8; // baris terbanyak pada lembar jurus
export const TINGGI_BAWAAN = 0.75; // tinggi tubuh terhadap sel (96 px pada sel 128)

const SERANG = ['Ancang-ancang', 'Tahan', 'Ayun', 'Kena'];

export const FORMAT = {
  tokoh_tempur: {
    nama: 'Tempur tokoh', pemilik: 'tokoh', berkas: 'char_{id}_battle.webp', sel: [128], kolom: 4, kb: 250,
    baris: [
      { nama: 'Siaga', varian: ['siaga_1', 'siaga_2', 'siaga_3', 'siaga_4'] },
      { nama: 'Serangan', pose: SERANG, varian: ['ancang', 'tahan', 'ayun', 'kena'] },
      { nama: 'Bertahan', pose: ['Siap', 'Tangkis', 'Balas', 'Kembali'], varian: ['siap_tangkis', 'tangkis', 'balas', 'kembali'] },
      { nama: 'Terkena sampai bangkit', pose: ['Terkena', 'Terhuyung', 'Tumbang', 'Bangkit'], varian: ['terkena', 'terhuyung', 'tumbang', 'bangkit'] },
    ],
    serang: 0, barisSerang: [], aset: { kind: 'combat', variant: null },
  },
  tokoh_jurus: {
    nama: 'Jurus tokoh', pemilik: 'tokoh', berkas: 'char_{id}_skill.webp', sel: [128], kolom: 4, kb: 250,
    baris: null, serang: 4, barisSerang: null, aset: { kind: 'skill', variant: 'jurus' },
  },
  monster_dasar: {
    nama: 'Dasar monster', pemilik: 'monster', berkas: '{id}.png', sel: [96, 128], kolom: 4, kb: 300,
    baris: [{ nama: 'Diam' }, { nama: 'Serangan', pose: SERANG }, { nama: 'Terkena' }, { nama: 'Tumbang' }],
    serang: 4, barisSerang: [1], aset: { kind: 'combat', variant: 'dasar' },
  },
  monster_jurus: {
    nama: 'Jurus monster', pemilik: 'monster', berkas: '{id}_skill.webp', sel: [96, 128], kolom: 4, kb: 100,
    baris: null, serang: 4, barisSerang: null, aset: { kind: 'skill', variant: 'jurus' },
  },
  bos_tempur: {
    nama: 'Tempur bos', pemilik: 'monster', berkas: '{id}_battle.webp', sel: [256], kolom: 4, kb: 250,
    baris: [{ nama: 'Diam' }, { nama: 'Terkena' }, { nama: 'Tumbang' }],
    serang: 0, barisSerang: [], aset: { kind: 'combat', variant: 'bos' },
  },
  bos_jurus: {
    nama: 'Jurus bos', pemilik: 'monster', berkas: '{id}_skill.webp', sel: [256], kolom: 6, kb: 500,
    baris: null, serang: 6, barisSerang: null, aset: { kind: 'skill', variant: 'jurus_bos' },
  },
};
