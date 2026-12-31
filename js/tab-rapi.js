// Layar "Rapikan dan rekam": ambil suara dari berkas atau mikrofon, potong, pudarkan, samakan keras,
// sambung ulang, lalu simpan ke HP sebagai .ogg. Lagu hanya diperiksa dan dicatat.
// Berkas dipilih HANYA lewat showOpenFilePicker: <input type=file> menutup Chrome di HP pemilik.
import { kosong, salin, JENIS_SUARA } from './model.js';
import { LAJU } from './efek.js';
import { keMono, tepiBunyi, olah, lajuBit, periksaBatas } from './rapi.js';
import { bacaSuara, buatBerkas, dengar, berhenti } from './audio.js';
import { batasSuara, namaBerkasRapi, namaSuara, pakaiBerkas, teksBatas } from './suara.js';
import { store, ubah } from './store.js';
import { aktif } from './game.js';
import { unduh } from './berkas.js';
import { el, tombol, layar, dialog, toast } from './ui.js';
import { ingat } from './tokoh.js';

const MAKS_BERKAS = 15_000_000; // lebih besar dari ini terlalu berat untuk dibuka di HP
const MAKS_REKAM = 60; // detik
const MAKS_OLAH = 300; // detik; lebih panjang dari ini terlalu berat untuk diolah di HP
const angka = (n, d = 2) => n.toFixed(d).replace('.', ',');
const kb = (n) => `${angka(n / 1000, 1)} KB`;

