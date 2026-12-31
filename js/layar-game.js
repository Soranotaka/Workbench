// Nama game di atas tab, layar "Game", dan pindah game (selalu dengan memuat ulang halaman).
import {
  UTAMA, PANJANG_NAMA, aktif, bacaDaftar, buatGame, dataGame, gantiNama, hapusGame, kunciPrompt, perluBackup, periksaNama, presetSaja,
} from './game.js';
import { ringkasIsi } from './model.js';
import { store, tungguSimpan } from './store.js';
import { selesaiSemua } from './db.js';
import { tungguDraf } from './draf.js';
import { tungguSusun } from './tab-susun.js';
import { tungguTempur } from './tab-tempur.js';
import { potretBelumDisimpan } from './tab-potret.js';
import { el, tombol, layar, dialog, toast, tutupSemua, riwayatTenang } from './ui.js';
import { bukaAturan } from './layar-aturan.js';

export const KUNCI_GAME = 'wb_game';
const tanggal = (t) => new Date(t).toLocaleDateString('id-ID', { dateStyle: 'medium' });

const judul = el('strong');
let segarkanTab = () => {};
export const aturPenyegarAturan = (f) => { segarkanTab = f; };
export function segarkanKepala() { judul.textContent = aktif.nama; }
const kepala = el('div', { class: 'kepala-game panel' }, judul, tombol('Ganti', () => bukaLayarGame()));
export function kepalaGame() {
  segarkanKepala();
  return kepala;
}

// Urutan penting: antrean gambar Susun lebih dulu, karena ia menambah simpanan.
async function tungguSimpanan() {
  await tungguSusun();
  await tungguTempur();
  await tungguDraf();
  const berhasil = await tungguSimpan();
  await selesaiSemua();
  return berhasil;
}

async function bukaUlang(id) {
  localStorage.setItem(KUNCI_GAME, id);
  tutupSemua();
  await riwayatTenang();
  location.reload();
}

export async function pindahGame(id) {
  if (potretBelumDisimpan()) {
    const ya = await dialog('Pindah game?', el('p', {}, 'Potret yang sedang disusun belum disimpan dan akan hilang.'),
      [{ label: 'Batal' }, { label: 'Pindah', nilai: true, kelas: 'merah' }]);
    if (!ya) return;
  }
  if (!(await tungguSimpanan())) {
    const ya = await dialog('Perubahan belum tersimpan', el('p', {},
      'Simpanan terakhir gagal (memori HP mungkin penuh). Bila pindah sekarang, perubahan itu hilang.'),
    [{ label: 'Batal' }, { label: 'Tetap pindah', nilai: true, kelas: 'merah' }]);
    if (!ya) return;
  }
  await bukaUlang(id);
}

async function ringkas(g) {
  try {
    const { data, meta } = g.id === aktif.id ? store : await dataGame(g.id);
    return { g, data, meta };
  } catch (e) {
    console.warn(e);
    return { g };
  }
}

