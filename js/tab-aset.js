// Tab Aset: pengingat backup, yang harus dibuat berikutnya, sisa, semua aset, lalu backup.
import {
  JENIS_ASET, KEBUTUHAN, STATUS, idDariNama, jumlahKartu, salin,
} from './model.js';
import {
  NAMA_STATUS, NAMA_KEBUTUHAN, NAMA_JENIS, statusAset, kebutuhanAset, selesai, rincian, berikutnya, hitungSisa,
  kelompokAset, variantSaran, cariAset, tambahAset, catatMenunggu, pilihanPrompt, namaZona,
} from './aset.js';
import { aturanGame } from './aturan.js';
import { idAset, cariKartuPrompt } from './prompt.js';
import { store, ubah, simpan, catatPerubahan } from './store.js';
import { UTAMA, aktif } from './game.js';
import { el, tombol, layar, dialog, toast, tutupSemua } from './ui.js';
import { ingat, ambilRiwayat } from './tokoh.js';
import { aturPilihan, jalanTersimpan } from './tab-prompt.js';
import { tampilBackup, bukaPulihkan } from './backup.js';

const SEKALI = 20;
const saring = { status: '', jenis: '', zona: '', cari: '' };
const terbuka = new Set(); // kelompok yang dibuka
let tampilkan = SEKALI;
let keTabPrompt = () => {};
export const aturKePrompt = (f) => { keTabPrompt = f; };

const opsi = (daftar) => daftar.map(([v, t]) => el('option', { value: v }, t));
const jenisVarian = (a) => `${NAMA_JENIS[a.kind] ?? 'Tanpa jenis'} · ${a.variant || '-'}`;
const namaKartu = (k) => k.displayName || k.name || k.id;

function baris(r, saat, denganNama) {
  const a = r.aset;
  return el('button', { type: 'button', class: 'kartu panel', onclick: () => bukaAset(a.id, saat) },
    r.kode ? el('strong', {}, r.kode) : '',
    denganNama ? el('strong', {}, r.nama + (r.penampilan ? ` (${r.penampilan})` : '')) : '',
    el('span', {}, jenisVarian(a)),
    el('span', { class: selesai(a) ? 'ket hijau' : 'ket' }, NAMA_STATUS[statusAset(a)]
      + (kebutuhanAset(a) === 'diperlukan' ? '' : ` · ${NAMA_KEBUTUHAN[kebutuhanAset(a)]}`)),
    r.sisa ? el('span', { class: 'ket' }, r.sisa) : '');
}

