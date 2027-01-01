// Tab Susun, mode Lembar tempur: gambar baris atau kisi penuh -> potong, samakan, atur, pratinjau, titik serang -> PNG atau WebP.
import * as db from './db.js';
import { FORMAT } from './format.js';
import { aturanGame, formatGame } from './aturan.js';
import {
  daftarPemilik, barisMaks, drafTempurBaru, namaBaris, namaPose, punyaTitik, namaTempur, potongTempur, pasangPose, rapikanSumber,
  barisPatokan, skalaLembar, titikKaki, selTempur, sentuhTepi, periksaBaris, lembarTempur, persenSel, teksTitik, asetTempur,
} from './tempur.js';
import { angkaPreset } from './sprite.js';
import { muatDraf, simpanDraf, ambilPiksel, kunciTempur } from './draf.js';
import { nama, opsi, kanvasSel, bacaAman, peringatanSumber, gambarMini, pengaturPotong, pengaturSkala } from './alat-susun.js';
import { buatPratinjau } from './pratinjau.js';
import { cariPreset } from './preset.js';
import { pasBatas } from './potret.js';
import { pilihGambar, unduh } from './berkas.js';
import { store } from './store.js';
import { tawarkanCatat } from './tab-aset.js';
import { el, tombol, dialog, toast } from './ui.js';

const TERAKHIR = 'tempur'; // pilihan terakhir: { jenis, id, appearance }
const kb = (byte) => (byte / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 });

let pilih = null;
let d = null; // draf aktif
let terpilih = null; // id frame yang sedang diatur
let sibuk = '';
let antre = Promise.resolve();
const sel = new Map(); // hasil gambar tiap frame
export const tungguTempur = () => antre;

