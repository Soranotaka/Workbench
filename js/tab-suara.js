// Tab Suara: pintu ke Buat efek dan Rapikan, lalu daftar kebutuhan suara game yang dibuka, tempel daftar, kredit, dan cari di web.
// Berkas suara tidak disimpan di alat.
import { kosong, salin } from './model.js';
import {
  JENIS_SUARA, STATUS_SUARA, LISENSI, JENIS_CARI, alamatCari, bacaTempelan, batasSuara, kodeTerpakai, kredit, namaSuara,
  peringatan, saringSuara, siapkanBatas, statusSuara, tambahJenisCari, tambahSuara, teksBatas,
} from './suara.js';
import { store, ubah, simpan, catatPerubahan } from './store.js';
import { aktif } from './game.js';
import { el, tombol, layar, dialog, toast } from './ui.js';
import { ingat, ambilRiwayat } from './tokoh.js';
import { bukaEfek } from './tab-efek.js';
import { bukaRapi } from './tab-rapi.js';

const saring = { jenis: '', status: '' };
const daftarSuara = () => store.data.sounds ?? [];
const opsi = (peta) => Object.entries(peta).map(([v, t]) => el('option', { value: v }, t));

export function tampilSuara(wadah) {
  const ringkas = el('p', { class: 'ket' });
  const hasil = el('div');

  function isiHasil() {
    const semua = daftarSuara();
    const tampil = saringSuara(semua, saring);
    const belum = semua.filter((s) => statusSuara(s) === 'belum').length;
    ringkas.textContent = semua.length
      ? `${tampil.length} dari ${semua.length} suara · ${belum} belum ada bahan`
      : 'Belum ada kebutuhan suara. Tambah satu, atau tempel daftar.';
    hasil.replaceChildren(...tampil.map((s) => el('button', {
      type: 'button', class: 'kartu panel', onclick: () => bukaSuara(s.id, isiHasil),
    },
    el('strong', {}, [s.kode, s.nama].filter(Boolean).join(' · ') || s.id),
    el('span', { class: statusSuara(s) === 'selesai' ? 'ket hijau' : 'ket' }, `${JENIS_SUARA[s.jenis] ?? 'Tanpa jenis'} · ${STATUS_SUARA[statusSuara(s)]}`),
    peringatan(s) ? el('span', { class: 'ket bahaya' }, peringatan(s)) : '')));
  }

  const pilihan = (label, kunci, peta) => el('label', {}, label, el('select', {
    value: saring[kunci], onchange: (e) => { saring[kunci] = e.target.value; isiHasil(); },
  }, el('option', { value: '' }, 'Semua'), opsi(peta)));

  wadah.append(el('h1', {}, 'Suara'), el('section', { class: 'panel bagian' },
    el('h2', {}, 'Buat efek'),
    el('p', { class: 'ket' }, 'Bunyi pendek dibuat di HP, lalu disimpan sebagai .ogg.'),
    tombol('Buat efek', () => bukaEfek(null, isiHasil), 'lebar')),
  el('section', { class: 'panel bagian' },
    el('h2', {}, 'Rapikan dan rekam'),
    el('p', { class: 'ket' }, 'Potong, pudarkan, dan samakan keras berkas dari HP atau rekaman sendiri.'),
    tombol('Rapikan atau rekam', () => bukaRapi(null, isiHasil), 'lebar')),
  el('section', { class: 'panel bagian' },
    el('h2', {}, 'Daftar'),
    tombol('+ Kebutuhan', () => suaraBaru(isiHasil), 'utama lebar'),
    tombol('Tempel daftar', () => bukaTempel(isiHasil), 'lebar'),
    tombol('Salin kredit', salinKredit, 'lebar'),
    el('div', { class: 'saringan' }, pilihan('Jenis', 'jenis', JENIS_SUARA), pilihan('Status', 'status', STATUS_SUARA)),
    ringkas,
    hasil));
  isiHasil();
}

