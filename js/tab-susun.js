// Tab Susun, mode Lembar jalan: gambar berisi beberapa pose -> potong, samakan, atur, pratinjau -> lembar jalan PNG.
import { SEL, BARIS, POSE_MAKS, BARIS_MAKS, angkaPreset, potong, periksaFrame, skalaSet, cerminkan, gambarSel, buatLembar, namaLembar } from './sprite.js';
import { drafBaru, muatDraf, simpanDraf, ambilPiksel, bacaSumber } from './draf.js';
import { buatPratinjau } from './pratinjau.js';
import { ARAH, walkBawaan } from './prompt.js';
import { cariPreset } from './preset.js';
import { pilihGambar, unduh } from './berkas.js';
import { store } from './store.js';
import { tampilPotret } from './tab-potret.js';
import { tawarkanCatat } from './tab-aset.js';
import { asetLembar } from './aset.js';
import { el, tombol, dialog, toast } from './ui.js';

const nama = (k) => k.displayName || k.name || k.id;
const frameBawaan = (id) => (walkBawaan(id) === 'jalan6' ? 6 : 4);
const opsi = (daftar) => daftar.map(([v, t]) => el('option', { value: v }, t));
const frameBaru = (s, p) => ({ id: crypto.randomUUID(), s, ...p, balik: false, dx: 0, dy: 0, skala: 1 });
const batasi = (v) => Math.min(2, Math.max(0.5, Math.round(v * 100) / 100));
const persen = (v) => `${Math.round(v * 100)}%`;
const angkaSampai = (n) => opsi(Array.from({ length: n }, (_, k) => [String(k + 1), String(k + 1)]));
// Draf lama hanya mengenal satu baris.
const barisSumber = (s) => s.baris ?? [{ y0: 0, y1: s.h, garis: s.garis, jumlah: s.jumlah }];
const adaIsi = (d) => d.sumber.length > 0;

function kanvasSel(rgba) {
  const k = el('canvas', { width: SEL, height: SEL });
  k.getContext('2d').putImageData(new ImageData(rgba, SEL, SEL), 0, 0);
  return k;
}

let d = null; // draf aktif
let terpilih = null; // id frame yang sedang diatur
let sibuk = '';
let antre = Promise.resolve();
const sel = new Map(); // hasil gambar tiap frame

let mode = 'jalan'; // jalan | potret

export function tampilSusun(wadah) {
  const isi = el('div');
  const pilihan = el('div', { class: 'belah' });
  const gambar = () => {
    pilihan.replaceChildren(...[['jalan', 'Lembar jalan'], ['potret', 'Potret']].map(([v, t]) => el('button', {
      type: 'button', class: v === mode ? 'utama' : '', 'aria-pressed': String(v === mode),
      onclick: () => { if (v !== mode) { mode = v; gambar(); } },
    }, t)));
    const baru = el('div'); // wadah baru, supaya sisa pekerjaan mode sebelumnya tidak ikut tampil
    isi.replaceChildren(baru);
    (mode === 'potret' ? tampilPotret : tampilJalan)(baru);
  };
  wadah.append(el('h1', {}, 'Susun'));
  if (!store.data.characters.length) {
    wadah.append(el('p', { class: 'panel bagian' }, 'Belum ada kartu tokoh. Buat dulu di tab Tokoh.'));
    return;
  }
  wadah.append(pilihan, isi);
  gambar();
}

