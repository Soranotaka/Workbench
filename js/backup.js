// Bagian Backup di tab Aset: simpan/cek/pulihkan gambar, cara teks, kembalikan.
import { bacaBackup, banding, gabung, gantiSemua, isiSama, jumlahKartu, teksBackup } from './model.js';
import { buatPng, unduh, bacaPng, pilihGambar } from './berkas.js';
import { store, pulihkan, ambilSebelum, simpan } from './store.js';
import { el, tombol, layar, dialog, toast } from './ui.js';
import { lupakanRiwayat } from './tokoh.js';

const HARI = 24 * 60 * 60 * 1000;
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
    const { lastBackupAt, changes, since } = store.meta;
    const acuan = lastBackupAt ?? since;
    const perlu = jumlahKartu(store.data) > 0 && (changes > 20 || (acuan !== null && Date.now() - acuan > 7 * HARI));
    const caraTeks = el('details', { class: 'panel', open: teksTerbuka },
      el('summary', {}, 'Cara teks (cadangan)'),
      el('div', { class: 'isi-lipat' },
        el('p', { class: 'peringatan' }, 'HP bisa memotong teks panjang saat disalin-tempel. Utamakan backup gambar.'),
        tombol('Salin backup', salinBackup, 'lebar'),
        tombol('Tempel teks backup', bukaPulihkan, 'lebar')));
    caraTeks.addEventListener('toggle', () => { teksTerbuka = caraTeks.open; });
    atas.replaceChildren(perlu
      ? el('p', { class: 'panel bagian ingat', role: 'status' }, 'Waktunya backup: di bagian Backup (paling bawah) tekan "Simpan backup (gambar)", lalu "Cek gambar backup".',
        tombol('Ke bagian Backup', () => kotak.scrollIntoView(), 'lebar'))
      : '');
    kotak.replaceChildren(
      el('h2', {}, 'Backup'),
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
  const nama = `workbench-backup-${t.getFullYear()}${d2(t.getMonth() + 1)}${d2(t.getDate())}-${d2(t.getHours())}${d2(t.getMinutes())}.png`;
  try {
    unduh(await buatPng(teksBackup(store.data, t)), nama);
  } catch (e) {
    console.warn(e);
    return toast('Gagal membuat gambar backup. Pakai "Cara teks (cadangan)".', { lama: 8000 });
  }
  ingatkanCek = true;
  segarkan();
  toast('Sekarang tekan Cek gambar backup.', { lama: 8000 });
}

// Gambar -> data sah, atau null sesudah memberi tahu alasannya. Tidak mengubah apa pun.
async function bacaGambar(berkas) {
  try {
    return bacaBackup(await bacaPng(berkas));
  } catch (e) {
    await dialog('Gambar ditolak', el('p', { role: 'alert' }, e.message + ' Data tidak diubah.'), [{ label: 'Tutup' }]);
    return null;
  }
}

async function cekGambar(berkas) {
  const baru = await bacaGambar(berkas);
  if (!baru) return;
  const sama = isiSama(baru, store.data);
  if (sama) {
    store.meta.lastBackupAt = Date.now();
    store.meta.changes = 0;
    store.meta.since = null;
    ingatkanCek = false;
    simpan();
    segarkan();
  }
  const t = new Date(baru.exportedAt);
  await dialog('Gambar backup utuh', [
    el('p', {}, `Jumlah kartu: ${jumlahKartu(baru)}`),
    el('p', {}, `Dibuat: ${Number.isNaN(t.getTime()) ? 'tanggal tidak diketahui' : tanggal(t)}`),
    el('p', {}, sama
      ? 'Isinya sama dengan data sekarang. "Backup terakhir" diperbarui.'
      : `Isinya berbeda dengan data sekarang (${jumlahKartu(store.data)} kartu), jadi "Backup terakhir" tidak diubah.`),
  ], [{ label: 'Tutup' }]);
}

async function pulihkanGambar(berkas) {
  const baru = await bacaGambar(berkas);
  if (baru) ringkasan(layar('Pulihkan'), baru);
}

function sudahDisalin(perubahanSaatDisalin) {
  store.meta.lastBackupAt = Date.now();
  store.meta.changes -= perubahanSaatDisalin;
  store.meta.since = null;
  simpan();
  segarkan();
}

async function salinBackup() {
  const teks = teksBackup(store.data);
  const n = store.meta.changes;
  const info = `${jumlahKartu(store.data)} kartu, ${ukuran(teks)}`;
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
  halaman.isi.append(kotak, salah, tombol('Periksa', () => {
    let baru;
    try {
      baru = bacaBackup(tertahan ?? kotak.value);
    } catch (e) {
      salah.textContent = e.message + ' Data tidak diubah.';
      return;
    }
    ringkasan(halaman, baru);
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
      h.asetHilang ? el('p', { class: 'bahaya' }, `Catatan aset yang hilang bila "Ganti semua": ${h.asetHilang}`) : ''),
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
    `Data diganti dengan salinan sebelum pemulihan (${jumlahKartu(lama)} kartu). Data sekarang (${jumlahKartu(store.data)} kartu) disimpan sebagai gantinya, jadi bisa ditukar balik.`),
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