// ---------- Tambah ----------
async function suaraBaru(sesudah) {
  const salah = el('p', { class: 'bahaya', role: 'alert' });
  const kotak = () => el('input', { type: 'text', autocomplete: 'off', oninput: () => { salah.textContent = ''; } });
  const kode = kotak();
  const nama = kotak();
  const jenis = el('select', { value: saring.jenis || 'efek' }, opsi(JENIS_SUARA));
  const ok = await dialog('Kebutuhan suara', [
    el('label', {}, 'Nama', nama), el('label', {}, 'Jenis', jenis), el('label', {}, 'Kode (boleh kosong)', kode), salah,
  ], [{ label: 'Batal' }, {
    label: 'Tambah', nilai: true, kelas: 'utama',
    cek: () => !(salah.textContent = kosong(nama.value) ? 'Nama belum ditulis.'
      : kodeTerpakai(daftarSuara(), kode.value) ? 'Kode itu sudah dipakai.' : ''),
  }]);
  if (!ok) return;
  siapkanBatas(store.data, aktif.id);
  const s = tambahSuara(store.data, { kode: kode.value, nama: nama.value, jenis: jenis.value });
  ubah();
  sesudah();
  bukaSuara(s.id, sesudah);
}

function bukaTempel(sesudah) {
  const halaman = layar('Tempel daftar');
  const hasil = el('div');
  const kotak = el('textarea', {
    class: 'kotak-tempel', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Daftar suara',
    placeholder: 'SF-01, Koin didapat, efek\nSF-02, Hujan, suasana', oninput: () => hasil.replaceChildren(),
  });

  function periksa() {
    const { masuk, gagal } = bacaTempelan(kotak.value, daftarSuara());
    hasil.replaceChildren(
      el('div', { class: 'panel bagian' },
        el('p', {}, `Bisa ditambahkan: ${masuk.length}`),
        masuk.length ? el('ul', {}, masuk.map((s) => el('li', {}, `${[s.kode, s.nama].filter(Boolean).join(' · ')} (${JENIS_SUARA[s.jenis]})`))) : '',
        el('p', { class: gagal.length ? 'bahaya' : '' }, `Tidak terbaca: ${gagal.length}`),
        gagal.length ? el('ul', {}, gagal.map((g) => el('li', {}, `Baris ${g.baris}: ${g.teks} (${g.alasan})`))) : ''),
      masuk.length ? tombol(`Tambahkan ${masuk.length} suara`, () => {
        siapkanBatas(store.data, aktif.id);
        for (const s of masuk) tambahSuara(store.data, s);
        ubah();
        halaman.tutup();
        sesudah();
        toast(gagal.length ? `${masuk.length} suara ditambahkan, ${gagal.length} baris dilewati.` : `${masuk.length} suara ditambahkan.`);
      }, 'utama lebar') : '');
  }

  halaman.isi.append(
    el('p', { class: 'ket' }, 'Satu baris satu suara: kode, nama, jenis. Kode boleh dikosongkan (baris diawali koma).'),
    el('p', { class: 'ket' }, `Jenis: ${Object.keys(JENIS_SUARA).join(', ')}.`),
    kotak,
    tombol('Periksa', periksa, 'utama lebar'),
    hasil);
}

// ---------- Kredit ----------
async function salinKredit() {
  const k = kredit(daftarSuara());
  if (!k.jumlah) return toast('Belum ada suara yang dipakai. Ubah statusnya dulu.');
  const kotak = el('textarea', { class: 'kotak-tempel', readonly: true, value: k.teks, 'aria-label': 'Teks kredit' });
  const ya = await dialog('Salin kredit', [
    el('p', {}, `${k.jumlah} baris.`),
    k.peringatan.length ? [el('p', { class: 'bahaya' }, 'Periksa dulu:'), el('ul', {}, k.peringatan.map((p) => el('li', {}, p)))] : '',
    kotak,
  ], [{ label: 'Tutup' }, { label: 'Salin', nilai: true, kelas: 'utama' }]);
  if (!ya) return undefined;
  try {
    await navigator.clipboard.writeText(k.teks);
    return toast('Kredit disalin.');
  } catch {
    return toast('Tidak bisa menyalin otomatis. Buka lagi, lalu tekan lama teksnya.', { lama: 8000 });
  }
}

