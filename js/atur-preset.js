// Layar "Atur preset": edit teks, gandakan, nonaktifkan, kembalikan ke bawaan.
import { daftarPreset, cariPreset, simpanPreset, gandakanPreset, aturAktif, kembalikanPreset } from './preset.js';
import { store, ubah } from './store.js';
import { el, tombol, layar, dialog, toast } from './ui.js';

const LABEL = { gaya: 'Teks gaya', larangan: 'Teks larangan', teknis: 'Syarat teknis' };

export function bukaAturPreset(sesudah) {
  const daftar = layar('Atur preset', { saatTutup: sesudah });
  const gambar = () => daftar.isi.replaceChildren(...daftarPreset(store.data).map((p) => el('button', {
    type: 'button', class: 'kartu panel', onclick: () => bukaSatu(p.id, gambar),
  }, el('strong', {}, p.nama), el('span', { class: 'ket' }, [p.aktif ? 'Aktif' : 'Nonaktif', p.diubah ? 'sudah diubah' : 'bawaan'].join(' · ')))));
  gambar();
}

function bukaSatu(idAwal, segarkan) {
  let id = idAwal;
  const halaman = layar('', { saatTutup: segarkan });

  function gambar() {
    const p = cariPreset(store.data, id);
    halaman.judul.textContent = p.nama;
    const kolom = (k, label) => el('label', {}, label, el(k === 'nama' ? 'input' : 'textarea', {
      value: p[k], rows: k === 'nama' ? false : 3,
      oninput: (e) => {
        simpanPreset(store.data, id, { [k]: e.target.value });
        if (k === 'nama') halaman.judul.textContent = e.target.value;
        ubah();
      },
    }));
    halaman.isi.replaceChildren(...[
      p.salinan ? kolom('nama', 'Nama preset') : '',
      ...Object.entries(LABEL).map(([k, label]) => kolom(k, label)),
      p.teknis.includes('{sel}') ? el('p', { class: 'ket' }, '{sel} diganti otomatis dengan ukuran sel.') : '',
      el('label', { class: 'centang' }, el('input', {
        type: 'checkbox', checked: p.aktif, onchange: (e) => { aturAktif(store.data, id, e.target.checked); ubah(); },
      }), 'Aktif (tampil di pilihan preset)'),
      tombol('Gandakan', () => {
        id = gandakanPreset(store.data, id);
        ubah();
        gambar();
        halaman.isi.scrollTop = 0;
        toast('Preset digandakan. Sekarang yang terbuka salinannya.');
      }, 'lebar'),
      tombol('Kembalikan ke bawaan', async () => {
        const ya = await dialog('Kembalikan ke bawaan?', el('p', {}, 'Teks yang sudah diubah pada preset ini hilang.'),
          [{ label: 'Batal' }, { label: 'Kembalikan', nilai: true, kelas: 'merah' }]);
        if (!ya) return;
        kembalikanPreset(store.data, id);
        ubah();
        gambar();
      }, 'lebar'),
    ]);
  }
  gambar();
}