export function bukaLayarGame() {
  const halaman = layar('Game');

  async function gambar() {
    const daftar = await bacaDaftar();
    const semua = await Promise.all(daftar.map(ringkas));
    halaman.isi.replaceChildren(
      ...semua.map(({ g, data, meta }) => el('section', { class: 'panel bagian' },
        el('h2', {}, g.nama),
        g.id === aktif.id ? el('p', { class: 'hijau' }, 'Sedang dibuka') : '',
        data ? el('p', {}, `${ringkasIsi(data)} · Backup terakhir: ${meta.lastBackupAt ? tanggal(meta.lastBackupAt) : 'belum pernah'}`)
          : el('p', { class: 'bahaya' }, 'Isi game ini tidak bisa dibaca.'),
        data && perluBackup(data, meta) ? el('p', { class: 'peringatan' }, 'Waktunya backup.') : '',
        g.id === aktif.id
          ? tombol('Aturan game', () => bukaAturan(() => { segarkanTab(); }), 'lebar')
          : tombol('Buka', () => pindahGame(g.id), 'utama lebar'),
        el('div', { class: 'aksi' },
          tombol('Ganti nama', () => ubahNama(g, daftar)),
          g.id === UTAMA.id ? '' : tombol('Hapus', () => hapus(g, data), 'merah')))),
      tombol('+ Game baru', () => gameBaru(daftar), 'utama lebar'),
    );
  }

  const kotakNama = (nilai, salah) => el('input', {
    type: 'text', value: nilai, maxlength: PANJANG_NAMA, autocomplete: 'off', oninput: () => { salah.textContent = ''; },
  });

  async function ubahNama(g, daftar) {
    const salah = el('p', { class: 'bahaya', role: 'alert' });
    const kotak = kotakNama(g.nama, salah);
    const ya = await dialog('Ganti nama game', [el('label', {}, 'Nama game', kotak), salah], [{ label: 'Batal' }, {
      label: 'Simpan', nilai: true, kelas: 'utama',
      cek: () => !(salah.textContent = periksaNama(kotak.value, daftar, g.id)),
    }]);
    if (!ya) return;
    try {
      await gantiNama(g.id, kotak.value);
    } catch (e) {
      console.warn(e);
      return toast('Gagal mengganti nama.');
    }
    segarkanKepala();
    await gambar();
  }

  async function gameBaru(daftar) {
    const salah = el('p', { class: 'bahaya', role: 'alert' });
    const kotak = kotakNama('', salah);
    const asal = el('select', { value: aktif.id }, daftar.map((g) => el('option', { value: g.id }, g.nama)));
    const ya = await dialog('Game baru', [
      el('label', {}, 'Nama game', kotak),
      el('label', {}, 'Salin preset dari', asal),
      el('p', { class: 'ket' }, 'Hanya preset, batas suara, dan aturan game yang disalin. Tokoh, objek, aset, dan daftar suara mulai kosong.'),
      salah,
    ], [{ label: 'Batal' }, {
      label: 'Buat', nilai: true, kelas: 'utama',
      cek: () => !(salah.textContent = periksaNama(kotak.value, daftar)),
    }]);
    if (!ya) return;
    const dari = daftar.find((g) => g.id === asal.value);
    let game;
    try {
      const { data } = dari.id === aktif.id ? store : await dataGame(dari.id);
      game = await buatGame(kotak.value, presetSaja(data, dari.id));
    } catch (e) {
      console.warn(e);
      return toast('Gagal membuat game. Memori HP mungkin penuh.', { lama: 8000 });
    }
    await gambar();
    const buka = await dialog('Game dibuat', el('p', {},
      `Teks gaya gambar di "${game.nama}" masih sama dengan "${dari.nama}". Bila gayanya beda, ubah lewat tab Prompt, "Atur preset".`),
    [{ label: 'Nanti saja' }, { label: 'Buka game ini', nilai: true, kelas: 'utama' }]);
    if (buka) await pindahGame(game.id);
  }

  async function hapus(g, data) {
    const salah = el('p', { class: 'bahaya', role: 'alert' });
    const kotak = kotakNama('', salah);
    const ya = await dialog('Hapus game?', [
      el('p', {}, `"${g.nama}"${data ? ` (${ringkasIsi(data)})` : ''} akan dihapus beserta draf Susunnya. Tidak bisa dibatalkan. Hanya gambar backup yang bisa mengembalikannya.`),
      el('label', {}, `Ketik "${g.nama}" untuk menghapus`, kotak),
      salah,
    ], [{ label: 'Batal' }, {
      label: 'Hapus', nilai: true, kelas: 'merah',
      cek: () => !(salah.textContent = kotak.value.trim().toLowerCase() === g.nama.trim().toLowerCase() ? '' : 'Nama belum cocok.'),
    }]);
    if (!ya) return;
    const sedangDibuka = g.id === aktif.id;
    try {
      if (sedangDibuka) await tungguSimpanan();
      await hapusGame(g.id);
    } catch (e) {
      console.warn(e);
      return toast('Gagal menghapus game.');
    }
    localStorage.removeItem(kunciPrompt(g.id));
    if (sedangDibuka) return bukaUlang(UTAMA.id);
    await gambar();
    toast('Game dihapus.');
  }

  gambar().catch((e) => {
    console.warn(e);
    halaman.isi.replaceChildren(el('p', { class: 'panel bagian bahaya' }, 'Daftar game tidak bisa dibuka. Muat ulang halaman.'));
  });
}

// Backup gambar/teks dari game yang belum ada di HP.
export async function pulihkanGameBaru(label, data) {
  let game;
  try {
    game = await buatGame(label.nama, data, { id: label.id, since: Date.now() });
  } catch (e) {
    console.warn(e);
    return toast('Gagal memulihkan game. Data lain tidak diubah.', { lama: 8000 });
  }
  await pindahGame(game.id);
}