export function tampilTempur(wadah) {
  const kepala = el('div');
  const isi = el('div');
  wadah.append(kepala, isi);
  const potongan = el('div');
  const aturan = el('div');
  const serangan = el('div');
  const simpanan = el('div');
  const pra = buatPratinjau(false);
  let giliran = 0;

  const kartu = () => daftarPemilik(store.data, pilih.jenis).find((k) => k.id === pilih.id);
  const format = () => formatGame(aturanGame(store.data), pilih.jenis);
  const kunci = () => kunciTempur(pilih.jenis, pilih.id, pilih.appearance);
  const labelBaris = (b) => `${b + 1}. ${namaBaris(d.jenis, b, kartu())}`;

  // Pekerjaan berat dijalankan satu per satu.
  function kerjakan(pesan, tugas) {
    antre = antre.then(async () => {
      sibuk = pesan;
      gambarKepala();
      try {
        await tugas();
      } catch (e) {
        console.warn(e);
        toast('Gagal: ' + (e.message || 'coba lagi.'), { lama: 8000 });
      }
      sibuk = '';
      await segar();
    });
    return antre;
  }

  // Sesudah tiap perubahan: buang sumber yang tidak dipakai lagi, simpan, gambar ulang.
  function berubah(baru) {
    simpanDraf(d, { baru, buang: rapikanSumber(d) }, kunci()).catch((e) => {
      console.warn(e);
      toast('Draf gagal disimpan. Memori HP mungkin penuh.', { lama: 8000 });
    });
    return segar();
  }

  // ---------- Pemilik dan draf ----------
  function sahkanPilihan() {
    const jenis = FORMAT[pilih?.jenis] ? pilih.jenis
      : Object.keys(FORMAT).find((j) => daftarPemilik(store.data, j).length) ?? Object.keys(FORMAT)[0];
    const daftar = daftarPemilik(store.data, jenis);
    const k = daftar.find((x) => x.id === pilih?.id) ?? daftar[0];
    const tampil = FORMAT[jenis].pemilik === 'tokoh' ? (k?.appearances?.length ? k.appearances.map((p) => p.key) : ['p1']) : ['dasar'];
    pilih = { jenis, id: k?.id ?? '', appearance: tampil.includes(pilih?.appearance) ? pilih.appearance : tampil[0] };
  }

  async function bukaDraf() {
    sahkanPilihan();
    terpilih = null;
    sel.clear();
    d = null;
    if (!pilih.id) return;
    d = await muatDraf(kunci()) ?? drafTempurBaru(pilih.jenis, kartu(), pilih.appearance, angkaPreset(cariPreset(store.data, 'tempur')).tinggi,
      aturanGame(store.data));
    db.tulisLepas({ [TERAKHIR]: pilih }).catch(console.warn);
  }
  const ganti = (perubahan) => kerjakan('Membuka draf…', () => { pilih = { ...pilih, ...perubahan }; return bukaDraf(); });

  // ---------- Menggambar sel ----------
  async function gambarFrame(frames) {
    const skala = skalaLembar(d);
    const hasil = [];
    for (const f of frames) {
      const k = JSON.stringify([f.id, f.x0, f.balik, f.udara, f.dx, f.dy, skala.get(f.s), d.sel, d.tajam, d.bersihkan]);
      if (!sel.has(k)) {
        const px = await ambilPiksel(f.s, d.bersihkan);
        if (sel.size > 200) sel.clear();
        sel.set(k, selTempur(px, f, skala.get(f.s), d.sel, d.tajam, format().pemilik === 'monster'));
      }
      hasil.push(sel.get(k));
    }
    return hasil;
  }

  async function segar() {
    const ini = ++giliran;
    if (!d) {
      gambarKepala();
      for (const x of [potongan, aturan, serangan, simpanan]) x.replaceChildren();
      pra.simpul.hidden = true;
      return undefined;
    }
    const frames = d.frame[d.baris];
    let semua;
    let acuan = null;
    try {
      semua = await gambarFrame(frames);
      // Pembanding: frame pertama baris ini; untuk frame pertama itu sendiri, frame pertama lembar.
      const i = frames.findIndex((f) => f.id === terpilih);
      if (i > 0) acuan = semua[0];
      else if (i === 0 && barisPatokan(d) !== d.baris) [acuan] = await gambarFrame(d.frame[barisPatokan(d)].slice(0, 1));
    } catch (e) {
      if (!e.hilang) {
        console.warn(e);
        toast('Gambar tidak bisa ditampilkan. Muat ulang halaman.', { lama: 8000 });
        return undefined;
      }
      d.frame = d.frame.map((r) => r.filter((f) => f.s !== e.hilang));
      toast('Satu gambar draf hilang, jadi frame-nya dilepas.', { lama: 8000 });
      return berubah();
    }
    if (ini !== giliran || !isi.isConnected) return undefined;
    gambarKepala();
    gambarPotongan();
    gambarAturan(semua, acuan);
    gambarTitik(semua);
    gambarSimpanan();
    const tampil = semua.slice(0, format().kolom);
    pra.isi(tampil.map((s) => kanvasSel(s, d.sel)), 'diam', titikKaki(d.sel).y);
    pra.simpul.hidden = !tampil.length;
    return undefined;
  }

  // ---------- 1. Pilihan dan gambar ----------
  const pilihan = (label, nilai, daftar, saat) => el('label', {}, label,
    el('select', { value: String(nilai), disabled: !!sibuk, onchange: (e) => saat(e.target.value) }, opsi(daftar)));

  function gambarKepala() {
    const jenis = pilihan('Jenis lembar', pilih.jenis, Object.entries(FORMAT).map(([k, f]) => [k, f.nama]), (v) => ganti({ jenis: v }));
    if (!pilih.id) {
      kepala.replaceChildren(jenis, el('p', { class: 'ingat' }, format().pemilik === 'tokoh'
        ? 'Belum ada kartu tokoh. Buat dulu di tab Tokoh.' : 'Belum ada objek berjenis monster. Buat dulu di tab Tokoh.'));
      return;
    }
    const f = format();
    const k = kartu();
    const tokoh = f.pemilik === 'tokoh';
    const p = tokoh && k?.appearances?.find((a) => a.key === pilih.appearance);
    kepala.replaceChildren(
      jenis,
      pilihan(tokoh ? 'Tokoh' : 'Monster', pilih.id, daftarPemilik(store.data, pilih.jenis).map((x) => [x.id, `${nama(x)} (${x.id})`]), (id) => ganti({ id })),
      tokoh && k?.appearances?.length ? pilihan('Penampilan', pilih.appearance,
        k.appearances.map((a) => [a.key, `${a.name || 'Tanpa nama'} (${a.key})`]), (appearance) => ganti({ appearance })) : '',
      ...(d ? isiKepala(f, p) : []),
      sibuk ? el('p', { class: 'ingat', role: 'status' }, sibuk) : '',
    );
    for (const b of kepala.querySelectorAll('button')) b.disabled = !!sibuk;
  }

  function isiKepala(f, p) {
    const baris = Array.from({ length: d.n }, (_, b) => [String(b), `${labelBaris(b)} (${Math.min(f.kolom, d.frame[b].length)}/${f.kolom})`]);
    return [
      el('div', { class: 'dua' },
        f.baris ? '' : pilihan('Jumlah jurus (baris)', d.n, Array.from({ length: barisMaks(d.jenis) }, (_, i) => [String(i + 1), String(i + 1)]),
          (v) => { d.n = Number(v); d.baris = Math.min(d.baris, d.n - 1); terpilih = null; berubah(); }),
        // Draf lama tetap memakai ukurannya, walau aturan game sudah berubah.
        new Set([...f.sel, d.sel]).size > 1 ? pilihan('Ukuran sel', d.sel, [...new Set([...f.sel, d.sel])].map((s) => [String(s), `${s} px${s === f.sel[1] ? ' (mini bos, bos)' : ''}`]),
          (v) => { d.tinggi = Math.round((d.tinggi * Number(v)) / d.sel); d.sel = Number(v); berubah(); }) : ''),
      el('p', { class: 'ket' }, `${namaTempur(d.jenis, d.id, p?.skinNo, aturanGame(store.data).awalan)} · sel ${d.sel} px · ${f.kolom} kolom × ${d.n} baris · menghadap ${f.pemilik === 'tokoh' ? 'kanan' : 'kiri'}`),
      pilihan('Baris yang diisi', d.baris, baris, (v) => { d.baris = Number(v); terpilih = null; berubah(); }),
      tombol('Pilih gambar', () => { const draf = d; pilihGambar((berkas) => tambah(draf, berkas), true); }, 'utama lebar'),
      el('p', { class: 'ket' }, 'Boleh berisi satu pose, satu baris, atau kisi penuh. Beberapa baris diisi berurutan mulai dari baris yang dipilih.'),
    ];
  }

  function tambah(draf, daftar) {
    daftar.forEach((berkas, i) => kerjakan(`Memproses gambar ${i + 1} dari ${daftar.length}…`, async () => {
      if (d !== draf) return;
      const b = await bacaAman(berkas);
      if (!b || d !== draf) return;
      const p = potongTempur(b.gambar, null, format().kolom, barisMaks(d.jenis));
      if (!p.pose.length) {
        toast(`Tidak ada tubuh yang terlihat di "${berkas.name}".`, { lama: 8000 });
        return;
      }
      const s = { id: b.id, mulai: d.baris, w: b.gambar.w, h: b.gambar.h, skala: 1, latar: b.hasil.latar, tepi: b.hasil.tepi, mini: b.mini };
      d.sumber.push(s);
      const awal = pasangPose(d, s, p);
      if (awal > d.baris || awal + p.baris.length <= d.baris) d.baris = awal;
      await berubah({ [b.id]: b.blob });
    }));
  }

  // ---------- 2. Potong dan samakan ----------
  function gambarPotongan() {
    if (!d.sumber.length) return potongan.replaceChildren();
    const sumber = d.sumber.filter((s) => d.frame[d.baris].some((f) => f.s === s.id));
    const patokan = barisPatokan(d);
    const tinggi = el('input', {
      type: 'number', inputmode: 'numeric', min: 8, max: titikKaki(d.sel).y, value: String(d.tinggi),
      onchange: (e) => {
        const v = Math.round(Number(e.target.value));
        if (v >= 8 && v <= titikKaki(d.sel).y) { d.tinggi = v; berubah(); } else {
          e.target.value = String(d.tinggi);
          toast(`Isi angka 8 sampai ${titikKaki(d.sel).y}.`);
        }
      },
    });
    return potongan.replaceChildren(el('section', { class: 'panel bagian' },
      el('h2', {}, 'Potong dan samakan'),
      sumber.map((s, i) => {
        const milik = d.frame.flat().filter((f) => f.s === s.id);
        return el('div', { class: 'banding' },
          el('p', {}, el('strong', {}, `Gambar ${i + 1}`), ` (${s.baris.length} baris)`),
          gambarMini(s), peringatanSumber(s),
          pengaturPotong(s.baris, (jumlah) => potongUlang(s.id, jumlah), barisMaks(d.jenis)),
          pengaturSkala('Ukuran gambar ini', s, () => berubah(), [0.01, 0.05]),
          el('div', { class: 'aksi' },
            s.skala !== 1 ? tombol('Ukuran otomatis', () => { s.skala = 1; berubah(); }) : '',
            tombol('Balik gambar ini', () => { for (const f of milik) balikkan(f); berubah(); }),
            tombol('Buang gambar ini', () => {
              d.frame = d.frame.map((r) => r.filter((f) => f.s !== s.id));
              terpilih = null;
              berubah();
            })));
      }),
      patokan >= 0 ? el('label', {}, `Tinggi tubuh (px), diukur pada baris ${labelBaris(patokan)}`, tinggi) : '',
      el('p', { class: 'ket' }, 'Seluruh lembar memakai satu ukuran, jadi pose merunduk atau tumbang tetap lebih pendek. Bila satu gambar tampak lebih besar atau kecil, atur "Ukuran gambar ini". Mengubah jumlah baris atau pose memotong ulang gambar itu dari awal.'),
      el('label', {}, 'Cara mengecilkan', el('select', {
        value: d.tajam ? 'tajam' : 'halus', onchange: (e) => { d.tajam = e.target.value === 'tajam'; berubah(); },
      }, opsi([['halus', 'Halus'], ['tajam', 'Tajam']]))),
      el('label', { class: 'centang' }, el('input', {
        type: 'checkbox', checked: d.bersihkan, onchange: (e) => { d.bersihkan = e.target.checked; berubah(); },
      }), 'Bersihkan bintik lepas dan pinggiran putih')));
  }

  const balikkan = (f) => { f.balik = !f.balik; f.dx = -f.dx; };

  function potongUlang(id, jumlah) {
    kerjakan('Memotong ulang…', async () => {
      const s = d.sumber.find((x) => x.id === id);
      if (!s) return;
      const p = potongTempur(await ambilPiksel(id), jumlah, format().kolom, barisMaks(d.jenis));
      if (!p.pose.length) return;
      terpilih = null;
      pasangPose(d, s, p);
      await berubah();
    });
  }

  // ---------- 3. Atur ----------
  function gambarAturan(semua, acuan) {
    const { kolom } = format();
    const frames = d.frame[d.baris];
    if (!frames.length) return aturan.replaceChildren();
    const judul = (k) => [String(k + 1), namaPose(d.jenis, d.baris, k)].filter(Boolean).join(' ');
    const kotak = (f, i) => el('button', {
      type: 'button', class: 'frame papan' + (f.id === terpilih ? ' aktif' : ''), 'aria-pressed': String(f.id === terpilih),
      'aria-label': `Frame ${i + 1}`,
      onclick: () => { terpilih = f.id === terpilih ? null : f.id; segar(); },
    }, kanvasSel(semua[i], d.sel), el('span', {}, String(i + 1)));
    const kosong = Array.from({ length: Math.max(0, kolom - frames.length) }, (_, i) => el('div', { class: 'frame kosong' }, judul(frames.length + i)));
    const i = frames.findIndex((f) => f.id === terpilih);
    const kisi = kolom === 4 ? 'kisi empat' : 'kisi';
    const tepi = semua.slice(0, kolom).flatMap((s, k) => (sentuhTepi(s, d.sel) ? [k + 1] : []));
    return aturan.replaceChildren(el('section', { class: 'panel bagian' },
      el('h2', {}, `Atur baris ${labelBaris(d.baris)}`),
      el('p', { class: 'ket' }, 'Ketuk satu frame untuk mengaturnya.'),
      el('div', { class: kisi }, frames.slice(0, kolom).map(kotak), kosong),
      frames.length > kolom ? [el('p', {}, 'Cadangan (tidak masuk lembar)'),
        el('div', { class: kisi }, frames.slice(kolom).map((f, k) => kotak(f, k + kolom)))] : '',
      tepi.length ? el('p', { class: 'peringatan' }, `Tubuh atau senjata menyentuh tepi sel di frame ${tepi.join(', ')}. Geser, atau kecilkan tinggi tubuh.`) : '',
      frames.length < kolom ? el('p', { class: 'peringatan' }, `Baris belum lengkap: ${frames.length} dari ${kolom} frame.`) : '',
      i < 0 ? '' : pengatur(frames, i, semua[i], acuan, judul)));
  }

  function pengatur(frames, i, rgba, acuan, judul) {
    const f = frames[i];
    const geser = (label, teks, dx, dy) => el('button', {
      type: 'button', 'aria-label': label, onclick: () => { f.dx += dx; f.dy += dy; berubah(); },
    }, teks);
    const kaki = titikKaki(d.sel);
    const besar = el('canvas', { width: d.sel, height: d.sel });
    const c = besar.getContext('2d');
    c.drawImage(kanvasSel(rgba, d.sel), 0, 0);
    if (acuan) {
      c.globalAlpha = 0.4;
      c.drawImage(kanvasSel(acuan, d.sel), 0, 0);
      c.globalAlpha = 1;
    }
    c.fillStyle = '#FF5A6EB0';
    c.fillRect(0, kaki.y + 1, d.sel, 1);
    c.fillRect(kaki.x, 0, 1, d.sel);
    return el('div', { class: 'banding' },
      el('h2', {}, `Frame ${judul(i)}`),
      el('div', { class: 'besar papan' }, besar),
      acuan ? el('p', { class: 'ket' }, i ? 'Frame pertama baris ini tampak tembus pandang.' : 'Frame pertama lembar tampak tembus pandang.') : '',
      frames.length > 1 ? el('label', {}, 'Tukar tempat dengan', el('select', {
        value: String(i),
        onchange: (e) => {
          const j = Number(e.target.value);
          [frames[i], frames[j]] = [frames[j], frames[i]];
          berubah();
        },
      }, frames.map((_, j) => el('option', { value: String(j) }, j === i ? 'Pilih frame' : `Frame ${j + 1}`)))) : '',
      el('p', {}, `Geser 1 px (sekarang ${f.dx}, ${f.dy})`),
      el('div', { class: 'geser' }, geser('Geser kiri', '←', -1, 0), geser('Geser kanan', '→', 1, 0),
        geser('Geser atas', '↑', 0, -1), geser('Geser bawah', '↓', 0, 1)),
      el('label', { class: 'centang' }, el('input', {
        type: 'checkbox', checked: f.udara, onchange: (e) => { f.udara = e.target.checked; berubah(); },
      }), 'Melompat / di udara'),
      f.udara && f.tanah === f.ukur.bawah
        ? el('p', { class: 'ket' }, 'Di gambar sumbernya, frame ini yang paling rendah di barisnya, jadi jaraknya dari tanah 0. Geser ke atas bila perlu.') : '',
      el('div', { class: 'aksi' },
        tombol('Balik kiri-kanan', () => { balikkan(f); berubah(); }),
        tombol('Kembalikan ke otomatis', () => { Object.assign(f, { balik: false, udara: false, dx: 0, dy: 0 }); berubah(); }),
        tombol('Buang frame ini', () => { d.frame[d.baris] = frames.filter((x) => x !== f); terpilih = null; berubah(); }, 'merah')));
  }

  // ---------- 4. Titik serang ----------
  function gambarTitik(semua) {
    const { serang } = format();
    if (!punyaTitik(d.jenis, d.baris) || !d.frame[d.baris].length) return serangan.replaceChildren();
    const s = semua[serang - 1];
    const t = d.titik[d.baris];
    const teks = t ? teksTitik(t) : '';
    const kotak = el('input', { type: 'text', readonly: true, value: teks, 'aria-label': 'Titik serang' });
    return serangan.replaceChildren(el('section', { class: 'panel bagian' },
      el('h2', {}, 'Titik serang'),
      s ? [
        el('p', { class: 'ket' }, `Ketuk tempat serangan mengenai lawan pada frame ${serang} (kena).`),
        el('div', {
          class: 'ketuk papan', role: 'button', 'aria-label': 'Ketuk titik serang',
          onclick: (e) => {
            const r = e.currentTarget.getBoundingClientRect();
            d.titik[d.baris] = { x: persenSel((e.clientX - r.left) / r.width), y: persenSel((e.clientY - r.top) / r.height) };
            berubah();
          },
        }, kanvasSel(s, d.sel), t ? el('i', { class: 'aktif', style: `left:${t.x}%;top:${t.y}%` }) : ''),
        t ? [kotak, tombol('Salin', async () => {
          try {
            await navigator.clipboard.writeText(teks);
            toast('Titik serang disalin.');
          } catch {
            kotak.select();
            toast('Tidak bisa menyalin otomatis. Tekan lama teks yang terpilih, lalu Salin.', { lama: 8000 });
          }
        }, 'lebar')] : el('p', {}, 'Belum ditandai.'),
      ] : el('p', {}, `Isi dulu frame ${serang} (kena).`)));
  }

  // ---------- 5. Simpan ----------
  function gambarSimpanan() {
    simpanan.replaceChildren(d.sumber.length ? el('section', { class: 'panel bagian' },
      el('h2', {}, 'Simpan'),
      barisPatokan(d) >= 0 ? tombol(`Simpan ${format().berkas.endsWith('.png') ? 'PNG' : 'WebP'}`, () => kerjakan('Membuat lembar…', simpan), 'utama lebar') : '',
      tombol('Kosongkan draf ini', kosongkan, 'merah lebar')) : '');
  }

  async function kosongkan() {
    const ya = await dialog('Kosongkan draf?', el('p', {}, 'Semua gambar, pengaturan, dan titik serang di draf ini dihapus. Draf lain tidak berubah.'),
      [{ label: 'Batal' }, { label: 'Kosongkan', nilai: true, kelas: 'merah' }]);
    if (!ya) return;
    kerjakan('Mengosongkan…', async () => {
      await simpanDraf(null, { buang: d.sumber.map((s) => s.id) }, kunci());
      await bukaDraf();
    });
  }

  async function simpan() {
    const f = format();
    const tipe = f.berkas.endsWith('.png') ? 'image/png' : 'image/webp';
    const semua = [];
    for (const r of d.frame.slice(0, d.n)) semua.push(await gambarFrame(r.slice(0, f.kolom)));
    const lembar = lembarTempur(semua, f.kolom, d.sel);
    const kanvas = el('canvas', { width: lembar.w, height: lembar.h });
    kanvas.getContext('2d').putImageData(new ImageData(lembar.rgba, lembar.w, lembar.h), 0, 0);
    const buat = (q) => new Promise((ok, gagal) => kanvas.toBlob((b) => (b?.type === tipe ? ok(b)
      : gagal(new Error(tipe === 'image/png' ? 'PNG gagal dibuat.' : 'Browser ini tidak bisa membuat WebP. Pakai Chrome.'))), tipe, q));
    const maks = f.kb * 1000;
    const blob = tipe === 'image/png' ? await buat() : await pasBatas(buat, maks);
    const berkas = namaTempur(d.jenis, d.id, kartu()?.appearances?.find((a) => a.key === d.appearance)?.skinNo, aturanGame(store.data).awalan);
    const { kosong, kurang, lengkap } = periksaBaris(d);
    const tepi = semua.flatMap((r, b) => r.flatMap((s, k) => (sentuhTepi(s, d.sel) ? [`baris ${b + 1} frame ${k + 1}`] : [])));
    const latar = d.sumber.some((s) => s.latar && d.frame.slice(0, d.n).some((r) => r.slice(0, f.kolom).some((x) => x.s === s.id)));
    const ingat = (teks) => el('p', { class: 'peringatan' }, teks);
    const url = URL.createObjectURL(blob);
    const ya = await dialog('Simpan lembar?', [
      el('img', { src: url, alt: 'Hasil lembar', class: 'lembar papan' }),
      el('p', {}, el('strong', {}, berkas)),
      el('p', {}, `${lembar.w}×${lembar.h} px, ${kb(blob.size)} KB dari batas ${f.kb} KB`),
      blob.size > maks ? ingat(tipe === 'image/png' ? `Lebih besar dari ${f.kb} KB.` : `Lebih besar dari ${f.kb} KB walau kualitas sudah diturunkan.`) : '',
      latar ? ingat('Ada gambar yang latarnya tidak transparan.') : '',
      kosong.length ? ingat('Baris yang masih kosong: ' + kosong.map(labelBaris).join(', ')) : '',
      kurang.length ? ingat('Baris belum lengkap: ' + kurang.map(([b, n]) => `${labelBaris(b)} (${n} dari ${f.kolom})`).join(', ')) : '',
      tepi.length ? ingat('Menyentuh tepi sel: ' + tepi.join(', ')) : '',
    ], [{ label: 'Batal' }, { label: 'Simpan ke HP', nilai: true, kelas: 'utama' }]);
    URL.revokeObjectURL(url);
    if (!ya) return;
    unduh(blob, berkas);
    toast('Lembar disimpan ke folder Download.');
    await tawarkanCatat(d.id, asetTempur(store.data, d.jenis, d.id, d.appearance, lengkap), berkas);
  }

  // ---------- Mulai ----------
  isi.append(el('p', { class: 'redup' }, 'Membuka draf…'));
  antre = antre.then(async () => {
    pilih ??= (await db.ambil(TERAKHIR))[0] ?? null;
    await bukaDraf();
    if (!isi.isConnected) return;
    isi.replaceChildren(potongan, aturan, pra.simpul, serangan, simpanan);
    await segar();
  }).catch((e) => {
    console.warn(e);
    kepala.replaceChildren(el('p', { class: 'panel bagian bahaya' }, 'Draf tidak bisa dibuka. Muat ulang halaman.'));
  });
}