function tampilJalan(wadah) {
  const kepala = el('div');
  const isi = el('div');
  wadah.append(kepala, isi);
  const potongan = el('div');
  const aturan = el('div');
  const simpanan = el('div');
  const pra = buatPratinjau();
  let giliran = 0;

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

  const simpan = (tambahan) => simpanDraf(d, tambahan).catch((e) => {
    console.warn(e);
    toast('Draf gagal disimpan. Memori HP mungkin penuh.', { lama: 8000 });
  });

  // Sesudah tiap perubahan: buang sumber yang tidak dipakai lagi, simpan, gambar ulang.
  function berubah(baru) {
    const dipakai = new Set(BARIS.flatMap((a) => d.frame[a].map((f) => f.s)));
    const buang = d.sumber.filter((s) => !dipakai.has(s.id)).map((s) => s.id);
    d.sumber = d.sumber.filter((s) => dipakai.has(s.id));
    simpan({ baru, buang });
    return segar();
  }

  const angka = () => angkaPreset(cariPreset(store.data, d.n === 6 ? 'jalan6' : 'jalan4'));
  const dicerminkan = (arah) => arah === 'kiri' && d.cermin;
  const asal = (arah) => d.frame[dicerminkan(arah) ? 'kanan' : arah].slice(0, d.n);

  // ---------- Menggambar sel ----------
  async function gambarFrame(frames, arah) {
    const a = angka();
    const skala = skalaSet(asal(arah), d.sumber, a.tinggi);
    const hasil = [];
    for (const f of frames) {
      const k = JSON.stringify([f.id, f.x0, f.balik, f.dx, f.dy, f.skala, skala.get(f.s), a, d.tajam, !!d.bersihkan]);
      if (!sel.has(k)) {
        const px = await ambilPiksel(f.s, d.bersihkan);
        if (sel.size > 200) sel.clear();
        sel.set(k, gambarSel(px, f, skala.get(f.s), a, d.tajam));
      }
      hasil.push(sel.get(k));
    }
    return hasil;
  }
  const selArah = (arah) => gambarFrame(dicerminkan(arah) ? asal(arah).map(cerminkan) : asal(arah), arah);

  async function segar() {
    const ini = ++giliran;
    const arah = d.arah;
    let semua;
    let tampil;
    try {
      semua = dicerminkan(arah) ? [] : await gambarFrame(d.frame[arah], arah);
      tampil = await selArah(arah);
    } catch (e) {
      if (!e.hilang) {
        console.warn(e);
        toast('Gambar tidak bisa ditampilkan. Muat ulang halaman.', { lama: 8000 });
        return undefined;
      }
      for (const a of BARIS) d.frame[a] = d.frame[a].filter((f) => f.s !== e.hilang);
      toast('Satu gambar draf hilang, jadi frame-nya dilepas.', { lama: 8000 });
      return berubah();
    }
    if (ini !== giliran || !isi.isConnected) return undefined;
    gambarKepala();
    gambarPotongan();
    gambarAturan(semua);
    gambarSimpanan();
    pra.isi(tampil.map(kanvasSel), arah, angka().kakiY);
    pra.simpul.hidden = !tampil.length;
    return undefined;
  }

  // ---------- 1 & 2. Pilihan dan gambar ----------
  function gambarKepala() {
    const { characters } = store.data;
    const kartu = characters.find((c) => c.id === d.id);
    const daftar = characters.map((c) => [c.id, `${nama(c)} (${c.id})`]);
    if (!kartu) daftar.unshift([d.id, `${d.id} (kartu tidak ada)`]);

    const gantiDraf = async (id, appearance) => {
      if (adaIsi(d)) {
        const ya = await dialog('Ganti dan kosongkan draf?',
          el('p', {}, 'Draf yang sedang disusun akan dihapus. Simpan PNG dulu bila masih perlu.'),
          [{ label: 'Batal' }, { label: 'Ganti', nilai: true, kelas: 'merah' }]);
        if (!ya) return gambarKepala();
      }
      const buang = d.sumber.map((s) => s.id);
      const c = characters.find((x) => x.id === id);
      d = { ...drafBaru(id, appearance ?? c?.appearances?.[0]?.key ?? '', id === d.id ? d.n : frameBawaan(id)), tajam: d.tajam, bersihkan: d.bersihkan ?? true };
      terpilih = null;
      sel.clear();
      simpan({ buang });
      return segar();
    };
    const pilihan = (label, nilai, isiPilihan, saat) => el('label', {}, label,
      el('select', { value: nilai, disabled: !!sibuk, onchange: (e) => saat(e.target.value) }, opsi(isiPilihan)));
    const centang = (label, kunci) => el('label', { class: 'centang' }, el('input', {
      type: 'checkbox', checked: d[kunci], disabled: !!sibuk,
      onchange: (e) => { d[kunci] = e.target.checked; terpilih = null; berubah(); },
    }), label);

    const jumlah = (a) => `${Math.min(d.n, asal(a).length)}/${d.n}${dicerminkan(a) && asal(a).length ? ', dari kanan' : ''}`;
    kepala.replaceChildren(
      pilihan('Tokoh', d.id, daftar, (v) => gantiDraf(v)),
      kartu?.appearances?.length ? pilihan('Penampilan', d.appearance,
        kartu.appearances.map((a) => [a.key, `${a.name || 'Tanpa nama'} (${a.key})`]), (v) => gantiDraf(d.id, v)) : '',
      el('div', { class: 'dua' },
        pilihan('Jumlah frame', String(d.n), [['4', '4 frame'], ['6', '6 frame']], (v) => { d.n = Number(v); berubah(); }),
        pilihan('Arah', d.arah, BARIS.map((a) => [a, `${ARAH[a]} (${jumlah(a)})`]), (v) => { d.arah = v; terpilih = null; berubah(); })),
      centang('Kiri = kanan dibalik', 'cermin'),
      dicerminkan(d.arah)
        ? el('p', { class: 'ingat' }, 'Arah kiri dibuat otomatis dari arah kanan. Matikan centang di atas bila ingin mengisinya sendiri.')
        : tombol(`Pilih gambar untuk arah ${ARAH[d.arah].toUpperCase()}`, () => {
          const [draf, arah] = [d, d.arah];
          pilihGambar((berkas) => tambah(draf, arah, berkas), true);
        }, 'utama lebar'),
      sibuk ? el('p', { class: 'ingat', role: 'status' }, sibuk) : '',
    );
    for (const b of kepala.querySelectorAll('button')) b.disabled = !!sibuk;
  }

  const buatSumber = (b, arah, p, ganti = false) => ({
    id: b.id, arah, w: b.gambar.w, h: b.gambar.h, baris: p.baris, kepala: p.kepala, skala: 1,
    latar: b.hasil.latar, tepi: b.hasil.tepi, ganti, mini: b.mini,
  });

  async function bacaAman(berkas) {
    try {
      return await bacaSumber(berkas);
    } catch (e) {
      console.warn(e);
      toast(`"${berkas.name}" tidak bisa dibuka.`, { lama: 8000 });
      return null;
    }
  }

  function tambah(draf, arah, daftar) {
    daftar.forEach((berkas, i) => kerjakan(`Memproses gambar ${i + 1} dari ${daftar.length}…`, async () => {
      if (d !== draf) return;
      const b = await bacaAman(berkas);
      if (!b || d !== draf) return;
      const p = potong(b.gambar, null, b.hasil);
      if (!p.pose.length) {
        toast(`Tidak ada tokoh yang terlihat di "${berkas.name}".`, { lama: 8000 });
        return;
      }
      d.sumber.push(buatSumber(b, arah, p));
      d.frame[arah].push(...p.pose.map((x) => frameBaru(b.id, x)));
      await berubah({ [b.id]: b.blob });
    }));
  }

  // ---------- 3 & 4. Potong dan samakan ----------
  const peringatan = (s) => [
    s.latar ? el('p', { class: 'peringatan' }, 'Latar gambar tidak transparan. Hasil potongan dan ukuran bisa salah.') : '',
    s.tepi ? el('p', { class: 'peringatan' }, 'Tokoh terpotong di tepi gambar.') : '',
  ];
  const gambarMini = (s) => el('div', { class: 'mini papan' }, el('img', { src: s.mini, alt: 'Gambar sumber' }),
    barisSumber(s).map((b, i) => [
      i ? el('i', { class: 'datar', style: `top:${(b.y0 / s.h) * 100}%` }) : '',
      b.garis.slice(1, -1).map((x) => el('i', {
        style: `left:${(x / s.w) * 100}%;top:${(b.y0 / s.h) * 100}%;height:${((b.y1 - b.y0) / s.h) * 100}%`,
      })),
    ]));

  // Jumlah baris dan jumlah pose tiap baris. saat(daftar) menerima daftar baru, 0 berarti ditebak.
  const pengaturPotong = (baris, saat) => {
    const jumlah = baris.map((b) => b.jumlah);
    return [
      el('label', {}, 'Jumlah baris di gambar ini', el('select', {
        value: String(jumlah.length), onchange: (e) => saat(Array(Number(e.target.value)).fill(0)),
      }, angkaSampai(BARIS_MAKS))),
      el('div', { class: jumlah.length > 1 ? 'dua' : '' }, jumlah.map((n, i) => el('label', {},
        jumlah.length > 1 ? `Pose di baris ${i + 1}` : 'Jumlah pose di gambar ini', el('select', {
          value: String(n), onchange: (e) => saat(jumlah.map((v, j) => (j === i ? Number(e.target.value) : v))),
        }, angkaSampai(POSE_MAKS))))),
    ];
  };

  const pengaturSkala = (label, o) => {
    const ubahSkala = (v) => { o.skala = batasi(v); berubah(); };
    return el('div', { class: 'skala' },
      el('span', {}, `${label}: ${persen(o.skala)}`),
      tombol('−', () => ubahSkala(o.skala - 0.01)),
      tombol('+', () => ubahSkala(o.skala + 0.01)));
  };

  function gambarPotongan() {
    const sumber = d.sumber.filter((s) => s.arah === d.arah);
    if (dicerminkan(d.arah) || !sumber.length) return potongan.replaceChildren();
    potongan.replaceChildren(el('section', { class: 'panel bagian' },
      el('h2', {}, 'Potong dan samakan'),
      sumber.map((s, i) => el('div', { class: 'banding' },
        el('p', {}, el('strong', {}, `Gambar ${i + 1}`), s.ganti ? ' (pengganti satu frame)' : ''),
        gambarMini(s), peringatan(s),
        s.ganti ? '' : pengaturPotong(barisSumber(s), (jumlah) => potongUlang(s.id, jumlah)),
        sumber.length > 1 ? pengaturSkala('Ukuran gambar ini', s) : '',
        el('div', { class: 'aksi' },
          s.skala !== 1 ? tombol('Ukuran otomatis', () => { s.skala = 1; berubah(); }) : '',
          tombol('Buang gambar ini', () => {
            d.frame[s.arah] = d.frame[s.arah].filter((f) => f.s !== s.id);
            berubah();
          })))),
      el('p', { class: 'ket' }, 'Mengubah jumlah baris atau pose memotong ulang gambar itu dari awal. Ukuran disamakan otomatis dari lebar kepala.'
        + (sumber.length > 1 ? ' Bila satu gambar tampak lebih besar atau kecil, atur "Ukuran gambar ini".' : '')),
      el('label', {}, 'Cara mengecilkan', el('select', {
        value: d.tajam ? 'tajam' : 'halus', onchange: (e) => { d.tajam = e.target.value === 'tajam'; berubah(); },
      }, opsi([['halus', 'Halus'], ['tajam', 'Tajam']]))),
      el('label', { class: 'centang' }, el('input', {
        type: 'checkbox', checked: !!d.bersihkan, onchange: (e) => { d.bersihkan = e.target.checked; berubah(); },
      }), 'Bersihkan bintik lepas dan pinggiran putih')));
  }

  function potongUlang(id, jumlah) {
    kerjakan('Memotong ulang…', async () => {
      const s = d.sumber.find((x) => x.id === id);
      if (!s) return;
      const p = potong(await ambilPiksel(id), jumlah);
      const frames = d.frame[s.arah];
      const di = frames.findIndex((f) => f.s === id);
      if (di < 0) return;
      const sisa = frames.filter((f) => f.s !== id);
      sisa.splice(di, 0, ...p.pose.map((x) => frameBaru(id, x)));
      d.frame[s.arah] = sisa;
      delete s.jumlah;
      delete s.garis;
      Object.assign(s, { baris: p.baris, kepala: p.kepala });
      await berubah();
    });
  }

  // ---------- 5. Atur ----------
  function gambarAturan(semua) {
    const frames = d.frame[d.arah];
    if (dicerminkan(d.arah) || !frames.length) return aturan.replaceChildren();
    const kotak = (f, i) => el('button', {
      type: 'button', class: 'frame papan' + (f.id === terpilih ? ' aktif' : ''), 'aria-pressed': String(f.id === terpilih),
      'aria-label': `Frame ${i + 1}`,
      onclick: () => { terpilih = f.id === terpilih ? null : f.id; segar(); },
    }, kanvasSel(semua[i]), el('span', {}, String(i + 1)));
    const kosong = Array.from({ length: Math.max(0, d.n - frames.length) }, (_, i) => el('div', { class: 'frame kosong' }, `${frames.length + i + 1} kosong`));
    const i = frames.findIndex((f) => f.id === terpilih);
    aturan.replaceChildren(el('section', { class: 'panel bagian' },
      el('h2', {}, 'Atur frame'),
      el('p', { class: 'ket' }, 'Ketuk satu frame untuk mengaturnya.'),
      el('div', { class: 'kisi' }, frames.slice(0, d.n).map(kotak), kosong),
      frames.length > d.n ? [el('p', {}, 'Cadangan (tidak masuk lembar)'),
        el('div', { class: 'kisi' }, frames.slice(d.n).map((f, k) => kotak(f, k + d.n)))] : '',
      peringatanFrame(semua.slice(0, d.n)),
      i < 0 ? '' : pengatur(frames, i, semua[i]),
      pemindah()));
  }

  function peringatanFrame(tampil) {
    const { mirip, tinggi } = periksaFrame(tampil);
    return [
      ...mirip.map(([a, b]) => el('p', { class: 'peringatan' }, `Frame ${a + 1} dan frame ${b + 1} hampir sama.`)),
      tinggi ? el('p', { class: 'peringatan' }, `Tinggi frame berbeda ${tinggi.beda} px: `
        + tinggi.daftar.map((t, k) => `frame ${k + 1} = ${t}`).join(', ') + '.') : '',
    ];
  }

  // Semua frame arah ini dipindah sekaligus, hanya ke arah yang kosong.
  function pemindah() {
    const tujuan = BARIS.filter((a) => a !== d.arah && !dicerminkan(a) && !d.frame[a].length);
    if (!tujuan.length) return '';
    return el('label', {}, 'Pindahkan frame ke arah lain', el('select', {
      value: '',
      onchange: (e) => {
        const ke = e.target.value;
        const dari = d.arah;
        d.frame[ke] = d.frame[dari];
        d.frame[dari] = [];
        for (const s of d.sumber) if (s.arah === dari) s.arah = ke;
        d.arah = ke;
        terpilih = null;
        toast(`Frame dipindah ke arah ${ARAH[ke].toUpperCase()}.`);
        berubah();
      },
    }, opsi([['', `Sekarang: ${ARAH[d.arah]}`], ...tujuan.map((a) => [a, `Pindah ke ${ARAH[a]}`])])));
  }

  function pengatur(frames, i, rgba) {
    const f = frames[i];
    const a = angka();
    const geser = (dx, dy) => () => { f.dx += dx; f.dy += dy; berubah(); };
    const arahGeser = (label, teks, dx, dy) => el('button', { type: 'button', 'aria-label': label, onclick: geser(dx, dy) }, teks);
    const besar = kanvasSel(rgba);
    const c = besar.getContext('2d');
    c.fillStyle = '#FF5A6EB0';
    c.fillRect(0, a.kakiY + 1, SEL, 1);
    c.fillRect(a.kepalaX, 0, 1, SEL);
    return el('div', { class: 'banding' },
      el('h2', {}, `Frame ${i + 1}`),
      el('div', { class: 'besar papan' }, besar),
      el('label', {}, 'Tukar tempat dengan', el('select', {
        value: String(i),
        onchange: (e) => {
          const j = Number(e.target.value);
          [frames[i], frames[j]] = [frames[j], frames[i]];
          berubah();
        },
      }, frames.map((_, j) => el('option', { value: String(j) }, j === i ? 'Pilih frame' : `Frame ${j + 1}`)))),
      el('p', {}, `Geser 1 px (sekarang ${f.dx}, ${f.dy})`),
      el('div', { class: 'geser' }, arahGeser('Geser kiri', '←', -1, 0), arahGeser('Geser kanan', '→', 1, 0),
        arahGeser('Geser atas', '↑', 0, -1), arahGeser('Geser bawah', '↓', 0, 1)),
      pengaturSkala('Ukuran frame ini', f),
      el('div', { class: 'aksi' },
        tombol('Balik kiri-kanan', () => { f.balik = !f.balik; f.dx = -f.dx; berubah(); }),
        tombol('Kembalikan ke otomatis', () => { Object.assign(f, { balik: false, dx: 0, dy: 0, skala: 1 }); berubah(); }),
        tombol('Ganti frame ini', () => {
          const [draf, arah] = [d, d.arah];
          pilihGambar((berkas) => gantiFrame(draf, arah, f.id, berkas));
        }),
        tombol('Buang frame ini', () => { d.frame[d.arah] = frames.filter((x) => x !== f); terpilih = null; berubah(); }, 'merah')));
  }

  function gantiFrame(draf, arah, idFrame, berkas) {
    kerjakan('Memproses gambar pengganti…', async () => {
      if (d !== draf) return;
      const b = await bacaAman(berkas);
      if (!b) return;
      const pilih = await pilihPose(b);
      const i = d.frame[arah].findIndex((f) => f.id === idFrame);
      if (!pilih || d !== draf || i < 0) return;
      const baru = frameBaru(b.id, pilih.pose);
      d.sumber.push(buatSumber(b, arah, pilih.p, true));
      d.frame[arah][i] = baru;
      terpilih = baru.id;
      await berubah({ [b.id]: b.blob });
    });
  }

  // Gambar pengganti boleh berisi beberapa pose: pilih satu.
  async function pilihPose(b) {
    let p = potong(b.gambar, null, b.hasil);
    if (p.pose.length === 1) return { p, pose: p.pose[0] };
    let nomor = 0;
    const wadahPose = el('div');
    const tampilkan = () => {
      wadahPose.replaceChildren(
        gambarMini({ mini: b.mini, baris: p.baris, w: b.gambar.w, h: b.gambar.h }),
        pengaturPotong(p.baris, (jumlah) => { p = potong(b.gambar, jumlah, b.hasil); nomor = 0; tampilkan(); }),
        p.pose.length ? el('label', {}, 'Pose yang dipakai', el('select', {
          value: String(nomor), onchange: (e) => { nomor = Number(e.target.value); },
        }, opsi(p.pose.map((_, i) => [String(i), `Pose ${i + 1}`])))) : el('p', { class: 'bahaya' }, 'Tidak ada tokoh yang terlihat.'));
    };
    tampilkan();
    const ya = await dialog('Pilih pose pengganti', wadahPose, [{ label: 'Batal' }, { label: 'Pakai', nilai: true, kelas: 'utama', cek: () => p.pose.length > 0 }]);
    return ya ? { p, pose: p.pose[nomor] } : null;
  }

  // ---------- 7. Simpan ----------
  function gambarSimpanan() {
    simpanan.replaceChildren(BARIS.some((a) => asal(a).length) ? el('section', { class: 'panel bagian' },
      el('h2', {}, 'Simpan'),
      d.n === 4 ? el('label', { class: 'centang' }, el('input', {
        type: 'checkbox', checked: d.bentukGame, onchange: (e) => { d.bentukGame = e.target.checked; berubah(); },
      }), 'Bentuk game (512×640)') : '',
      tombol('Simpan PNG', () => kerjakan('Membuat lembar…', simpanPng), 'utama lebar')) : '');
  }

  async function simpanPng() {
    const game = d.n === 4 && d.bentukGame;
    const semua = {};
    for (const a of BARIS) semua[a] = await selArah(a);
    const lembar = buatLembar(semua, d.n, game);
    const kanvas = el('canvas', { width: lembar.w, height: lembar.h, class: 'lembar papan' });
    kanvas.getContext('2d').putImageData(new ImageData(lembar.rgba, lembar.w, lembar.h), 0, 0);
    const blob = await new Promise((ok, gagal) => kanvas.toBlob((b) => (b ? ok(b) : gagal(new Error('PNG gagal dibuat.'))), 'image/png'));
    const berkas = namaLembar(d.id, d.n, game);
    const kosong = BARIS.filter((a) => !semua[a].length).map((a) => ARAH[a]);
    const kurang = BARIS.filter((a) => semua[a].length && semua[a].length < d.n).map((a) => `${ARAH[a]} (${semua[a].length} dari ${d.n})`);
    const ya = await dialog('Simpan lembar?', [
      kanvas,
      el('p', {}, el('strong', {}, berkas)),
      el('p', {}, `${lembar.w}×${lembar.h} px, ${(blob.size / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} KB`),
      kosong.length ? el('p', { class: 'peringatan' }, 'Arah yang masih kosong: ' + kosong.join(', ')) : '',
      kurang.length ? el('p', { class: 'peringatan' }, 'Frame belum lengkap: ' + kurang.join(', ')) : '',
      game ? el('p', { class: 'peringatan' }, 'Baris 5 (tempur) kosong.') : '',
    ], [{ label: 'Batal' }, { label: 'Simpan ke HP', nilai: true, kelas: 'utama' }]);
    if (!ya) return;
    unduh(blob, berkas);
    toast('Lembar disimpan ke folder Download.');
    const lengkap = BARIS.filter((a) => semua[a].length >= d.n);
    if (lengkap.length) await tawarkanCatat(d.id, asetLembar(store.data, d.id, d.appearance || 'p1', lengkap, BARIS.filter(dicerminkan)), berkas);
  }

  // ---------- Mulai ----------
  isi.append(el('p', { class: 'redup' }, 'Membuka draf…'));
  antre = antre.then(async () => {
    const lama = await muatDraf();
    const c = store.data.characters;
    // Draf kosong milik tokoh yang sudah tidak ada diganti tokoh pertama.
    d = lama && (adaIsi(lama) || c.some((x) => x.id === lama.id)) ? lama
      : drafBaru(c[0].id, c[0].appearances?.[0]?.key ?? '', frameBawaan(c[0].id));
    if (!isi.isConnected) return;
    isi.replaceChildren(potongan, aturan, pra.simpul, simpanan);
    await segar();
  }).catch((e) => {
    console.warn(e);
    kepala.replaceChildren(el('p', { class: 'panel bagian bahaya' }, 'Draf tidak bisa dibuka. Muat ulang halaman.'));
  });
}
