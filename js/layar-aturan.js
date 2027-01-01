// Layar "Aturan game" untuk game yang sedang dibuka. Isian disimpan sekaligus lewat "Simpan aturan".
import { BAWAAN_ATURAN, BATAS_ATURAN, aturanGame, aturGame, periksaAturan } from './aturan.js';
import { FORMAT } from './format.js';
import { idDariNama, salin } from './model.js';
import { aktif } from './game.js';
import { store, ubah } from './store.js';
import { lupakanRiwayat } from './tokoh.js';
import { el, tombol, layar, toast } from './ui.js';

const NAMA_SEL = { tokoh: 'Tokoh', monster: 'Monster biasa', monsterBos: 'Mini bos dan bos monster', bos: 'Lembar tempur dan jurus bos' };

const dipakai = (kunci) => store.data.characters.filter((c) => c.group === kunci).length;

// Kunci kelompok baru: dari namanya, tidak bentrok dengan yang ada atau yang masih tertulis di kartu.
function kunciBaru(nama, daftar) {
  const dasar = idDariNama(nama) || 'kelompok';
  const awal = /^\d+$/.test(dasar) ? `k_${dasar}` : dasar;
  let kunci = awal;
  for (let n = 2; daftar.some(([k]) => k === kunci) || dipakai(kunci); n++) kunci = `${awal}_${n}`;
  return kunci;
}

export function bukaAturan(sesudah) {
  const halaman = layar(`Aturan ${aktif.nama}`);
  const isi = salin(aturanGame(store.data));
  const salah = el('p', { class: 'bahaya', role: 'alert' });
  const bagian = (judul, ...anak) => el('section', { class: 'panel bagian' }, el('h2', {}, judul), anak);
  const ket = (teks) => el('p', { class: 'ket' }, teks);

  const tulisan = (label, nilai, saat, atribut = {}) => el('label', {}, label, el('input', {
    type: 'text', value: String(nilai), autocomplete: 'off', ...atribut, oninput: (e) => { salah.textContent = ''; saat(e.target.value); },
  }));
  // Kotak kosong atau bukan angka menjadi null, supaya ditolak saat disimpan.
  const angka = (label, kelompok, kunci) => tulisan(label, isi[kelompok][kunci],
    (v) => { isi[kelompok][kunci] = /^\d+$/.test(v.trim()) ? Number(v) : null; }, { inputmode: 'numeric' });
  const kecil = { autocapitalize: 'none', spellcheck: 'false' };

  function gambar() {
    const gulir = halaman.isi.scrollTop;
    const kolom = (kunci, asal) => el('div', {},
      tulisan(`Nama kolom ${asal}`, isi[kunci].nama, (v) => { isi[kunci].nama = v; }, { maxlength: BATAS_ATURAN.nama }),
      el('label', { class: 'centang' }, el('input', {
        type: 'checkbox', checked: isi[kunci].tampil, onchange: (e) => { isi[kunci].tampil = e.target.checked; },
      }), `Tampilkan kolom ${asal}`));
    const namaBaru = el('input', { type: 'text', autocomplete: 'off', maxlength: BATAS_ATURAN.nama, placeholder: 'Nama kelompok baru' });

    halaman.isi.replaceChildren(
      bagian('Kelompok tokoh',
        isi.kelompok.map((k, i) => {
          const n = dipakai(k[0]);
          return el('div', {},
            tulisan(n ? `Kelompok ${i + 1} (dipakai ${n} tokoh)` : `Kelompok ${i + 1}`, k[1], (v) => { k[1] = v; }, { maxlength: BATAS_ATURAN.nama }),
            n ? '' : tombol('Hapus kelompok ini', () => { isi.kelompok.splice(i, 1); gambar(); }, 'merah'));
        }),
        el('label', {}, 'Tambah kelompok', namaBaru),
        tombol('+ Tambah', () => {
          const nama = namaBaru.value.trim();
          if (!nama) return toast('Tulis dulu namanya.');
          isi.kelompok.push([kunciBaru(nama, isi.kelompok), nama]);
          return gambar();
        }, 'lebar'),
        ket('Kelompok yang masih dipakai tokoh tidak bisa dihapus.')),
      bagian('Kolom kartu', kolom('zona', 'Zona'), kolom('guild', 'Guild'), ket('Kolom yang disembunyikan tidak kehilangan isinya.')),
      bagian('Ukuran sel tempur dan jurus (px)',
        Object.entries(NAMA_SEL).map(([k, label]) => angka(label, 'sel', k)),
        ket('Hanya untuk lembar tempur baru. Draf yang sudah ada tetap memakai ukuran lamanya.')),
      bagian('Batas ukuran berkas (KB)',
        Object.entries(FORMAT).map(([k, f]) => angka(f.nama, 'kb', k)),
        angka('Potret', 'kb', 'potret')),
      bagian('Nama berkas',
        tulisan('Awalan berkas tokoh', isi.awalan.tokoh, (v) => { isi.awalan.tokoh = v.trim(); }, kecil),
        tulisan('Awalan berkas monster', isi.awalan.monster, (v) => { isi.awalan.monster = v.trim(); }, kecil)),
      bagian('Kode pekerjaan di catatan aset',
        tulisan('Awalan kode', isi.kode.awalan, (v) => { isi.kode.awalan = v.trim(); }, { maxlength: 8 }),
        tulisan('Huruf terakhir (mulai dari A)', isi.kode.akhir, (v) => { isi.kode.akhir = v.trim().toUpperCase(); }, { maxlength: 1 })),
      salah,
      tombol('Simpan aturan', simpan, 'utama lebar'),
      tombol('Isi dengan angka bawaan', () => {
        for (const b of ['sel', 'kb', 'awalan', 'kode']) isi[b] = { ...BAWAAN_ATURAN[b] };
        gambar();
        toast('Terisi angka bawaan. Tekan "Simpan aturan".');
      }, 'lebar'),
    );
    halaman.isi.scrollTop = gulir;
  }

  function simpan() {
    for (const k of isi.kelompok) k[1] = k[1].trim();
    for (const k of ['zona', 'guild']) isi[k].nama = isi[k].nama.trim();
    try {
      periksaAturan(isi);
      if (!isi.kelompok.length) throw new Error('Sisakan paling sedikit satu kelompok.');
    } catch (e) {
      salah.textContent = e.message + ` Ukuran sel ${BATAS_ATURAN.sel.join(' sampai ')}, batas berkas ${BATAS_ATURAN.kb.join(' sampai ')} KB, nama tidak boleh kosong.`;
      return;
    }
    // Kartu bisa berubah (tab lain) sejak layar ini dibuka.
    const ada = new Set(isi.kelompok.map(([k]) => k));
    if (store.data.characters.some((c) => c.group && !ada.has(c.group))) {
      salah.textContent = 'Ada tokoh yang masih memakai kelompok yang dihapus. Tutup layar ini lalu buka lagi.';
      return;
    }
    aturGame(store.data, isi);
    lupakanRiwayat(); // "Batalkan" pada kartu bisa menghidupkan lagi kelompok yang baru dihapus
    ubah();
    halaman.tutup();
    sesudah?.();
    toast('Aturan disimpan.');
  }

  gambar();
}