export function tampilAset(wadah) {
  const ingatan = el('div');
  const depan = el('section', { class: 'panel bagian' });
  const sisa = el('section', { class: 'panel bagian' });
  const hasil = el('div');
  const saringan = el('div', { class: 'saringan' });
  const semua = el('section', { class: 'panel bagian' });

  function isiDepan() {
    const daftar = berikutnya(store.data);
    depan.replaceChildren(
      el('h2', {}, 'Yang harus dibuat berikutnya'),
      el('p', { class: 'ket' }, daftar.length ? `${daftar.length} aset` : 'Tidak ada aset yang menunggu dibuat.'),
      ...daftar.slice(0, tampilkan).map((r) => baris(r, gambar, true)),
      daftar.length > tampilkan ? tombol('Tampilkan lagi', () => { tampilkan += SEKALI; isiDepan(); }, 'lebar') : '',
    );
  }

  function isiSisa() {
    const h = hitungSisa(store.data);
    const daftar = (judul, isi) => [el('h3', {}, judul),
      el('dl', { class: 'hitung' }, isi.map(([label, n]) => [el('dt', {}, label), el('dd', {}, String(n))]))];
    sisa.replaceChildren(
      el('h2', {}, `Sisa: ${h.total} aset belum selesai`),
      ...(h.total ? [...(aturanGame(store.data).zona.tampil ? daftar(`Per ${aturanGame(store.data).zona.nama.toLowerCase()}`, h.zona) : []), ...daftar('Per jenis', h.jenis), ...daftar('Per huruf kode', h.huruf)] : []),
    );
  }

  function isiSaringan() {
    const atur = aturanGame(store.data);
    const zona = [...new Set(rincian(store.data).map((r) => r.zona))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity))
      .map((z) => [z === null ? '-' : String(z), namaZona(atur)(z)]);
    if (!atur.zona.tampil || !zona.some(([z]) => z === saring.zona)) saring.zona = '';
    const pilihan = (label, kunci, daftar) => el('label', {}, label, el('select', {
      value: saring[kunci], onchange: (e) => { saring[kunci] = e.target.value; isiSemua(); },
    }, opsi([['', 'Semua'], ...daftar])));
    saringan.replaceChildren(
      pilihan('Status', 'status', STATUS.map((s) => [s, NAMA_STATUS[s]])),
      pilihan('Jenis', 'jenis', JENIS_ASET.map((j) => [j, NAMA_JENIS[j]])),
      atur.zona.tampil ? pilihan(atur.zona.nama, 'zona', zona) : '');
  }

  function isiSemua() {
    const kelompok = kelompokAset(store.data, saring);
    const n = kelompok.reduce((t, k) => t + k.isi.length, 0);
    const mencari = !!saring.cari.trim();
    hasil.replaceChildren(
      el('p', { class: 'ket' }, `${n} dari ${store.data.assets.length} aset`),
      ...kelompok.map((k) => {
        const isi = el('div', { class: 'isi-lipat' });
        // Isi baru dibuat saat dibuka, supaya ratusan aset tetap ringan di HP.
        const isiBaris = () => { if (!isi.childElementCount) isi.append(...k.isi.map((r) => baris(r, gambar, false))); };
        const d = el('details', { class: 'panel', open: mencari || terbuka.has(k.kunci) },
          el('summary', {}, `${k.nama} · ${k.penampilan || k.appearance} (${k.isi.length})`), isi);
        if (d.open) isiBaris();
        d.addEventListener('toggle', () => {
          if (d.open) isiBaris();
          if (!mencari) terbuka[d.open ? 'add' : 'delete'](k.kunci);
        });
        return d;
      }),
    );
  }

  function gambar() {
    if (!wadah.contains(semua)) return;
    isiDepan();
    isiSisa();
    isiSaringan();
    isiSemua();
  }

  semua.append(
    el('h2', {}, 'Semua aset'),
    el('input', {
      type: 'search', placeholder: 'Cari nama atau kode', 'aria-label': 'Cari aset', value: saring.cari,
      oninput: (e) => { saring.cari = e.target.value; isiSemua(); },
    }),
    saringan,
    tombol('+ Tambah aset', () => asetBaru(gambar), 'utama lebar'),
    hasil);

  wadah.append(el('h1', {}, 'Aset'), ingatan);
  if (!jumlahKartu(store.data)) {
    // Teks tanpa label dianggap milik Menara Aeterna, jadi game lain tidak menawarkan "data awal".
    wadah.append(el('section', { class: 'panel bagian' },
      el('h2', {}, 'Data masih kosong'),
      ...(aktif.id === UTAMA.id
        ? [el('p', {}, 'Punya teks data awal atau backup? Tempel di sini.'), tombol('Tempel data awal', bukaPulihkan, 'utama lebar')]
        : [el('p', {}, 'Buat tokoh di tab Tokoh, atau pulihkan backup game ini di bagian Backup.')])));
  }
  wadah.append(depan, sisa, semua);
  gambar();
  tampilBackup(wadah, ingatan);
}

