// Tab Tokoh: daftar, halaman kartu, batalkan, hapus, ganti ID.
import {
  JENIS_OBJEK, IDENTITAS, CIRI, PENAMPILAN, OBJEK, MONSTER, POLA_ID, kosong, salin, idDariNama, idTerpakai,
  tokohBaru, objekBaru, penampilanBaru, kunciPenampilanBaru, hitungKosong, gantiId,
} from './model.js';
import { store, ubah, simpan, catatPerubahan, padaStatus } from './store.js';
import { el, tombol, layar, dialog, toast } from './ui.js';
import { bukaTempelCatatan, bukaTempelEkspresi } from './tempel.js';
import { EKSPRESI } from './prompt.js';
import { pindahDrafTempur } from './draf.js';
import { aturanGame, kelompokGame } from './aturan.js';

const saring = { jenis: 'tokoh', cari: '', kelompok: '', zona: '', guild: '', belum: false };
const riwayat = new Map(); // id kartu -> daftar fungsi pembatal
let segarkanDaftar = () => {};

export const lupakanRiwayat = () => riwayat.clear();
export const ambilRiwayat = (id) => riwayat.get(id);

export function ingat(id, batal) {
  const r = riwayat.get(id) ?? [];
  r.push(batal);
  if (r.length > 30) r.shift();
  riwayat.set(id, r);
}
function lupakan(id, batal) {
  const r = riwayat.get(id);
  const i = r?.indexOf(batal) ?? -1;
  if (i >= 0) r.splice(i, 1);
}

const daftarDari = (objek) => (objek ? store.data.objects : store.data.characters);
const cariKartu = (id, objek) => daftarDari(objek).find((k) => k.id === id);
const namaKartu = (k, objek) => (objek ? k.name : k.displayName || k.name) || k.id;
const redup = () => el('span', { class: 'redup' }, 'Belum diisi');
const atau = (v) => (kosong(v) ? redup() : String(v));

// Pembatal yang mengembalikan isi kartu ke keadaan saat ini.
export function potret(id, objek = false) {
  const sebelum = salin(cariKartu(id, objek));
  return () => {
    const daftar = daftarDari(objek);
    const i = daftar.findIndex((k) => k.id === id);
    if (i >= 0) daftar[i] = salin(sebelum);
  };
}

