// Tab Prompt: pilih tokoh/objek, penampilan, preset, pilihan -> prompt -> salin.
import { JENIS_OBJEK } from './model.js';
import { daftarPreset } from './preset.js';
import {
  EKSPRESI, ARAH, POSE, ALASAN, WALK, daftarArah, walkBawaan, daftarBagian, cariKartuPrompt, susunPrompt,
  susunPerbaikan, tandaiSiap, idAset, pakaiSenjata,
} from './prompt.js';
import { store, ubah, simpan, catatPerubahan } from './store.js';
import { aktif, kunciPrompt } from './game.js';
import { el, tombol, layar, dialog, toast } from './ui.js';
import { bukaKartu, ingat as ingatBatal, potret } from './tokoh.js';
import { bukaAturPreset } from './atur-preset.js';

const kunci = () => kunciPrompt(aktif.id); // pilihan terakhir, per game
const awal = { id: '', appearance: '', preset: '', ekspresi: 'normal', arah: 'kanan', pose: 'siaga_1', poseTeks: '', cermin: true, senjata: null, jalan: {} };

function baca() {
  try {
    return { ...awal, jalan: {}, ...JSON.parse(localStorage.getItem(kunci())) };
  } catch {
    return { ...awal, jalan: {} };
  }
}

// Dipakai tombol "Buat prompt" di tab Aset.
export const jalanTersimpan = () => baca().jalan;
export const aturPilihan = (perubahan) => localStorage.setItem(kunci(), JSON.stringify({ ...baca(), ...perubahan }));

const nama = (k) => k.displayName || k.name || k.id;
const opsiDari = (daftar) => daftar.map(([v, t]) => el('option', { value: v }, t));
const huruf = (t) => t[0].toUpperCase() + t.slice(1);