// idSuara: kebutuhan yang dikerjakan, atau kosong (bebas).
export function bukaRapi(idSuara, sesudah) {
  const cari = () => (store.data.sounds ?? []).find((s) => s.id === idSuara);
  let perekam;
  let tertutup = false;
  const halaman = layar('Rapikan dan rekam', {
    saatTutup: () => {
      tertutup = true;
      if (perekam?.state === 'recording') perekam.stop();
      berhenti();
      sesudah?.();
    },
  });

  let jenis = cari()?.jenis || 'efek';
  let sumber = null; // { sampel, nama, byte, rekaman }
  let atur;
  const batas = () => batasSuara(store.data, aktif.id)?.[jenis];
  const lagu = () => jenis === 'lagu';

  const ketBatas = el('p', { class: 'ket' });
  const status = el('p', { role: 'status' });
  const kerja = el('div');

  function tulisBatas() {
    const t = teksBatas(batasSuara(store.data, aktif.id), jenis);
    ketBatas.textContent = t ? `Batas berkas di game ini: ${t}.` : '';
  }

  function lapor(teks, kelas = '') {
    status.textContent = teks;
    status.className = kelas;
  }

  // ---------- Ambil suara ----------
  async function muat(blob, nama, rekaman) {
    berhenti();
    lapor('Membaca suara…');
    let sampel;
    try {
      if (blob.size > MAKS_BERKAS) throw new Error('besar');
      sampel = keMono(await bacaSuara(blob));
    } catch (e) {
      lapor(e.message === 'besar' ? `Berkas terlalu besar untuk dibuka di HP (${kb(blob.size)}).`
        : 'Berkas itu tidak terbaca sebagai suara.', 'bahaya');
      return;
    }
    if (tertutup) return;
    if (!lagu() && sampel.length > MAKS_OLAH * LAJU) {
      lapor(`Suara terlalu panjang untuk dirapikan (${angka(sampel.length / LAJU, 0)} detik, paling lama ${MAKS_OLAH}).`, 'bahaya');
      return;
    }
    sumber = { sampel, nama, byte: blob.size, rekaman };
    lapor('');
    aturAwal();
    gambar();
  }

  async function pilih() {
    if (!window.showOpenFilePicker) return lapor('Browser ini tidak bisa memilih berkas suara.', 'bahaya');
    let berkas;
    try {
      const [pegangan] = await window.showOpenFilePicker();
      berkas = await pegangan.getFile();
    } catch (e) {
      if (e.name !== 'AbortError') lapor(`Berkas tidak bisa dipilih: ${e.message}`, 'bahaya');
      return undefined;
    }
    return muat(berkas, berkas.name, false);
  }

  const tombolRekam = tombol('● Rekam', rekam, 'lebar');

  async function rekam() {
    if (perekam?.state === 'recording') { perekam.stop(); return; }
    berhenti();
    tombolRekam.disabled = true;
    let aliran;
    try {
      // Peredam bising dimatikan, supaya geraman dan seruan tidak ikut terhapus.
      aliran = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (tertutup) { aliran.getTracks().forEach((t) => t.stop()); return; }
      const ini = new MediaRecorder(aliran);
      const potongan = [];
      const jam = setTimeout(() => ini.state === 'recording' && ini.stop(), MAKS_REKAM * 1000);
      ini.ondataavailable = (e) => potongan.push(e.data);
      ini.onstop = () => {
        clearTimeout(jam);
        aliran.getTracks().forEach((t) => t.stop());
        tombolRekam.textContent = '● Rekam ulang';
        tombolRekam.className = 'lebar';
        if (!tertutup) muat(new Blob(potongan, { type: ini.mimeType }), 'rekaman', true);
      };
      ini.start();
      perekam = ini;
      tombolRekam.textContent = '■ Berhenti merekam';
      tombolRekam.className = 'merah lebar';
      lapor(`Merekam… paling lama ${MAKS_REKAM} detik.`);
    } catch (e) {
      aliran?.getTracks().forEach((t) => t.stop());
      lapor(e.name === 'NotAllowedError' ? 'Izin mikrofon ditolak. Izinkan mikrofon di pengaturan situs Chrome.'
        : `Tidak bisa merekam: ${e.message}`, 'bahaya');
    }
    tombolRekam.disabled = false;
  }

  function aturAwal() {
    const [awal, akhir] = sumber.rekaman ? tepiBunyi(sumber.sampel) : [0, sumber.sampel.length];
    const ulang = !!batas()?.ulang && !lagu();
    atur = { awal, akhir, masuk: 0, keluar: 0, samakan: true, sambung: ulang ? 1 : 0 };
  }

  const olahKini = () => olah(sumber.sampel, { ...atur, sasaranLufs: batas()?.lufs });

  // ---------- Lagu: periksa dan catat ----------
  function gambarLagu() {
    const detik = sumber.sampel.length / LAJU;
    const awas = periksaBatas(batas(), { byte: sumber.byte });
    const ekstensi = batas()?.ekstensi;
    if (ekstensi && !sumber.nama.toLowerCase().endsWith(`.${ekstensi}`)) awas.push(`Game ini meminta berkas .${ekstensi}.`);
    kerja.replaceChildren(el('div', { class: 'panel bagian' },
      el('p', {}, `${sumber.nama}: ${angka(sumber.byte / 1000000)} MB, ${angka(detik, 0)} detik.`),
      awas.map((a) => el('p', { class: 'bahaya' }, a)),
      el('p', { class: 'ket' }, 'Lagu tidak dipotong atau disimpan ulang di sini. Pakai berkas aslinya.'),
      el('div', { class: 'belah' },
        tombol('▶ Dengar', () => dengar(sumber.sampel, true), 'utama'),
        tombol('■ Berhenti', berhenti)),
      cari() ? tombol('Catat berkas ini ke kebutuhan', async () => {
        if (await catat(sumber.nama)) toast('Dicatat.');
      }, 'utama lebar') : ''));
  }

  // ---------- Rapikan ----------
  function gambar() {
    berhenti();
    tulisBatas();
    if (!sumber) return kerja.replaceChildren();
    if (lagu()) return gambarLagu();
    const n = sumber.sampel.length;
    const PALING_PENDEK = Math.min(n, LAJU / 20);

    const kanvas = el('canvas', { class: 'gelombang', width: 720, height: 200, 'aria-label': 'Gelombang suara, geser kedua garis untuk memotong' });
    const ringkas = el('p', { role: 'status' });
    const awas = el('div');
    const namaBerkas = el('input', {
      type: 'text', autocomplete: 'off', spellcheck: 'false',
      value: cari() ? namaBerkasRapi(cari()) : namaBerkasRapi(null, sumber.rekaman ? 'rekaman' : sumber.nama.replace(/\.[^.]*$/, '') + '_rapi'),
    });

    // Puncak per kolom, dihitung sekali.
    const tinggi = Array.from({ length: kanvas.width }, (_, x) => {
      let p = 0;
      for (let i = Math.floor((x * n) / kanvas.width); i < ((x + 1) * n) / kanvas.width; i++) p = Math.max(p, Math.abs(sumber.sampel[i]));
      return p;
    });
    const skala = tinggi.reduce((a, b) => Math.max(a, b), 0) || 1;

    function lukis() {
      const g = kanvas.getContext('2d');
      const { width: w, height: h } = kanvas;
      g.clearRect(0, 0, w, h);
      const xa = (atur.awal / n) * w;
      const xb = (atur.akhir / n) * w;
      tinggi.forEach((t, x) => {
        const y = Math.max(1, (t / skala) * (h - 8));
        g.fillStyle = x >= xa && x <= xb ? '#7FD4F5' : '#33516E';
        g.fillRect(x, (h - y) / 2, 1, y);
      });
      g.fillStyle = '#EAF6FF';
      for (const x of [xa, xb]) g.fillRect(Math.min(w - 4, Math.max(0, x - 2)), 0, 4, h);
    }

    function hitung() {
      const r = olahKini();
      const detik = r.sampel.length / LAJU;
      ringkas.textContent = [
        `Dipotong dari ${angka(atur.awal / LAJU)} sampai ${angka(atur.akhir / LAJU)} detik.`,
        `Hasil: ${angka(detik)} detik, kira-kira ${kb((detik * lajuBit(detik, batas()?.maksByte)) / 8)}.`,
        r.lufs === null ? '' : `Keras ${angka(r.lufs, 0)} LUFS.`,
      ].filter(Boolean).join(' ');
      const daftar = periksaBatas(batas(), { detik, byte: (detik * lajuBit(detik, batas()?.maksByte)) / 8 });
      if (r.kurangKeras) daftar.push('Tidak bisa sekeras sasaran tanpa pecah, karena ada bunyi puncak yang tajam.');
      awas.replaceChildren(...daftar.map((a) => el('p', { class: 'bahaya' }, a)));
      return r;
    }

    function setel(tepi, nilai) {
      berhenti();
      if (tepi === 'awal') atur.awal = Math.round(Math.max(0, Math.min(nilai, atur.akhir - PALING_PENDEK)));
      else atur.akhir = Math.round(Math.min(n, Math.max(nilai, atur.awal + PALING_PENDEK)));
      lukis();
    }

    let pegang = null;
    const diSini = (e) => {
      const r = kanvas.getBoundingClientRect();
      return ((e.clientX - r.left) / r.width) * n;
    };
    kanvas.addEventListener('pointerdown', (e) => {
      const i = diSini(e);
      pegang = Math.abs(i - atur.awal) <= Math.abs(i - atur.akhir) ? 'awal' : 'akhir';
      kanvas.setPointerCapture(e.pointerId);
      setel(pegang, i);
    });
    kanvas.addEventListener('pointermove', (e) => { if (pegang) setel(pegang, diSini(e)); });
    const lepas = () => { if (pegang) { pegang = null; hitung(); } };
    kanvas.addEventListener('pointerup', lepas);
    kanvas.addEventListener('pointercancel', lepas);

    const halus = (teks, tepi, arah) => tombol(teks, () => { setel(tepi, atur[tepi] + arah * (LAJU / 100)); hitung(); });

    function geser(label, kunci, maks) {
      const tulis = (v) => `${angka(v)} detik`;
      const nilai = el('span', { class: 'ket' }, tulis(atur[kunci]));
      return el('label', {}, `${label}: `, nilai, el('input', {
        type: 'range', min: kunci === 'sambung' ? 0.1 : 0, max: maks, step: 0.01, value: atur[kunci],
        oninput: (e) => { atur[kunci] = Number(e.target.value); nilai.textContent = tulis(atur[kunci]); },
        onchange: () => { berhenti(); hitung(); },
      }));
    }

    const centang = (label, nyala, saat) => {
      const kotak = el('input', { type: 'checkbox', onchange: (e) => saat(e.target.checked) });
      kotak.checked = nyala;
      return el('label', { class: 'centang' }, kotak, label);
    };

    async function simpanKeHp(e) {
      const t = e.currentTarget;
      t.disabled = true;
      berhenti();
      lapor('Membuat berkas…');
      try {
        const r = olahKini();
        const detik = r.sampel.length / LAJU;
        const nama = namaBerkasRapi(null, namaBerkas.value);
        const { blob, baik } = await buatBerkas(r.sampel, { bitrate: lajuBit(detik, batas()?.maksByte), ulang: atur.sambung > 0 });
        unduh(blob, nama);
        const daftar = periksaBatas(batas(), { detik, byte: blob.size });
        if (!baik) daftar.push('Browser ini tidak bisa membaca ulang berkasnya. Coba putar dulu sebelum dipakai.');
        lapor([`${nama}: ${kb(blob.size)}, ${angka(detik)} detik. Cek folder unduhan.`, ...daftar].join(' '), daftar.length ? 'bahaya' : 'hijau');
        if (cari()) await catat(nama);
      } catch (salah) {
        console.warn(salah);
        lapor(`Gagal membuat berkas: ${salah.message}`, 'bahaya');
      }
      t.disabled = false;
    }

    kerja.replaceChildren(
      el('div', { class: 'papan' }, kanvas),
      el('div', { class: 'geser rapat' }, halus('◀ awal', 'awal', -1), halus('awal ▶', 'awal', 1), halus('◀ akhir', 'akhir', -1), halus('akhir ▶', 'akhir', 1)),
      tombol('Buang hening di tepi', () => { [atur.awal, atur.akhir] = tepiBunyi(sumber.sampel); berhenti(); lukis(); hitung(); }, 'lebar'),
      centang('Samakan keras', atur.samakan, (v) => { atur.samakan = v; berhenti(); hitung(); }),
      centang('Sambung ulang (untuk suara yang diputar berulang)', atur.sambung > 0, (v) => { atur.sambung = v ? 1 : 0; gambar(); }),
      ...(atur.sambung > 0 ? [geser('Panjang sambungan', 'sambung', 3)] : [geser('Pudar masuk', 'masuk', 3), geser('Pudar keluar', 'keluar', 3)]),
      ringkas,
      awas,
      el('div', { class: 'belah' },
        tombol('▶ Dengar hasil', () => dengar(hitung().sampel, atur.sambung > 0), 'utama'),
        tombol('■ Berhenti', berhenti)),
      el('label', {}, 'Nama berkas', namaBerkas),
      tombol('Simpan ke HP (.ogg)', simpanKeHp, 'utama lebar'));
    lukis();
    return hitung();
  }

  // ---------- Catat ke kebutuhan ----------
  async function catat(berkas) {
    const s = cari();
    if (!s) return false;
    const { rekaman } = sumber;
    let gantiAsal = false;
    if (s.resep) {
      const ya = await dialog('Ganti bahan lama?', el('p', {}, 'Kebutuhan ini menyimpan resep efek buatan sendiri. Ganti dengan suara ini? Resepnya akan dihapus.'),
        [{ label: 'Biarkan' }, { label: 'Ganti', nilai: true, kelas: 'utama' }]);
      if (!ya) return false;
    }
    if (['judul', 'pembuat', 'lisensi', 'tautan'].some((k) => !kosong(s[k]))) {
      gantiAsal = !!await dialog('Hapus asal lama?', el('p', {}, rekaman
        ? 'Kebutuhan ini berisi asal dari luar. Ganti menjadi rekaman sendiri?'
        : 'Kebutuhan ini sudah berisi judul, pembuat, lisensi, atau tautan. Kosongkan karena berkasnya berbeda?'),
      [{ label: 'Biarkan' }, { label: rekaman ? 'Ganti' : 'Kosongkan', nilai: true }]);
    }
    const kini = cari();
    if (!kini) return false;
    const sebelum = salin(kini);
    ingat('suara:' + kini.id, () => {
      const i = store.data.sounds.findIndex((x) => x.id === sebelum.id);
      if (i >= 0) store.data.sounds[i] = salin(sebelum);
    });
    pakaiBerkas(kini, berkas, { rekaman, gantiAsal });
    ubah();
    return true;
  }

  halaman.isi.append(
    cari() ? el('p', {}, `Untuk: ${namaSuara(cari())} (${JENIS_SUARA[jenis]}).`)
      : el('label', {}, 'Jenis suara (menentukan batas)', el('select', {
        value: jenis,
        onchange: (e) => {
          jenis = e.target.value;
          if (atur) atur.sambung = batas()?.ulang && !lagu() ? 1 : 0;
          gambar();
        },
      }, Object.entries(JENIS_SUARA).map(([v, t]) => el('option', { value: v }, t)))),
    ketBatas,
    tombol('Pilih berkas dari HP', pilih, 'utama lebar'),
    jenis === 'lagu' && cari() ? '' : tombolRekam,
    status,
    kerja);
  tulisBatas();
}
