// Navigasi lima tab, game yang dibuka, dan awal aplikasi.
import { store, muat, padaMuatUlang, segarkanBilaBerubah } from './store.js';
import { el, toast, tutupSemua, mulaiRiwayat } from './ui.js';
import { tampilTokoh, lupakanRiwayat } from './tokoh.js';
import { tampilPrompt } from './tab-prompt.js';
import { tampilSusun } from './tab-susun.js';
import { aturPenyegar } from './backup.js';
import { tampilAset, aturKePrompt } from './tab-aset.js';
import { tampilSuara } from './tab-suara.js';
import { bukaGame, periksaGame } from './game.js';
import { KUNCI_GAME, kepalaGame, segarkanKepala, aturPenyegarAturan } from './layar-game.js';

const TAB = [['aset', 'Aset'], ['tokoh', 'Tokoh'], ['prompt', 'Prompt'], ['susun', 'Susun'], ['suara', 'Suara']];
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

function tampil() {
  utama.replaceChildren(kepalaGame());
  HALAMAN[tab](utama);
  nav.replaceChildren(...TAB.map(([k, t]) => el('button', {
    type: 'button', class: k === tab ? 'aktif' : '', 'aria-current': k === tab ? 'page' : false,
    onclick: () => pindah(k),
  }, t)));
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
