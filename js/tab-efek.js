// Layar "Buat efek": pilih macam bunyi, dengar, acak, geser, simpan ke HP sebagai .ogg.
// Dari satu kebutuhan suara, resepnya ikut disimpan pada kebutuhan itu.
import { kosong, salin } from './model.js';
import { MACAM, NADA, GERAK, KASAR, LAJU, buatSampel, resepAcak, resepBawaan } from './efek.js';
import { buatBerkas, dengar, berhenti } from './audio.js';
import {
  ASAL_SENDIRI, batasSuara, kodeTerpakai, namaBerkasEfek, namaSuara, pakaiResep, siapkanBatas, tambahSuara,
} from './suara.js';
import { store, ubah } from './store.js';
import { aktif } from './game.js';
import { unduh } from './berkas.js';
import { el, tombol, layar, dialog, toast } from './ui.js';
import { ingat } from './tokoh.js';

const angka = (n, d = 2) => n.toFixed(d).replace('.', ',');
const benihBaru = () => crypto.getRandomValues(new Uint32Array(1))[0] % 100000;

// ---------- Layar ----------
// idSuara: kebutuhan yang dibuatkan bunyinya, atau kosong (coba-coba).
export function bukaEfek(idSuara, sesudah) {
  const cari = () => (store.data.sounds ?? []).find((s) => s.id === idSuara);
  const halaman = layar('Buat efek', { saatTutup: () => { berhenti(); sesudah?.(); } });
  const lama = cari()?.resep;
  let resep = lama && MACAM[lama.macam] ? salin(lama) : resepBawaan('tombol');
  let sampel;

  const untuk = el('p');
  const macam = el('div', { class: 'belah' });
  const geseran = el('div');
  const hasil = el('p', { role: 'status' });
  const catat = el('div');

  function bunyikan() {
    sampel = buatSampel(resep);
    hasil.textContent = '';
    hasil.className = '';
    dengar(sampel);
  }

  function geser(label, kunci, [min, maks], langkah, tulis) {
    const nilai = el('span', { class: 'ket' }, tulis(resep[kunci]));
    return el('label', {}, `${label}: `, nilai, el('input', {
      type: 'range', min, max: maks, step: langkah, value: resep[kunci],
      oninput: (e) => { resep[kunci] = Number(e.target.value); nilai.textContent = tulis(resep[kunci]); },
      onchange: bunyikan,
    }));
  }

  const plus = (n) => (n > 0 ? `+${n}` : String(n));

  function gambar() {
    const m = MACAM[resep.macam];
    macam.replaceChildren(...Object.entries(MACAM).map(([k, x]) => tombol(x.nama, () => {
      resep = resepBawaan(k);
      gambar();
      bunyikan();
    }, k === resep.macam ? 'utama' : '')));
    geseran.replaceChildren(
      geser('Tinggi nada', 'nada', NADA, 1, plus),
      geser('Panjang', 'panjang', m.panjang, 0.01, (n) => `${angka(n)} detik`),
      geser('Gerak nada (turun ↔ naik)', 'gerak', GERAK, 1, plus),
      geser('Kekasaran', 'kasar', KASAR, 1, String),
    );
  }

  function segarkanCatat() {
    const s = cari();
    untuk.textContent = s ? `Untuk: ${namaSuara(s)}. Resepnya disimpan saat Anda ketuk "Simpan ke HP".` : 'Coba-coba dulu. Ketuk "Catat ke daftar" bila ingin resepnya disimpan.';
    catat.replaceChildren(s ? '' : tombol('Catat ke daftar', catatBaru, 'lebar'));
  }

  async function catatBaru() {
    const salah = el('p', { class: 'bahaya', role: 'alert' });
    const kotak = (nilai) => el('input', { type: 'text', value: nilai, autocomplete: 'off', oninput: () => { salah.textContent = ''; } });
    const nama = kotak(MACAM[resep.macam].nama);
    const kode = kotak('');
    const ok = await dialog('Catat ke daftar', [el('label', {}, 'Nama', nama), el('label', {}, 'Kode (boleh kosong)', kode), salah], [
      { label: 'Batal' },
      {
        label: 'Catat', nilai: true, kelas: 'utama',
        cek: () => !(salah.textContent = kosong(nama.value) ? 'Nama belum ditulis.'
          : kodeTerpakai(store.data.sounds ?? [], kode.value) ? 'Kode itu sudah dipakai.' : ''),
      },
    ]);
    if (!ok) return;
    siapkanBatas(store.data, aktif.id);
    const s = tambahSuara(store.data, { kode: kode.value, nama: nama.value, jenis: 'efek' });
    s.resep = salin(resep);
    s.sumber = ASAL_SENDIRI;
    idSuara = s.id;
    ubah();
    segarkanCatat();
    toast('Dicatat. Resepnya ikut tersimpan.');
  }

  // Resep, nama berkas, dan status dicatat pada kebutuhan. Asal dari luar hanya diganti bila disetujui.
  async function catatResep(berkas) {
    const s = cari();
    if (!s) return;
    let gantiAsal = false;
    if (['judul', 'pembuat', 'lisensi', 'tautan'].some((k) => !kosong(s[k]))) {
      gantiAsal = await dialog('Ganti asal suara?', el('p', {}, 'Kebutuhan ini berisi asal dari luar. Ganti menjadi buatan sendiri?'),
        [{ label: 'Biarkan' }, { label: 'Ganti', nilai: true, kelas: 'utama' }]);
    }
    const kini = cari();
    if (!kini) return;
    const sebelum = salin(kini);
    ingat('suara:' + kini.id, () => {
      const i = store.data.sounds.findIndex((x) => x.id === sebelum.id);
      if (i >= 0) store.data.sounds[i] = salin(sebelum);
    });
    pakaiResep(kini, resep, berkas, gantiAsal);
    ubah();
  }

  async function simpanKeHp(e) {
    const t = e.currentTarget;
    t.disabled = true;
    try {
      sampel = buatSampel(resep);
      const s = cari();
      const berkas = namaBerkasEfek(s, resep);
      const { blob, baik } = await buatBerkas(sampel);
      unduh(blob, berkas);
      const batas = batasSuara(store.data, aktif.id)?.efek?.maksByte;
      const lewat = batas && blob.size > batas;
      hasil.textContent = [
        `${berkas}: ${angka(blob.size / 1000, 1)} KB, ${angka(sampel.length / LAJU)} detik. Cek folder unduhan.`,
        lewat ? `Lebih besar dari batas efek (${angka(batas / 1000, 0)} KB).` : '',
        baik ? '' : 'Browser ini tidak bisa membaca ulang berkasnya. Coba putar dulu sebelum dipakai.',
      ].filter(Boolean).join(' ');
      hasil.className = lewat || !baik ? 'bahaya' : 'hijau';
      await catatResep(berkas);
    } catch (salah) {
      console.warn(salah);
      hasil.textContent = `Gagal membuat berkas: ${salah.message}`;
      hasil.className = 'bahaya';
    }
    t.disabled = false;
  }

  halaman.isi.append(
    untuk,
    macam,
    el('div', { class: 'belah' },
      tombol('▶ Dengar', bunyikan, 'utama'),
      tombol('Acak', () => { resep = resepAcak(resep.macam, benihBaru()); gambar(); bunyikan(); }, 'utama')),
    geseran,
    tombol('Simpan ke HP (.ogg)', simpanKeHp, 'utama lebar'),
    hasil,
    catat);
  gambar();
  segarkanCatat();
}
