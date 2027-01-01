// Bagian Backup di tab Aset: simpan/cek/pulihkan gambar, cara teks, kembalikan.
import { bacaBackupBerlabel, banding, gabung, gantiSemua, idDariNama, isiSama, ringkasIsi, teksBackup } from './model.js';
import { aktif, bacaDaftar, gameLainPerluBackup, pemilikBackup, perluBackup } from './game.js';
import { bukaLayarGame, pindahGame, pulihkanGameBaru } from './layar-game.js';
import { buatPng, unduh, bacaPng, pilihGambar } from './berkas.js';
import { store, pulihkan, ambilSebelum, simpan } from './store.js';
import { el, tombol, layar, dialog, toast } from './ui.js';
import { lupakanRiwayat } from './tokoh.js';

const ukuran = (teks) => {
  const b = new TextEncoder().encode(teks).length;
  return b < 1024 ? `${b} byte` : `${(b / 1024).toFixed(1).replace('.', ',')} KB`;
};
const tanggal = (t) => t.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
let segarkan = () => {};
let teksTerbuka = false; // lipatan "Cara teks" tetap terbuka saat bagian digambar ulang
let ingatkanCek = false; // sudah disimpan, belum dicek

// atas: wadah di puncak tab untuk pengingat.
export function tampilBackup(wadah, atas) {
  const kotak = el('section', { class: 'panel bagian' });
  wadah.append(kotak);
  segarkan = () => {
    const { lastBackupAt, changes } = store.meta;
    const perlu = perluBackup(store.data, store.meta);
    const caraTeks = el('details', { class: 'panel', open: teksTerbuka },
      el('summary', {}, 'Cara teks (cadangan)'),
      el('div', { class: 'isi-lipat' },
        el('p', { class: 'peringatan' }, 'HP bisa memotong teks panjang saat disalin-tempel. Utamakan backup gambar.'),
        tombol('Salin backup', salinBackup, 'lebar'),
        tombol('Tempel teks backup', bukaPulihkan, 'lebar')));
    caraTeks.addEventListener('toggle', () => { teksTerbuka = caraTeks.open; });
    const gameLain = el('div');
    atas.replaceChildren(perlu
      ? el('p', { class: 'panel bagian ingat', role: 'status' }, 'Waktunya backup: di bagian Backup (paling bawah) tekan "Simpan backup (gambar)", lalu "Cek gambar backup".',
        tombol('Ke bagian Backup', () => kotak.scrollIntoView(), 'lebar'))
      : '', gameLain);
    gameLainPerluBackup().then((daftar) => {
      if (!daftar.length) return;
      gameLain.replaceChildren(el('p', { class: 'panel bagian ingat', role: 'status' }, `Game lain yang sudah waktunya backup: ${daftar.join(', ')}.`,
        tombol('Lihat daftar game', bukaLayarGame, 'lebar')));
    }).catch(console.warn);
    kotak.replaceChildren(
      el('h2', {}, `Backup ${aktif.nama}`),
      el('p', { class: 'peringatan' }, 'Menghapus data situs di browser akan menghapus data Workbench dan save game sekaligus. Simpan backup dulu.'),
      el('p', {}, 'Backup terakhir: ', lastBackupAt
        ? tanggal(new Date(lastBackupAt))
        : el('span', { class: 'redup' }, 'belum pernah')),
      el('p', {}, `Perubahan sejak itu: ${changes}`),
      ingatkanCek ? el('p', { class: 'ingat', role: 'status' }, 'Sekarang tekan Cek gambar backup.') : '',
      tombol('Simpan backup (gambar)', simpanGambar, 'utama lebar'),
      tombol('Cek gambar backup', () => pilihGambar(cekGambar), 'lebar'),
      tombol('Pulihkan dari gambar', () => pilihGambar(pulihkanGambar), 'lebar'),
      caraTeks,
      store.adaSebelum ? tombol('Kembalikan data sebelum pemulihan', kembalikan, 'lebar') : '',
    );
  };
  segarkan();
}

async function simpanGambar() {
  const t = new Date();
  const d2 = (n) => String(n).padStart(2, '0');
  const nama = `workbench-backup-${idDariNama(aktif.nama) || aktif.id}-${t.getFullYear()}${d2(t.getMonth() + 1)}${d2(t.getDate())}-${d2(t.getHours())}${d2(t.getMinutes())}.png`;
  try {
    unduh(await buatPng(teksBackup(store.data, t, aktif)), nama);
  } catch (e) {
    console.warn(e);
    return toast('Gagal membuat gambar backup. Pakai "Cara teks (cadangan)".', { lama: 8000 });
  }
  ingatkanCek = true;
  segarkan();
  toast('Sekarang tekan Cek gambar backup.', { lama: 8000 });
}