// ---------- Satu kebutuhan ----------
function bukaSuara(id, sesudah) {
  const cari = () => daftarSuara().find((s) => s.id === id);
  const kunci = 'suara:' + id; // ID kartu tidak memakai ":", jadi tidak bentrok
  const halaman = layar('Suara', { saatTutup: sesudah });
  let tombolBatal;
  const aturBatal = () => { tombolBatal.disabled = !ambilRiwayat(kunci)?.length; };
  const awas = el('p', { class: 'bahaya', role: 'status' });
  const batas = el('p', { class: 'ket' });

  function segarkan() {
    const s = cari();
    halaman.judul.textContent = namaSuara(s);
    awas.textContent = [peringatan(s), kodeTerpakai(daftarSuara(), s.kode ?? '', id) ? 'Kode ini dipakai suara lain.' : ''].filter(Boolean).join(' ');
    const t = teksBatas(batasSuara(store.data, aktif.id), s.jenis);
    batas.textContent = t ? `Batas berkas di game ini: ${t}.` : '';
  }

  function catat() {
    const sebelum = salin(cari());
    ingat(kunci, () => {
      const i = daftarSuara().findIndex((s) => s.id === id);
      if (i >= 0) store.data.sounds[i] = salin(sebelum);
    });
    catatPerubahan();
    aturBatal();
  }

  const pilihan = (label, kolom, peta, nilai, kosongkan) => el('label', {}, label, el('select', {
    value: nilai, onchange: (e) => { catat(); cari()[kolom] = e.target.value; simpan(); segarkan(); },
  }, kosongkan ? el('option', { value: '' }, kosongkan) : '', opsi(peta)));

  // Satu "perubahan" = sejak disentuh sampai pindah ke kolom lain.
  function tulisan(label, kolom, tag = 'input', atribut = {}) {
    let tercatat = false;
    return el('label', {}, label, el(tag, {
      ...atribut, value: cari()[kolom] ?? '', autocomplete: 'off', rows: tag === 'textarea' ? 2 : false,
      oninput: (e) => {
        if (!tercatat) { catat(); tercatat = true; }
        cari()[kolom] = e.target.value;
        simpan();
        segarkan();
      },
      onblur: () => { tercatat = false; },
    }));
  }

  async function hapus() {
    const ya = await dialog('Hapus kebutuhan?', el('p', {}, `"${namaSuara(cari())}" akan dihapus dari daftar.`),
      [{ label: 'Batal' }, { label: 'Hapus', nilai: true, kelas: 'merah' }]);
    const i = daftarSuara().findIndex((s) => s.id === id);
    if (!ya || i < 0) return;
    const [lama] = store.data.sounds.splice(i, 1);
    ubah();
    halaman.tutup();
    toast('Suara dihapus.', {
      aksi: 'Urungkan', lama: 10000,
      saatAksi: () => {
        if (daftarSuara().some((s) => s.id === lama.id)) return;
        (store.data.sounds ??= []).splice(i, 0, lama);
        ubah();
        sesudah();
      },
    });
  }

  function gambar() {
    const s = cari();
    if (!s) return halaman.tutup();
    tombolBatal = tombol('↶ Batalkan perubahan terakhir', () => {
      const batal = ambilRiwayat(kunci)?.pop();
      if (!batal) return;
      batal();
      ubah();
      gambar();
    }, 'lebar');
    aturBatal();
    halaman.isi.replaceChildren(
      // Sesudah layar efek ditutup, isian di sini digambar ulang (status, nama berkas, sumber).
      s.jenis === 'efek' || !s.jenis || s.resep ? tombol('Buat sendiri', () => bukaEfek(id, gambar), 'utama lebar') : '',
      tombol('Cari di web', () => bukaCari(cari()), 'utama lebar'),
      tombol(s.jenis === 'lagu' ? 'Periksa berkas lagu' : 'Rekam atau rapikan berkas', () => bukaRapi(id, gambar), 'utama lebar'),
      awas,
      pilihan('Status', 'status', STATUS_SUARA, statusSuara(s)),
      tulisan('Nama', 'nama'),
      tulisan('Kode', 'kode'),
      pilihan('Jenis', 'jenis', JENIS_SUARA, s.jenis ?? '', 'Belum diisi'),
      batas,
      tulisan('Catatan', 'catatan', 'textarea'),
      el('h2', {}, 'Asal suara'),
      tulisan('Sumber (nama situs)', 'sumber'),
      tulisan('Judul asli di sumber', 'judul'),
      tulisan('Pembuat', 'pembuat'),
      pilihan('Lisensi', 'lisensi', LISENSI, s.lisensi ?? '', 'Belum diisi'),
      tulisan('Tautan', 'tautan', 'input', { inputmode: 'url', spellcheck: 'false' }),
      tulisan('Nama berkas', 'berkas', 'input', { spellcheck: 'false' }),
      tombolBatal,
      tombol('Hapus kebutuhan', hapus, 'merah lebar'),
    );
    return segarkan();
  }

  gambar();
}