// ---------- Daftar ----------
export function tampilTokoh(wadah) {
  const hasil = el('div', { class: 'daftar' });
  const saringan = el('div', { class: 'saringan' });

  const pilihan = (label, kunci, opsi) => el('label', {}, label,
    el('select', {
      value: saring[kunci],
      onchange: (e) => { saring[kunci] = e.target.value; isiDaftar(); },
    }, el('option', { value: '' }, 'Semua'), opsi.map(([v, t]) => el('option', { value: v }, t))));

  const unik = (nilai) => [...new Set(nilai.filter((v) => !kosong(v)))].sort((a, b) => String(a).localeCompare(String(b), 'id', { numeric: true }));

  function isiSaringan() {
    const objek = saring.jenis === 'objek';
    const semua = daftarDari(objek);
    const atur = aturanGame(store.data);
    const zona = unik(semua.map((k) => (objek ? k.zone : k.debutZone))).map((z) => [String(z), `${atur.zona.nama} ${z}`]);
    const guild = unik(semua.map((k) => k.guild)).map((g) => [g, g]);
    if (!atur.zona.tampil || !zona.some(([z]) => z === saring.zona)) saring.zona = '';
    if (!atur.guild.tampil || !guild.some(([g]) => g === saring.guild)) saring.guild = '';
    if (!objek && !Object.hasOwn(kelompokGame(store.data), saring.kelompok)) saring.kelompok = '';
    saringan.replaceChildren(
      pilihan(objek ? 'Jenis' : 'Kelompok', 'kelompok', Object.entries(objek ? JENIS_OBJEK : kelompokGame(store.data))),
      atur.zona.tampil ? pilihan(atur.zona.nama, 'zona', zona) : '',
      objek || !atur.guild.tampil ? '' : pilihan(atur.guild.nama, 'guild', guild),
      el('label', { class: 'centang' },
        el('input', { type: 'checkbox', checked: saring.belum, onchange: (e) => { saring.belum = e.target.checked; isiDaftar(); } }),
        'Belum lengkap'),
    );
  }

  function isiDaftar() {
    const objek = saring.jenis === 'objek';
    const q = saring.cari.trim().toLowerCase();
    const atur = aturanGame(store.data);
    const kelompok = kelompokGame(store.data);
    const cocok = daftarDari(objek).filter((k) => {
      if (q && ![k.id, k.name, k.displayName, k.guild].some((v) => String(v ?? '').toLowerCase().includes(q))) return false;
      if (saring.kelompok && (objek ? k.type : k.group) !== saring.kelompok) return false;
      if (saring.zona && String((objek ? k.zone : k.debutZone) ?? '') !== saring.zona) return false;
      if (!objek && saring.guild && k.guild !== saring.guild) return false;
      return !saring.belum || hitungKosong(k, objek, atur) > 0;
    });
    const nomor = (k) => (objek ? Infinity : k.castNo ?? Infinity);
    cocok.sort((a, b) => (nomor(a) === nomor(b) ? namaKartu(a, objek).localeCompare(namaKartu(b, objek), 'id') : nomor(a) - nomor(b)));
    hasil.replaceChildren(
      el('p', { class: 'ket' }, `${cocok.length} dari ${daftarDari(objek).length} kartu`),
      ...cocok.map((k) => {
        const n = hitungKosong(k, objek, atur);
        const zona = objek ? k.zone : k.debutZone;
        return el('button', { type: 'button', class: 'kartu panel', onclick: () => bukaKartu(k.id, objek) },
          el('strong', {}, namaKartu(k, objek)),
          el('span', { class: 'ket' }, 'ID: ' + k.id),
          el('span', {}, atau((objek ? JENIS_OBJEK : kelompok)[objek ? k.type : k.group]),
            !atur.zona.tampil ? '' : [' · ', kosong(zona) ? el('span', { class: 'redup' }, `${atur.zona.nama} belum diisi`) : `${atur.zona.nama} ${zona}`],
            objek || !atur.guild.tampil ? '' : [' · ', kosong(k.guild) ? el('span', { class: 'redup' }, `${atur.guild.nama} belum diisi`) : k.guild]),
          el('span', { class: n ? 'ket' : 'ket hijau' }, n ? `${n} kolom belum diisi` : 'Lengkap'));
      }),
    );
  }

  const tabJenis = el('div', { class: 'belah' });
  const tempelEkspresi = tombol('📋 Tempel ekspresi khas', () => bukaTempelEkspresi(() => segarkanDaftar()), 'lebar');
  function isiTabJenis() {
    tabJenis.replaceChildren(...[['tokoh', 'Tokoh'], ['objek', 'Objek']].map(([v, t]) => tombol(t, () => {
      if (saring.jenis === v) return;
      Object.assign(saring, { jenis: v, kelompok: '', zona: '', guild: '' });
      segarkanDaftar();
    }, saring.jenis === v ? 'utama' : '')));
  }

  segarkanDaftar = () => {
    tempelEkspresi.hidden = saring.jenis === 'objek';
    isiTabJenis();
    isiSaringan();
    isiDaftar();
  };

  wadah.append(
    el('h1', {}, 'Tokoh'),
    tabJenis,
    el('input', {
      type: 'search', placeholder: `Cari nama, ID, atau ${aturanGame(store.data).guild.nama.toLowerCase()}`, 'aria-label': 'Cari', value: saring.cari,
      oninput: (e) => { saring.cari = e.target.value; isiDaftar(); },
    }),
    saringan,
    tombol('+ Kartu baru', () => kartuBaru(saring.jenis === 'objek'), 'utama lebar'),
    tempelEkspresi,
    hasil,
  );
  segarkanDaftar();
}

async function kartuBaru(objek) {
  let idDiubah = false;
  const salah = el('p', { class: 'bahaya', role: 'alert' });
  const nama = el('input', { type: 'text', autocomplete: 'off' });
  const id = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  nama.addEventListener('input', () => { if (!idDiubah) id.value = idDariNama(nama.value); });
  id.addEventListener('input', () => { idDiubah = true; });
  const ok = await dialog(objek ? 'Objek baru' : 'Tokoh baru', [
    el('label', {}, objek ? 'Nama' : 'Nama tampilan', nama),
    el('label', {}, 'ID (huruf kecil, angka, garis bawah)', id),
    salah,
  ], [
    { label: 'Batal' },
    {
      label: 'Buat', nilai: true, kelas: 'utama',
      cek: () => {
        salah.textContent = !POLA_ID.test(id.value) ? 'ID hanya boleh huruf kecil, angka, dan garis bawah.'
          : idTerpakai(store.data, id.value) ? 'ID itu sudah dipakai.' : '';
        return !salah.textContent;
      },
    },
  ]);
  if (!ok) return;
  riwayat.delete(id.value); // bekas kartu lama ber-ID sama
  daftarDari(objek).push((objek ? objekBaru : tokohBaru)(id.value, nama.value.trim()));
  ubah();
  segarkanDaftar();
  bukaKartu(id.value, objek);
}