// Gambar -> { data, label } sah, atau null sesudah memberi tahu alasannya. Tidak mengubah apa pun.
async function bacaGambar(berkas) {
  try {
    return bacaBackupBerlabel(await bacaPng(berkas));
  } catch (e) {
    await dialog('Gambar ditolak', el('p', { role: 'alert' }, e.message + ' Data tidak diubah.'), [{ label: 'Tutup' }]);
    return null;
  }
}

const dibuatPada = (data) => {
  const t = new Date(data.exportedAt);
  return Number.isNaN(t.getTime()) ? 'tanggal tidak diketahui' : tanggal(t);
};

// Backup milik game lain tidak pernah digabung ke game yang sedang dibuka.
async function bukanGameIni({ jenis, game }, data) {
  const rincian = el('p', {}, `Isi: ${ringkasIsi(data)} · Dibuat: ${dibuatPada(data)}`);
  const tetap = el('p', {}, `Yang sedang dibuka "${aktif.nama}". Tidak ada yang diubah.`);
  if (jenis === 'lain') {
    const ya = await dialog('Backup game lain', [
      el('p', {}, `Gambar atau teks ini backup milik "${game.nama}".`), rincian, tetap,
      el('p', {}, 'Sesudah pindah, pilih backup itu sekali lagi.'),
    ], [{ label: 'Tutup' }, { label: `Pindah ke ${game.nama}`, nilai: true, kelas: 'utama' }]);
    if (ya) await pindahGame(game.id);
    return;
  }
  const ya = await dialog('Game ini belum ada di HP', [
    el('p', {}, `Gambar atau teks ini backup milik "${game.nama}".`), rincian, tetap,
  ], [{ label: 'Batal' }, { label: 'Pulihkan sebagai game baru', nilai: true, kelas: 'utama' }]);
  if (ya) await pulihkanGameBaru(game, data);
}

async function cekGambar(berkas) {
  const hasil = await bacaGambar(berkas);
  if (!hasil) return;
  const { data: baru, label } = hasil;
  const milik = pemilikBackup(label, aktif.id, await bacaDaftar());
  if (milik.jenis !== 'ini') return bukanGameIni(milik, baru);
  const sama = isiSama(baru, store.data);
  if (sama) {
    store.meta.lastBackupAt = Date.now();
    store.meta.changes = 0;
    store.meta.since = null;
    ingatkanCek = false;
    simpan();
    segarkan();
  }
  await dialog('Gambar backup utuh', [
    el('p', {}, `Game: ${aktif.nama}`),
    el('p', {}, `Isi: ${ringkasIsi(baru)}`),
    el('p', {}, `Dibuat: ${dibuatPada(baru)}`),
    el('p', {}, sama
      ? 'Isinya sama dengan data sekarang. "Backup terakhir" diperbarui.'
      : `Isinya berbeda dengan data sekarang (${ringkasIsi(store.data)}), jadi "Backup terakhir" tidak diubah.`),
  ], [{ label: 'Tutup' }]);
}

async function pulihkanGambar(berkas) {
  const hasil = await bacaGambar(berkas);
  if (!hasil) return;
  const milik = pemilikBackup(hasil.label, aktif.id, await bacaDaftar());
  if (milik.jenis !== 'ini') return bukanGameIni(milik, hasil.data);
  ringkasan(layar('Pulihkan'), hasil.data);
}

function sudahDisalin(perubahanSaatDisalin) {
  store.meta.lastBackupAt = Date.now();
  store.meta.changes -= perubahanSaatDisalin;
  store.meta.since = null;
  simpan();
  segarkan();
}

async function salinBackup() {
  const teks = teksBackup(store.data, undefined, aktif);
  const n = store.meta.changes;
  const info = `${ringkasIsi(store.data)}, ${ukuran(teks)}`;
  try {
    await navigator.clipboard.writeText(teks);
    sudahDisalin(n);
    toast(`Backup disalin: ${info}. Tempel ke catatan atau chat pribadi.`, { lama: 8000 });
  } catch {
    const kotak = el('textarea', { class: 'kotak-tempel', readonly: true, value: teks });
    const janji = dialog('Salin manual', [el('p', {}, `${info}. Teks sudah terpilih: tekan lama lalu Salin.`), kotak],
      [{ label: 'Tutup' }, { label: 'Sudah saya salin', nilai: true, kelas: 'utama' }]);
    kotak.focus();
    kotak.select();
    if (await janji) sudahDisalin(n);
  }
}