// ---------- Satu aset ----------
function bukaAset(idAwal, sesudah) {
  const cari = () => store.data.assets.find((a) => a.id === idAwal);
  const kunci = 'aset:' + idAwal; // ID kartu tidak memakai ":", jadi tidak bentrok
  const halaman = layar('Aset', { saatTutup: sesudah });
  let tombolBatal;
  const aturBatal = () => { tombolBatal.disabled = !ambilRiwayat(kunci)?.length; };

  function catat() {
    const sebelum = salin(cari());
    ingat(kunci, () => {
      const i = store.data.assets.findIndex((a) => a.id === idAwal);
      if (i >= 0) store.data.assets[i] = salin(sebelum);
    });
    catatPerubahan();
    aturBatal();
  }

  function pilihan(label, nilai, daftar, kolom) {
    return el('label', {}, label, el('select', {
      value: nilai, onchange: (e) => { catat(); cari()[kolom] = e.target.value; simpan(); },
    }, opsi(daftar)));
  }
  // Satu "perubahan" = sejak disentuh sampai pindah ke kolom lain.
  function tulisan(tag, label, kolom) {
    let tercatat = false;
    return el('label', {}, label, el(tag, {
      value: cari()[kolom] ?? '', autocomplete: 'off', rows: tag === 'textarea' ? 2 : false,
      oninput: (e) => {
        if (!tercatat) { catat(); tercatat = true; }
        cari()[kolom] = e.target.value;
        simpan();
      },
      onblur: () => { tercatat = false; },
    }));
  }

  async function hapus() {
    const ya = await dialog('Hapus aset?', el('p', {}, `Catatan aset "${idAwal}" akan dihapus.`),
      [{ label: 'Batal' }, { label: 'Hapus', nilai: true, kelas: 'merah' }]);
    const i = store.data.assets.findIndex((a) => a.id === idAwal);
    if (!ya || i < 0) return;
    const [lama] = store.data.assets.splice(i, 1);
    ubah();
    halaman.tutup();
    toast('Aset dihapus.', {
      aksi: 'Urungkan', lama: 10000,
      saatAksi: () => {
        if (store.data.assets.some((a) => a.id === lama.id)) return;
        store.data.assets.splice(i, 0, lama);
        ubah();
        sesudah();
      },
    });
  }

  function buatPrompt() {
    const p = pilihanPrompt(store.data, cari(), jalanTersimpan());
    if (!p) return toast('Kartu pemilik aset ini sudah tidak ada.');
    aturPilihan(p);
    tutupSemua();
    keTabPrompt();
  }

  function gambar() {
    const a = cari();
    if (!a) return halaman.tutup();
    const r = rincian(store.data).find((x) => x.aset === a);
    halaman.judul.textContent = r.nama;
    tombolBatal = tombol('↶ Batalkan perubahan terakhir', () => {
      const batal = ambilRiwayat(kunci)?.pop();
      if (!batal) return;
      batal();
      ubah();
      gambar();
    }, 'lebar');
    aturBatal();
    halaman.isi.replaceChildren(
      el('p', {}, el('strong', {}, jenisVarian(a)), ` · penampilan ${r.penampilan || a.appearance}`),
      r.kode ? el('p', {}, `Kode: ${r.kode}`) : '',
      tombol('Buat prompt', buatPrompt, 'utama lebar'),
      pilihan('Status', statusAset(a), STATUS.map((s) => [s, NAMA_STATUS[s]]), 'status'),
      pilihan('Kebutuhan', kebutuhanAset(a), KEBUTUHAN.map((k) => [k, NAMA_KEBUTUHAN[k]]), 'need'),
      tulisan('input', 'Nama berkas', 'fileName'),
      tulisan('textarea', 'Catatan', 'notes'),
      tombolBatal,
      tombol('Hapus aset', hapus, 'merah lebar'),
    );
  }

  gambar();
}