export function tampilPrompt(wadah) {
  const pilih = baca();
  // Hanya untuk prompt ini, tidak diingat.
  const sekali = { senjataTeks: '', ukuran: '' };
  const form = el('div');
  const hasil = el('div');
  wadah.append(el('h1', {}, 'Prompt'), form, hasil);

  const ingat = () => localStorage.setItem(kunci(), JSON.stringify(pilih));
  const opsi = () => ({ ...pilih, ...sekali, senjata: pilih.senjata ?? undefined });
  const lupakanSekali = () => {
    pilih.senjata = null;
    Object.assign(sekali, { senjataTeks: '', ukuran: '' });
  };

  function presetUntuk(temu) {
    const untuk = temu.objek ? temu.kartu.type : 'tokoh';
    const semua = daftarPreset(store.data).filter((p) => p.aktif && p.untuk === untuk);
    // Jalan bawaan tokoh ini didahulukan.
    const i = semua.findIndex((p) => p.id === walkBawaan(temu.kartu));
    const j = semua.findIndex((p) => WALK.includes(p.id));
    if (!temu.objek && j >= 0 && i > j) semua.splice(j, 0, ...semua.splice(i, 1));
    return semua;
  }

  function pilihKartu(id) {
    pilih.id = id;
    pilih.appearance = '';
    if (WALK.includes(pilih.preset)) pilih.preset = pilih.jalan[id] ?? walkBawaan(cariKartuPrompt(store.data, id)?.kartu);
    lupakanSekali();
  }

  const pilihan = (label, nilai, isi, saat) => el('label', {}, label,
    el('select', { value: nilai, onchange: (e) => { saat(e.target.value); gambar(); } }, isi));
  const tulisan = (label, nilai, saat) => el('label', {}, label,
    el('textarea', { value: nilai, rows: 2, oninput: (e) => { saat(e.target.value); ingat(); isiHasil(); } }));

  // Menyimpan ke kartu tokoh, dengan pembatal yang sama seperti di halaman kartu.
  function isianKhas(kartu, ekspresi) {
    const id = kartu.id;
    let tercatat = false;
    return el('label', {}, `Khas ${ekspresi} untuk ${nama(kartu)}`, el('textarea', {
      value: kartu.expressionNotes?.[ekspresi] ?? '', rows: 2, placeholder: 'Belum diisi (pakai gambaran umum)',
      oninput: (e) => {
        const c = cariKartuPrompt(store.data, id)?.kartu;
        if (!c) return;
        if (!tercatat) {
          ingatBatal(id, potret(id));
          catatPerubahan();
          tercatat = true;
        }
        (c.expressionNotes ??= {})[ekspresi] = e.target.value;
        simpan();
        isiHasil();
      },
      onblur: () => { tercatat = false; },
    }));
  }

  function gambar() {
    const { characters, objects } = store.data;
    hasil.replaceChildren();
    if (!characters.length && !objects.length) {
      form.replaceChildren(el('p', { class: 'panel bagian' }, 'Belum ada kartu. Buat dulu di tab Tokoh.'));
      return;
    }
    if (!cariKartuPrompt(store.data, pilih.id)) pilihKartu((characters[0] ?? objects[0]).id);
    const temu = cariKartuPrompt(store.data, pilih.id);
    const { kartu, objek } = temu;
    const grup = (label, daftar) => (daftar.length
      ? el('optgroup', { label }, daftar.map((k) => el('option', { value: k.id }, `${nama(k)} (${k.id})`)))
      : null);
    const isi = [pilihan('Tokoh atau objek', pilih.id, [grup('Tokoh', characters), grup('Objek', objects)], pilihKartu)];

    if (!objek && kartu.appearances?.length) {
      if (!kartu.appearances.some((a) => a.key === pilih.appearance)) pilih.appearance = kartu.appearances[0].key;
      isi.push(pilihan('Penampilan', pilih.appearance,
        opsiDari(kartu.appearances.map((a) => [a.key, `${a.name || 'Tanpa nama'} (${a.key})`])),
        (v) => { pilih.appearance = v; }));
    }

    const presets = presetUntuk(temu);
    const atur = tombol('Atur preset', () => bukaAturPreset(gambar), 'lebar');
    if (!presets.length) {
      ingat();
      form.replaceChildren(...isi, el('div', { class: 'panel bagian' },
        el('p', {}, objek && !Object.hasOwn(JENIS_OBJEK, kartu.type) ? 'Jenis objek ini belum diisi.' : 'Tidak ada preset aktif untuk kartu ini.'),
        tombol('Buka kartu', () => bukaKartu(pilih.id, objek, gambar), 'utama lebar')), atur);
      return;
    }
    let preset = presets.find((p) => p.id === pilih.preset);
    if (!preset) {
      preset = presets[0];
      pilih.preset = preset.id;
      lupakanSekali();
    }
    isi.push(pilihan('Preset', preset.id, opsiDari(presets.map((p) => [p.id, p.nama])), (v) => {
      pilih.preset = v;
      if (WALK.includes(v)) pilih.jalan[pilih.id] = v;
      lupakanSekali();
    }));

    const jenis = preset.jenis;
    if (jenis === 'potret') {
      isi.push(pilihan('Ekspresi', pilih.ekspresi, opsiDari(Object.keys(EKSPRESI).map((k) => [k, huruf(k)])),
        (v) => { pilih.ekspresi = v; }));
      if (!objek) isi.push(isianKhas(kartu, Object.hasOwn(EKSPRESI, pilih.ekspresi) ? pilih.ekspresi : 'normal'));
    }
    if (WALK.includes(jenis) || jenis === 'diam') {
      if (!daftarArah(pilih.cermin).includes(pilih.arah)) pilih.arah = 'kanan';
      isi.push(pilihan('Arah', pilih.arah, opsiDari(daftarArah(pilih.cermin).map((a) => [a, ARAH[a]])), (v) => { pilih.arah = v; }),
        el('label', { class: 'centang' }, el('input', {
          type: 'checkbox', checked: pilih.cermin, onchange: (e) => { pilih.cermin = e.target.checked; gambar(); },
        }), 'Kiri dibuat dari kanan yang dibalik'));
    }
    if (jenis === 'tempur') {
      isi.push(pilihan('Pose', pilih.pose,
        POSE.map(([label, daftar]) => el('optgroup', { label }, opsiDari(daftar.map(([v, t]) => [v, t])))),
        (v) => { pilih.pose = v; }));
      if (pilih.pose === 'bebas') isi.push(tulisan('Tulis posenya', pilih.poseTeks, (v) => { pilih.poseTeks = v; }));
    }
    if (pakaiSenjata(preset, pilih.ekspresi)) {
      const nilai = pilih.senjata ?? (preset.senjata === 'tanpa' ? 'tanpa' : 'penampilan');
      isi.push(pilihan('Senjata', nilai, opsiDari([['tanpa', 'Tanpa senjata'], ['penampilan', 'Dari penampilan'], ['khusus', 'Khusus (tulis sekarang)']]),
        (v) => { pilih.senjata = v; }));
      if (nilai === 'khusus') isi.push(tulisan('Senjata khusus', sekali.senjataTeks, (v) => { sekali.senjataTeks = v; }));
    }
    if (jenis !== 'deskripsi') {
      const bawaan = susunPrompt(store.data, { ...opsi(), ukuran: '' }).ukuranBawaan;
      isi.push(el('label', {}, 'Ukuran gambar (untuk prompt ini saja)', el('input', {
        type: 'text', value: sekali.ukuran, placeholder: bawaan || 'tidak ditentukan', autocomplete: 'off',
        oninput: (e) => { sekali.ukuran = e.target.value; isiHasil(); },
      })));
    }
    ingat();
    form.replaceChildren(...isi, atur);
    isiHasil();
  }

  function isiHasil() {
    const h = susunPrompt(store.data, opsi());
    const temu = cariKartuPrompt(store.data, pilih.id);
    const tandai = el('div');
    hasil.replaceChildren(
      h.kosong.length ? el('div', { class: 'panel bagian', role: 'status' },
        el('p', { class: 'bahaya' }, 'Belum diisi: ' + h.kosong.join(', ')),
        el('p', { class: 'ket' }, 'Baris itu tidak ikut di prompt.'),
        tombol('Buka kartu', () => bukaKartu(pilih.id, temu.objek, gambar), 'lebar')) : '',
      ...h.langkah.map((l) => kotakPrompt(l, () => tawarkanTanda(tandai, h.aset))),
      tandai,
      tombol('Perbaiki gambar', () => bukaPerbaiki(opsi()), 'lebar'),
    );
  }

  function tawarkanTanda(wadahTanda, aset) {
    if (!aset) return;
    const owner = pilih.id;
    wadahTanda.replaceChildren(el('div', { class: 'panel bagian' },
      el('p', { class: 'ket' }, 'Catatan aset: ' + idAset(owner, aset)),
      tombol('Tandai prompt siap', async () => {
        const lama = tandaiSiap(store.data, owner, aset);
        if (lama) {
          const ya = await dialog('Turunkan status?', el('p', {}, `Aset ini sudah "${lama}". Ubah menjadi "prompt_siap"?`),
            [{ label: 'Biarkan' }, { label: 'Ubah', nilai: true, kelas: 'merah' }]);
          if (!ya) return;
          tandaiSiap(store.data, owner, aset, true);
        }
        ubah();
        wadahTanda.replaceChildren(el('p', { class: 'hijau', role: 'status' }, 'Ditandai prompt siap.'));
      }, 'lebar')));
  }

  gambar();
}