export function bukaPulihkan() {
  const halaman = layar('Pulihkan');
  let tertahan = null; // tempelan besar tidak dimasukkan ke kotak supaya HP tidak macet
  const salah = el('p', { class: 'bahaya', role: 'alert' });
  const kotak = el('textarea', {
    class: 'kotak-tempel', placeholder: 'Tempel teks backup di sini', spellcheck: 'false', autocomplete: 'off',
    oninput: () => { tertahan = null; salah.textContent = ''; },
    onpaste: (e) => {
      const teks = e.clipboardData?.getData('text/plain') ?? '';
      if (teks.length < 20000) return;
      e.preventDefault();
      tertahan = teks;
      salah.textContent = '';
      kotak.value = `Teks diterima (${ukuran(teks)}). Tekan "Periksa".`;
    },
  });
  halaman.isi.append(kotak, salah, tombol('Periksa', async () => {
    let hasil;
    try {
      hasil = bacaBackupBerlabel(tertahan ?? kotak.value);
    } catch (e) {
      salah.textContent = e.message + ' Data tidak diubah.';
      return;
    }
    const milik = pemilikBackup(hasil.label, aktif.id, await bacaDaftar());
    if (milik.jenis !== 'ini') return bukanGameIni(milik, hasil.data);
    ringkasan(halaman, hasil.data);
  }, 'utama lebar'));
}

function ringkasan(halaman, baru) {
  const h = banding(store.data, baru);
  const nama = (daftar) => (daftar.length
    ? el('p', { class: 'ket' }, daftar.slice(0, 8).map((k) => k.displayName || k.name || k.id).join(', ')
      + (daftar.length > 8 ? `, dan ${daftar.length - 8} lainnya` : ''))
    : '');
  let sedang = false;
  const terapkan = async (cara, pesan) => {
    if (sedang) return;
    sedang = true;
    try {
      await pulihkan(cara(store.data, baru));
    } catch (e) {
      sedang = false;
      return toast(e.bentrok ? 'Data berubah di tab lain. Muat ulang halaman, lalu coba lagi.' : 'Gagal menyimpan. Data tidak diubah.');
    }
    lupakanRiwayat();
    halaman.tutup();
    segarkanAset();
    toast(pesan);
  };
  halaman.isi.replaceChildren(
    el('div', { class: 'panel bagian' },
      el('h2', {}, 'Ringkasan'),
      el('p', {}, `Kartu baru: ${h.baru.length}`), nama(h.baru),
      el('p', {}, `Berubah: ${h.berubah.length}`), nama(h.berubah),
      el('p', {}, `Sama: ${h.sama.length}`),
      el('p', { class: h.hilang.length ? 'bahaya' : '' }, `Akan hilang bila "Ganti semua": ${h.hilang.length}`), nama(h.hilang),
      h.asetHilang ? el('p', { class: 'bahaya' }, `Catatan aset yang hilang bila "Ganti semua": ${h.asetHilang}`) : '',
      h.suara.baru || h.suara.berubah ? el('p', {}, `Suara: ${h.suara.baru} baru, ${h.suara.berubah} berubah`) : '',
      h.suara.hilang ? el('p', { class: 'bahaya' }, `Suara yang hilang bila "Ganti semua": ${h.suara.hilang}`) : '',
      h.aturanBeda ? el('p', { class: 'peringatan' }, 'Aturan game di backup ini berbeda dengan yang sekarang.') : ''),
    el('p', { class: 'ket' }, 'Gabungkan: kartu dari backup menang, kartu lain tetap ada. Ganti semua: data menjadi persis seperti backup.'),
    tombol('Gabungkan', () => terapkan(gabung, 'Data digabungkan.'), 'utama lebar'),
    tombol('Ganti semua', () => terapkan(gantiSemua, 'Data diganti.'), 'merah lebar'),
    tombol('Batal', () => halaman.tutup(), 'lebar'),
  );
  halaman.isi.scrollTop = 0;
}

async function kembalikan() {
  const lama = await ambilSebelum();
  if (!lama) return;
  const ya = await dialog('Kembalikan data?', el('p', {},
    `Data diganti dengan salinan sebelum pemulihan (${ringkasIsi(lama)}). Data sekarang (${ringkasIsi(store.data)}) disimpan sebagai gantinya, jadi bisa ditukar balik.`),
  [{ label: 'Batal' }, { label: 'Kembalikan', nilai: true, kelas: 'utama' }]);
  if (!ya) return;
  try {
    await pulihkan(lama);
  } catch {
    return toast('Gagal mengembalikan. Data tidak diubah.');
  }
  lupakanRiwayat();
  segarkanAset();
  toast('Data dikembalikan.');
}

let segarkanAset = () => {};
export const aturPenyegar = (f) => { segarkanAset = f; };