// ---------- Tambah ----------
async function asetBaru(sesudah) {
  const { characters, objects } = store.data;
  if (!characters.length && !objects.length) return toast('Belum ada kartu. Buat dulu di tab Tokoh.');
  const isi = { id: (characters[0] ?? objects[0]).id, appearance: '', kind: 'portrait', variant: '', lain: '' };
  const form = el('div');
  const salah = el('p', { class: 'bahaya', role: 'alert' });
  const LAIN = '-';
  const variant = () => idDariNama(isi.variant === LAIN ? isi.lain : isi.variant);

  function gambar() {
    const { kartu, objek } = cariKartuPrompt(store.data, isi.id);
    const penampilan = objek ? [['dasar', 'Dasar']]
      : (kartu.appearances?.length ? kartu.appearances : [{ key: 'p1' }]).map((p) => [p.key, `${p.name || 'Tanpa nama'} (${p.key})`]);
    if (!penampilan.some(([k]) => k === isi.appearance)) isi.appearance = penampilan[0][0];
    const saran = variantSaran(isi.kind, objek);
    if (isi.variant !== LAIN && !saran.includes(isi.variant)) isi.variant = saran[0] ?? LAIN;
    const pilihan = (label, kunci, daftar) => el('label', {}, label, el('select', {
      value: isi[kunci], onchange: (e) => { isi[kunci] = e.target.value; salah.textContent = ''; gambar(); },
    }, daftar));
    const grup = (label, daftar) => (daftar.length
      ? el('optgroup', { label }, opsi(daftar.map((k) => [k.id, `${namaKartu(k)} (${k.id})`]))) : null);
    form.replaceChildren(...[
      pilihan('Tokoh atau objek', 'id', [grup('Tokoh', characters), grup('Objek', objects)].filter(Boolean)),
      pilihan('Penampilan', 'appearance', opsi(penampilan)),
      pilihan('Jenis', 'kind', opsi(JENIS_ASET.map((j) => [j, NAMA_JENIS[j]]))),
      pilihan('Varian', 'variant', opsi([...saran.map((v) => [v, v]), [LAIN, 'Lainnya (tulis)']])),
      isi.variant === LAIN ? el('label', {}, 'Tulis varian', el('input', {
        type: 'text', value: isi.lain, autocomplete: 'off', oninput: (e) => { isi.lain = e.target.value; salah.textContent = ''; },
      })) : '',
    ].filter(Boolean));
  }
  gambar();

  const ok = await dialog('Tambah aset', [form, salah], [{ label: 'Batal' }, {
    label: 'Tambah', nilai: true, kelas: 'utama',
    cek: () => {
      const a = { appearance: isi.appearance, kind: isi.kind, variant: variant() };
      salah.textContent = !a.variant ? 'Varian belum ditulis.'
        : cariAset(store.data, isi.id, a) ? 'Aset itu sudah ada.' : '';
      return !salah.textContent;
    },
  }]);
  if (!ok || !tambahAset(store.data, isi.id, { appearance: isi.appearance, kind: isi.kind, variant: variant() })) return undefined;
  ubah();
  sesudah();
  return toast('Aset ditambahkan.');
}

// ---------- Dari Susun ----------
// Sesudah "Simpan ke HP": tawarkan mencatat aset sebagai menunggu persetujuan.
export async function tawarkanCatat(ownerId, daftar, berkas) {
  if (!daftar.length || !cariKartuPrompt(store.data, ownerId)) return;
  const ya = await dialog('Catat di daftar aset?', [
    el('p', {}, 'Catat sebagai "menunggu persetujuan" dengan nama berkas:'),
    el('p', {}, el('strong', {}, berkas)),
    el('ul', {}, daftar.map((a) => el('li', {}, idAset(ownerId, a)))),
  ], [{ label: 'Lewati' }, { label: 'Catat', nilai: true, kelas: 'utama' }]);
  if (!ya) return;
  const terkunci = daftar.map((a) => cariAset(store.data, ownerId, a)).filter((a) => a && selesai(a));
  let paksa = false;
  if (terkunci.length) {
    paksa = !!await dialog('Ubah yang sudah jadi?', [
      el('p', {}, 'Aset ini sudah disetujui atau terpasang. Ubah menjadi "menunggu persetujuan"?'),
      el('ul', {}, terkunci.map((a) => el('li', {}, `${a.id} (${NAMA_STATUS[a.status]})`))),
    ], [{ label: 'Biarkan' }, { label: 'Ubah', nilai: true, kelas: 'merah' }]);
    if (!paksa && terkunci.length === daftar.length) return;
  }
  catatMenunggu(store.data, ownerId, daftar, berkas, paksa);
  ubah();
  toast('Aset dicatat.');
}