// Daftar lampiran + kotak prompt yang bisa diedit + tombol salin.
function kotakPrompt(l, sesudahSalin) {
  const kotak = el('textarea', { class: 'kotak-tempel', 'aria-label': 'Prompt ' + l.judul, spellcheck: 'false', value: l.teks });
  return el('section', { class: 'panel bagian' },
    l.judul ? el('h2', {}, l.judul) : '',
    l.lampiran.length ? [el('p', {}, el('strong', {}, 'Lampirkan ke Gemini')), el('ul', {}, l.lampiran.map((t) => el('li', {}, t)))] : '',
    kotak,
    tombol(l.judul ? `Salin ${l.judul}` : 'Salin', async () => {
      try {
        await navigator.clipboard.writeText(kotak.value);
        toast('Prompt disalin.');
      } catch {
        kotak.focus();
        kotak.select();
        toast('Tidak bisa menyalin otomatis. Tekan lama teks yang terpilih, lalu Salin.', { lama: 8000 });
      }
      sesudahSalin();
    }, 'utama lebar'));
}

function bukaPerbaiki(opsi) {
  const halaman = layar('Perbaiki gambar');
  const hasil = susunPrompt(store.data, opsi);
  const jenis = daftarPreset(store.data).find((p) => p.id === opsi.preset).jenis;
  const isi = { bagian: new Set(), bagianLain: '', alasan: new Set(), alasanLain: '', langkah: 0 };
  const keluar = el('div');

  const centang = (kumpulan, nilai, label) => el('label', { class: 'centang' }, el('input', {
    type: 'checkbox', onchange: (e) => { kumpulan[e.target.checked ? 'add' : 'delete'](nilai); susun(); },
  }), label);
  const tulis = (label, kunci) => el('label', {}, label,
    el('input', { type: 'text', autocomplete: 'off', oninput: (e) => { isi[kunci] = e.target.value; susun(); } }));

  function susun() {
    const h = susunPerbaikan(store.data, opsi, { ...isi, bagian: [...isi.bagian], alasan: [...isi.alasan] });
    keluar.replaceChildren(h ? kotakPrompt({ judul: '', ...h }, () => {})
      : el('p', { class: 'ket' }, 'Pilih bagian yang salah dan alasannya.'));
  }

  const bagian = daftarBagian(jenis, cariKartuPrompt(store.data, opsi.id).kartu);
  halaman.isi.append(...[
    hasil.langkah.length > 1 ? el('label', {}, 'Gambar dari', el('select', {
      onchange: (e) => { isi.langkah = Number(e.target.value); susun(); },
    }, hasil.langkah.map((l, i) => el('option', { value: i }, l.judul)))) : '',
    el('h2', {}, 'Bagian yang salah'),
    ...bagian.map((b) => centang(isi.bagian, b, huruf(b))),
    tulis('Bagian lain (tulis)', 'bagianLain'),
    el('h2', {}, 'Alasannya'),
    ...Object.entries(ALASAN).map(([k, [label]]) => centang(isi.alasan, k, label)),
    tulis('Alasan lain (centang "Lainnya")', 'alasanLain'),
    keluar,
  ]);
  susun();
}
