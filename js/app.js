// Navigasi lima tab, game yang dibuka, dan awal aplikasi.
import { store, muat, padaMuatUlang, segarkanBilaBerubah } from './store.js';
import { el, toast, tutupSemua, mulaiRiwayat, aturKeTokoh } from './ui.js';
import { tampilTokoh, lupakanRiwayat } from './tokoh.js';
import { tampilPrompt } from './tab-prompt.js';
import { tampilSusun } from './tab-susun.js';
import { aturPenyegar } from './backup.js';
import { tampilAset, aturKePrompt } from './tab-aset.js';
import { tampilSuara } from './tab-suara.js';
import { bukaGame, periksaGame } from './game.js';
import { KUNCI_GAME, kepalaGame, segarkanKepala, aturPenyegarAturan } from './layar-game.js';

const TAB = [['aset', 'Aset'], ['tokoh', 'Tokoh'], ['prompt', 'Prompt'], ['susun', 'Susun'], ['suara', 'Suara']];
// Isi <svg> 24×24 tiap tab.
const IKON = {
  aset: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  tokoh: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>',
  prompt: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  susun: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  suara: '<path d="M4 10v4h4l5 5V5L8 10zM17 8c2 2 2 6 0 8"/>',
};
const utama = document.getElementById('utama');
const nav = document.getElementById('nav');

let tab = localStorage.getItem('wb_tab');
if (!TAB.some(([k]) => k === tab)) tab = 'aset';

const HALAMAN = {
  aset: tampilAset,
  tokoh: tampilTokoh,
  prompt: tampilPrompt,
  susun: tampilSusun,
  suara: tampilSuara,
};

function ikon(k) {
  const s = el('span', { class: 'ikon', 'aria-hidden': 'true' });
  s.innerHTML = `<svg viewBox="0 0 24 24">${IKON[k]}</svg>`;
  return s;
}

function tampil() {
  utama.replaceChildren(kepalaGame());
  HALAMAN[tab](utama);
  nav.replaceChildren(...TAB.map(([k, t]) => el('button', {
    type: 'button', class: k === tab ? 'aktif' : '', 'aria-current': k === tab ? 'page' : false,
    onclick: () => pindah(k),
  }, ikon(k), t)));
}

function pindah(k) {
  tab = k;
  localStorage.setItem('wb_tab', k);
  tampil();
  scrollTo(0, 0);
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
    await bukaGame(localStorage.getItem(KUNCI_GAME));
    await muat();
  } catch (e) {
    // Jangan tampilkan data kosong: nanti bisa menimpa data yang ada.
    console.warn(e);
    utama.replaceChildren(el('p', { class: 'panel bagian bahaya' },
      'Data tidak bisa dibuka. Tidak ada yang diubah. Tutup tab lain, lalu muat ulang halaman.'));
    return;
  }
  aturPenyegar(tampil);
  aturPenyegarAturan(tampil);
  aturKePrompt(() => pindah('prompt'));
  aturKeTokoh(() => pindah('tokoh'));
  padaMuatUlang(muatUlang);
  tampil();
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    const game = await periksaGame();
    if (game === 'hilang') return location.reload(); // game ini dihapus di tab lain
    if (game === 'nama') segarkanKepala();
    if (await segarkanBilaBerubah()) muatUlang('Data diperbarui dari tab lain.');
  });
  navigator.storage?.persist?.().catch(() => {});
}

mulai();
