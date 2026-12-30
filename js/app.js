// Navigasi empat tab dan awal aplikasi.
import { jumlahKartu } from './model.js';
import { store, muat, padaMuatUlang, segarkanBilaBerubah } from './store.js';
import { el, tombol, toast, tutupSemua, mulaiRiwayat } from './ui.js';
import { tampilTokoh, lupakanRiwayat } from './tokoh.js';
import { tampilBackup, bukaPulihkan, aturPenyegar } from './backup.js';

const TAB = [['aset', 'Aset'], ['tokoh', 'Tokoh'], ['prompt', 'Prompt'], ['susun', 'Susun']];
const utama = document.getElementById('utama');
const nav = document.getElementById('nav');

let tab = localStorage.getItem('wb_tab');
if (!TAB.some(([k]) => k === tab)) tab = 'aset';

const menyusul = (teks) => el('p', { class: 'panel bagian redup' }, 'Menyusul. ' + teks);

function tampilAset(wadah) {
  wadah.append(el('h1', {}, 'Aset'), menyusul('Daftar aset akan ada di sini.'));
  if (!jumlahKartu(store.data)) {
    wadah.append(el('section', { class: 'panel bagian' },
      el('h2', {}, 'Data masih kosong'),
      el('p', {}, 'Punya teks data awal atau backup? Tempel di sini.'),
      tombol('Tempel data awal', bukaPulihkan, 'utama lebar')));
  }
  tampilBackup(wadah);
}

const HALAMAN = {
  aset: tampilAset,
  tokoh: tampilTokoh,
  prompt: (w) => w.append(el('h1', {}, 'Prompt'), menyusul('Penyusun prompt gambar.')),
  susun: (w) => w.append(el('h1', {}, 'Susun'), menyusul('Perakit sprite.')),
};

function tampil() {
  utama.replaceChildren();
  HALAMAN[tab](utama);
  nav.replaceChildren(...TAB.map(([k, t]) => el('button', {
    type: 'button', class: k === tab ? 'aktif' : '', 'aria-current': k === tab ? 'page' : false,
    onclick: () => {
      tab = k;
      localStorage.setItem('wb_tab', k);
      tampil();
      scrollTo(0, 0);
    },
  }, t)));
}

function muatUlang(pesan) {
  lupakanRiwayat();
  tutupSemua();
  tampil();
  toast(pesan, { lama: 8000 });
}

async function mulai() {
  mulaiRiwayat();
  try {
    await muat();
  } catch (e) {
    // Jangan tampilkan data kosong: nanti bisa menimpa data yang ada.
    console.warn(e);
    utama.replaceChildren(el('p', { class: 'panel bagian bahaya' },
      'Data tidak bisa dibuka. Tidak ada yang diubah. Tutup tab lain, lalu muat ulang halaman.'));
    return;
  }
  aturPenyegar(tampil);
  padaMuatUlang(muatUlang);
  tampil();
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && await segarkanBilaBerubah()) muatUlang('Data diperbarui dari tab lain.');
  });
  navigator.storage?.persist?.().catch(() => {});
}

mulai();