// ---------- Cari di web ----------
function bukaCari(suara) {
  const halaman = layar('Cari di web');
  const semua = () => [...JENIS_CARI, ...(store.data.soundTypes ?? [])];
  const sama = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const jenis = suara.jenis || 'efek';
  let terpilih = semua().find((t) => sama(t.nama, suara.nama ?? ''))?.id ?? '';
  const pilih = el('select', { onchange: (e) => { terpilih = e.target.value; isiKata(); } });
  const kata = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', oninput: () => isiSitus() });
  const situs = el('div');
  const buang = el('div');

  // Jenis milik kebutuhan ini ditaruh paling atas.
  function isiPilihan() {
    const urutan = [jenis, ...Object.keys(JENIS_SUARA).filter((j) => j !== jenis)];
    pilih.replaceChildren(el('option', { value: '' }, 'Pilih jenis suara…'), ...urutan.map((j) => el('optgroup', { label: JENIS_SUARA[j] },
      semua().filter((t) => (t.jenis || 'efek') === j).map((t) => el('option', { value: t.id }, t.nama)))));
    pilih.value = terpilih;
  }

  function isiSitus() {
    if (kosong(kata.value)) {
      situs.replaceChildren(el('p', { class: 'ket' }, 'Pilih jenis suara, atau tulis kata kunci (bahasa Inggris).'));
      return;
    }
    const musik = ['lagu', 'jingle'].includes(semua().find((t) => t.id === terpilih)?.jenis ?? jenis);
    situs.replaceChildren(...alamatCari(kata.value, musik).map((a) => el('a', {
      class: 'tombol lebar', href: a.url, target: '_blank', rel: 'noopener noreferrer',
    }, `Buka ${a.nama}`)));
  }

  function isiKata() {
    const t = semua().find((x) => x.id === terpilih);
    if (t) kata.value = t.kata;
    isiSitus();
    const milik = store.data.soundTypes?.find((x) => x.id === terpilih);
    buang.replaceChildren(milik ? tombol('Hapus jenis tambahan ini', () => {
      store.data.soundTypes = store.data.soundTypes.filter((x) => x.id !== milik.id);
      ubah();
      terpilih = '';
      isiPilihan();
      isiKata();
      toast('Jenis dihapus.');
    }, 'lebar') : '');
  }

  async function jenisBaru() {
    const salah = el('p', { class: 'bahaya', role: 'alert' });
    const kotak = (nilai) => el('input', { type: 'text', value: nilai, autocomplete: 'off', oninput: () => { salah.textContent = ''; } });
    const nama = kotak('');
    const kunci = kotak(kata.value);
    const golongan = el('select', { value: jenis }, opsi(JENIS_SUARA));
    const ok = await dialog('Tambah jenis pencarian', [
      el('label', {}, 'Nama (bahasa Indonesia)', nama), el('label', {}, 'Kata kunci (bahasa Inggris)', kunci),
      el('label', {}, 'Golongan', golongan), salah,
    ], [{ label: 'Batal' }, {
      label: 'Tambah', nilai: true, kelas: 'utama',
      cek: () => !(salah.textContent = kosong(nama.value) || kosong(kunci.value) ? 'Nama dan kata kunci harus diisi.'
        : semua().some((t) => sama(t.nama, nama.value)) ? 'Nama itu sudah ada.' : ''),
    }]);
    if (!ok) return;
    siapkanBatas(store.data, aktif.id);
    terpilih = tambahJenisCari(store.data, { nama: nama.value, kata: kunci.value, jenis: golongan.value }).id;
    ubah();
    isiPilihan();
    isiKata();
  }

  halaman.isi.append(
    el('p', {}, `Untuk: ${namaSuara(suara)}`),
    el('label', {}, 'Jenis suara', pilih),
    el('label', {}, 'Kata kunci (boleh diubah)', kata),
    situs,
    el('p', { class: 'ket' }, 'Situs terbuka di tab lain. Sesudah dapat suaranya, kembali ke sini dan isi sumber, pembuat, lisensi, dan tautan.'),
    tombol('+ Tambah jenis pencarian', jenisBaru, 'lebar'),
    buang);
  isiPilihan();
  isiKata();
}