// ---------- Halaman kartu ----------
export function bukaKartu(idAwal, objek = false, sesudah) {
  let id = idAwal;
  const terbuka = new Set(['identitas', 'ciri', 'penampilan', 'objek']);
  const tanda = el('span', { class: 'tanda', role: 'status' }, 'Tersimpan');
  const lepasStatus = padaStatus((s) => {
    tanda.textContent = { menyimpan: 'Menyimpan…', tersimpan: 'Tersimpan', gagal: 'Gagal menyimpan!' }[s];
    tanda.classList.toggle('bahaya', s === 'gagal');
  });
  const halaman = layar('', { kanan: tanda, saatTutup: () => { lepasStatus(); segarkanDaftar(); sesudah?.(); } });
  const tombolBatal = tombol('↶ Batalkan perubahan terakhir', () => {
    const batal = riwayat.get(id)?.pop();
    if (!batal) return;
    batal();
    ubah();
    gambar();
  }, 'lebar');
  const aturBatal = () => { tombolBatal.disabled = !riwayat.get(id)?.length; };

  // Satu kolom. Satu "perubahan" = sejak disentuh sampai pindah ke kolom lain.
  function kolom(label, tipe, baca, tulis, catatanBawah) {
    let tercatat = false;
    const saatUbah = (nilai) => {
      if (!tercatat) {
        ingat(id, potret(id, objek));
        catatPerubahan();
        tercatat = true;
        aturBatal();
      }
      tulis(cariKartu(id, objek), nilai);
      halaman.judul.textContent = namaKartu(cariKartu(id, objek), objek);
      simpan();
    };
    const nilai = baca(cariKartu(id, objek)) ?? '';
    const salah = el('span', { class: 'ket bahaya' });
    let masukan;
    if (tipe === 'kelompok' || tipe === 'jenis') {
      const opsi = Object.entries(tipe === 'jenis' ? JENIS_OBJEK : kelompokGame(store.data));
      masukan = el('select', { value: nilai, onchange: (e) => saatUbah(e.target.value) },
        el('option', { value: '' }, 'Belum diisi'), opsi.map(([v, t]) => el('option', { value: v }, t)));
      // Jenis objek menentukan kolom yang tampil.
      if (tipe === 'jenis') masukan.addEventListener('change', () => { tercatat = false; gambar(); });
    } else if (tipe === 'frame') {
      masukan = el('select', { value: String(nilai), onchange: (e) => saatUbah(e.target.value ? Number(e.target.value) : null) },
        [['', 'Belum diisi (pakai 4)'], ['4', '4 frame'], ['6', '6 frame']].map(([v, t]) => el('option', { value: v }, t)));
    } else {
      masukan = el(tipe === 'panjang' ? 'textarea' : 'input', {
        value: String(nilai), placeholder: 'Belum diisi', autocomplete: 'off', rows: tipe === 'panjang' ? 2 : false,
        inputmode: tipe === 'angka' ? 'numeric' : false,
        oninput: (e) => {
          const v = e.target.value;
          if (tipe !== 'angka') return saatUbah(v);
          const angka = v.trim() === '' ? null : /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : undefined;
          salah.textContent = angka === undefined ? 'Isi dengan angka. Belum disimpan.' : '';
          if (angka !== undefined) saatUbah(angka);
        },
      });
    }
    masukan.addEventListener('blur', () => { tercatat = false; });
    return el('label', {}, label, masukan, salah, catatanBawah ? el('span', { class: 'ket' }, catatanBawah) : '');
  }

  function lipat(kunci, judul, ...isi) {
    const d = el('details', { class: 'panel', open: terbuka.has(kunci) }, el('summary', {}, judul), el('div', { class: 'isi-lipat' }, isi));
    d.addEventListener('toggle', () => (d.open ? terbuka.add(kunci) : terbuka.delete(kunci)));
    return d;
  }

  function bagianPenampilan(p, i, jumlah) {
    const kunci = p.key;
    const milik = (k) => k.appearances.find((x) => x.key === kunci);
    const lakukan = (fungsi) => {
      ingat(id, potret(id));
      fungsi(cariKartu(id, false));
      ubah();
      gambar();
    };
    const geser = (arah) => lakukan((k) => {
      const [x] = k.appearances.splice(i, 1);
      k.appearances.splice(i + arah, 0, x);
    });
    return lipat('p:' + kunci, `${p.name || 'Tanpa nama'} (${kunci})`,
      PENAMPILAN.filter(([k]) => k !== 'fromZone' || aturanGame(store.data).zona.tampil).map(([k, label, tipe]) => kolom(
        k === 'fromZone' ? `Mulai ${aturanGame(store.data).zona.nama.toLowerCase()}` : label, tipe,
        (c) => milik(c)[k], (c, v) => { milik(c)[k] = v; })),
      el('div', { class: 'aksi' },
        el('button', { type: 'button', disabled: i === 0, onclick: () => geser(-1) }, '▲ Naik'),
        el('button', { type: 'button', disabled: i === jumlah - 1, onclick: () => geser(1) }, '▼ Turun'),
        tombol('Gandakan', () => lakukan((k) => {
          const baru = { ...salin(milik(k)), key: kunciPenampilanBaru(store.data, k) };
          delete baru.portraitNormal; // potret dan nomor skin milik penampilan asalnya
          delete baru.skinNo;
          k.appearances.splice(i + 1, 0, baru);
          terbuka.add('p:' + baru.key);
        })),
        tombol('Hapus', () => hapusPenampilan(kunci), 'merah')));
  }

  const sebutAset = (aset) => (aset.length
    ? el('div', {}, el('p', {}, `${aset.length} catatan aset ikut terhapus:`), el('ul', {}, aset.map((a) => el('li', {}, a.id))))
    : el('p', {}, 'Tidak ada catatan aset yang ikut terhapus.'));

  async function hapusPenampilan(kunci) {
    const kartu = cariKartu(id, false);
    const p = kartu.appearances.find((x) => x.key === kunci);
    const aset = store.data.assets.filter((a) => a.ownerId === id && a.appearance === kunci);
    const ya = await dialog('Hapus penampilan?', [
      el('p', {}, `Penampilan "${p.name || kunci}" beserta isinya (pakaian, aksesori, palet, senjata, dan lainnya) akan dihapus.`),
      sebutAset(aset),
    ], [{ label: 'Batal' }, { label: 'Hapus', nilai: true, kelas: 'merah' }]);
    if (!ya) return;
    const idKartu = id;
    const i = kartu.appearances.indexOf(p);
    kartu.appearances.splice(i, 1);
    store.data.assets = store.data.assets.filter((a) => !aset.includes(a));
    const kembalikan = () => {
      const k = cariKartu(idKartu, false);
      if (!k || k.appearances.some((x) => x.key === p.key)) return;
      k.appearances.splice(Math.min(i, k.appearances.length), 0, p);
      store.data.assets.push(...aset.filter((a) => !store.data.assets.some((b) => b.id === a.id)));
    };
    ingat(idKartu, kembalikan);
    ubah();
    gambar();
    toast('Penampilan dihapus.', {
      aksi: 'Urungkan', lama: 10000,
      saatAksi: () => { lupakan(idKartu, kembalikan); kembalikan(); ubah(); gambar(); segarkanDaftar(); },
    });
  }

  async function hapusKartu() {
    const kartu = cariKartu(id, objek);
    const aset = store.data.assets.filter((a) => a.ownerId === id);
    const ya = await dialog('Hapus kartu?', [
      el('p', {}, `Kartu "${namaKartu(kartu, objek)}" akan dihapus`
        + (objek ? '.' : ` beserta ${kartu.appearances?.length ?? 0} penampilan.`)),
      sebutAset(aset),
    ], [{ label: 'Batal' }, { label: 'Hapus', nilai: true, kelas: 'merah' }]);
    if (!ya) return;
    const i = daftarDari(objek).indexOf(kartu);
    daftarDari(objek).splice(i, 1);
    store.data.assets = store.data.assets.filter((a) => !aset.includes(a));
    ubah();
    halaman.tutup();
    toast('Kartu dihapus.', {
      aksi: 'Urungkan', lama: 10000,
      saatAksi: () => {
        if (idTerpakai(store.data, kartu.id)) return toast('Tidak bisa diurungkan: ID sudah dipakai kartu lain.');
        daftarDari(objek).splice(i, 0, kartu);
        store.data.assets.push(...aset.filter((a) => !store.data.assets.some((b) => b.id === a.id)));
        ubah();
        segarkanDaftar();
      },
    });
  }

  async function menuGantiId() {
    const salah = el('p', { class: 'bahaya', role: 'alert' });
    const masukan = el('input', { type: 'text', value: id, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
    const ya = await dialog('Ganti ID', [
      el('p', {}, 'Semua rujukan ke ID lama (aset dan tautan) ikut diganti.'),
      el('label', {}, 'ID baru', masukan), salah,
    ], [{ label: 'Batal' }, {
      label: 'Ganti', nilai: true, kelas: 'utama',
      cek: () => {
        const v = masukan.value;
        salah.textContent = !POLA_ID.test(v) ? 'ID hanya boleh huruf kecil, angka, dan garis bawah.'
          : v !== id && idTerpakai(store.data, v) ? 'ID itu sudah dipakai.' : '';
        return !salah.textContent;
      },
    }]);
    if (!ya || masukan.value === id) return;
    const penampilan = objek ? ['dasar'] : [...new Set(['p1', ...(cariKartu(id, false).appearances ?? []).map((p) => p.key)])];
    gantiId(store.data, id, masukan.value);
    pindahDrafTempur(id, masukan.value, penampilan).catch((e) => {
      console.warn(e);
      toast('Draf lembar tempur gagal dipindah ke ID baru.', { lama: 8000 });
    });
    riwayat.clear(); // potret lama masih memuat ID lama
    id = masukan.value;
    ubah();
    gambar();
  }

  function gambar() {
    const kartu = cariKartu(id, objek);
    if (!kartu) return halaman.tutup();
    const gulir = halaman.isi.scrollTop;
    halaman.judul.textContent = namaKartu(kartu, objek);
    const atur = aturanGame(store.data);
    // Nama kolom zona dan guild mengikuti aturan game; yang disembunyikan tidak tampil (isinya tetap tersimpan).
    const namaKolom = {
      zone: atur.zona.nama, debutZone: `${atur.zona.nama} debut`, fromZone: `Mulai ${atur.zona.nama.toLowerCase()}`, guild: atur.guild.nama,
    };
    const tampak = ([k]) => !(['zone', 'debutZone', 'fromZone'].includes(k) && !atur.zona.tampil) && !(k === 'guild' && !atur.guild.tampil);
    const sederhana = ([k, label, tipe], bawahan) => kolom(namaKolom[k] ?? label, tipe,
      (c) => (bawahan ? c[bawahan]?.[k] : c[k]),
      (c, v) => { if (bawahan) (c[bawahan] ??= {})[k] = v; else c[k] = v; },
      k === 'marks' ? 'Senyum dan raut wajah jangan dicatat di sini.' : '');
    const tampil = kartu.appearances ?? [];
    halaman.isi.replaceChildren(
      el('p', { class: 'ket' }, 'ID: ' + id),
      tombolBatal,
      ...(objek ? [lipat('objek', 'Objek', [...OBJEK.filter(tampak), ...(kartu.type === 'monster' ? MONSTER : [])].map((k) => sederhana(k)))] : [
        tombol('📋 Tempel catatan', () => bukaTempelCatatan(id, gambar), 'utama lebar'),
        lipat('identitas', 'Identitas', IDENTITAS.filter(tampak).map((k) => sederhana(k)), sederhana(['walkFrames', 'Frame jalan', 'frame'])),
        lipat('ciri', 'Ciri tetap', CIRI.map((k) => sederhana(k, 'traits'))),
        lipat('penampilan', 'Penampilan',
          tampil.map((p, i) => bagianPenampilan(p, i, tampil.length)),
          tombol('+ Tambah penampilan', () => {
            ingat(id, potret(id));
            const k = cariKartu(id, false);
            const baru = penampilanBaru(kunciPenampilanBaru(store.data, k));
            (k.appearances ??= []).push(baru);
            terbuka.add('p:' + baru.key);
            ubah();
            gambar();
          }, 'lebar')),
        lipat('ekspresi', 'Ekspresi khas', Object.keys(EKSPRESI).map((k) =>
          sederhana([k, k[0].toUpperCase() + k.slice(1), 'panjang'], 'expressionNotes'))),
        lipat('catatan', 'Catatan', sederhana(['notes', 'Catatan', 'panjang'])),
      ]),
      el('div', { class: 'aksi' }, tombol('Ganti ID', menuGantiId), tombol('Hapus kartu', hapusKartu, 'merah')),
    );
    aturBatal();
    halaman.isi.scrollTop = gulir;
  }

  gambar();
}
