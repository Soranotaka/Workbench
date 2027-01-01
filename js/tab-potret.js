// Tab Susun, mode Potret: gambar -> ketuk 4 titik -> geser, skala, bandingkan -> WebP 512×512.
import * as db from './db.js';
import {
  SISI, ACUAN, NAMA_TITIK, salahTitik, tempatkan, posisi, keKartu, dariKartu, warisi, acuanNormal,
  gambarPotret, kosongBawah, latarPadat, periksaPotret, namaPotret, pasBatas,
} from './potret.js';
import { bacaPotret } from './draf.js';
import { penempatanSah, nomorSkinSah } from './model.js';
import { aturanGame } from './aturan.js';
import { EKSPRESI } from './prompt.js';
import { pilihGambar, unduh } from './berkas.js';
import { store, ubah } from './store.js';
import { ingat, potret } from './tokoh.js';
import { tawarkanCatat } from './tab-aset.js';
import { el, tombol, dialog, toast } from './ui.js';

const LUP = 132;
// Simulasi tampilan di game, hanya di pratinjau: kotak dialog 68 px terbawah, potret memudar mulai 100 px dari bawah.
const DIALOG_Y = SISI - 68;
const PUDAR_Y = SISI - 100;
const nama = (k) => k.displayName || k.name || k.id;
const huruf = (t) => t[0].toUpperCase() + t.slice(1);
const opsi = (daftar) => daftar.map(([v, t]) => el('option', { value: v }, t));
const kunciNormal = (id, key) => `potret:${id}:${key}`; // gambar normal terakhir, hanya di HP ini

// Bertahan saat pindah tab, tidak disimpan. kerja: gambar yang sedang disusun.
const pilih = { id: '', key: '', ekspresi: 'normal' };
const lihat = { normal: true, garis: true, dialog: true };
let kerja = null; // { gambar, mini, latar, titik, langkah (null = selesai), tempat, otomatis, disimpan }

export const potretBelumDisimpan = () => !!kerja && !kerja.disimpan;

const kanvasDari = (rgba) => {
  const k = el('canvas', { width: SISI, height: SISI });
  k.getContext('2d').putImageData(new ImageData(rgba, SISI, SISI), 0, 0);
  return k;
};

export function tampilPotret(wadah) {
  const kepala = el('div');
  const isi = el('div');
  wadah.append(kepala, isi);

  const kartu = () => store.data.characters.find((c) => c.id === pilih.id);
  const penampilan = () => kartu()?.appearances?.find((a) => a.key === pilih.key);
  const normalKartu = () => {
    const p = penampilan()?.portraitNormal;
    return penempatanSah(p) ? p : null;
  };
  // Mengubah penampilan di kartu, dengan pembatal yang sama seperti di halaman kartu.
  function ubahPenampilan(fungsi) {
    ingat(pilih.id, potret(pilih.id));
    fungsi(penampilan());
    ubah();
  }

  function gambar() {
    const { characters } = store.data;
    if (!kartu()) { Object.assign(pilih, { id: characters[0].id, key: '', ekspresi: 'normal' }); kerja = null; }
    if (!penampilan()) { Object.assign(pilih, { key: kartu().appearances?.[0]?.key ?? '', ekspresi: 'normal' }); kerja = null; }
    gambarKepala();
    if (!kerja) isi.replaceChildren();
    else if (kerja.langkah !== null) gambarKetuk();
    else gambarPratinjau();
  }

  // ---------- Pilihan ----------
  async function ganti(perubahan) {
    if (kerja && !kerja.disimpan) {
      const ya = await dialog('Tinggalkan gambar ini?', el('p', {}, 'Potret yang sedang disusun belum disimpan.'),
        [{ label: 'Batal' }, { label: 'Tinggalkan', nilai: true, kelas: 'merah' }]);
      if (!ya) return gambar();
    }
    kerja = null;
    Object.assign(pilih, perubahan);
    return gambar();
  }

  function gambarKepala() {
    const c = kartu();
    const p = penampilan();
    const pilihan = (label, nilai, daftar, saat) => el('label', {}, label,
      el('select', { value: nilai, onchange: (e) => saat(e.target.value) }, opsi(daftar)));
    const tokoh = pilihan('Tokoh', pilih.id, store.data.characters.map((x) => [x.id, `${nama(x)} (${x.id})`]),
      (id) => ganti({ id, key: '', ekspresi: 'normal' }));
    if (!p) {
      kepala.replaceChildren(tokoh, el('p', { class: 'ingat' }, 'Tokoh ini belum punya penampilan. Tambahkan dulu di tab Tokoh.'));
      return;
    }
    const berkas = el('p', { class: 'ket' });
    const isiNama = () => { berkas.textContent = 'Nama berkas: ' + namaPotret(pilih.id, pilih.ekspresi, penampilan().skinNo); };
    isiNama();
    const salah = el('span', { class: 'ket bahaya' });
    const butuhNormal = pilih.ekspresi !== 'normal' && !normalKartu();
    kepala.replaceChildren(
      tokoh,
      pilihan('Penampilan', pilih.key, c.appearances.map((a) => [a.key, `${a.name || 'Tanpa nama'} (${a.key})`]),
        (key) => ganti({ key, ekspresi: 'normal' })),
      el('div', { class: 'dua' },
        pilihan('Ekspresi', pilih.ekspresi, Object.keys(EKSPRESI).map((k) => [k, huruf(k)]), (ekspresi) => ganti({ ekspresi })),
        el('label', {}, 'Nomor skin', el('input', {
          value: String(p.skinNo ?? ''), inputmode: 'numeric', autocomplete: 'off', placeholder: 'Kosong',
          onchange: (e) => {
            const teks = e.target.value.trim();
            const n = teks === '' ? null : /^\d+$/.test(teks) ? Number(teks) : NaN;
            salah.textContent = n === null || nomorSkinSah(n) ? '' : 'Isi angka mulai 1. Belum disimpan.';
            if (salah.textContent || n === (penampilan().skinNo ?? null)) return;
            ubahPenampilan((a) => { if (n === null) delete a.skinNo; else a.skinNo = n; });
            isiNama();
          },
        }), salah)),
      berkas,
      ...(butuhNormal
        ? [el('p', { class: 'ingat' }, 'Mulai dari normal dulu. Ekspresi lain mengikuti penempatannya.'),
          tombol('Buat normal', () => ganti({ ekspresi: 'normal' }), 'utama lebar')]
        : [tombol(kerja ? 'Pilih gambar lain' : `Pilih gambar ${pilih.ekspresi}`, () => pilihGambar(buka), kerja ? 'lebar' : 'utama lebar')]),
    );
  }

  async function buka(berkas) {
    const tujuan = JSON.stringify(pilih);
    isi.replaceChildren(el('p', { class: 'ingat', role: 'status' }, 'Membuka gambar…'));
    let baca;
    try {
      baca = await bacaPotret(berkas);
    } catch (e) {
      console.warn(e);
      toast(`"${berkas.name}" tidak bisa dibuka.`, { lama: 8000 });
      return gambar();
    }
    if (tujuan !== JSON.stringify(pilih)) return undefined;
    kerja = { ...baca, latar: latarPadat(baca.gambar), titik: [null, null, null, null], langkah: 0, tempat: null, otomatis: null, disimpan: false };
    const normal = normalKartu();
    const sama = pilih.ekspresi !== 'normal' && normal && warisi(normal, kerja.gambar);
    if (sama) pakai(sama);
    return gambar();
  }

  function pakai({ titik, tempat }) {
    Object.assign(kerja, { titik, tempat: { ...tempat }, otomatis: { ...tempat }, langkah: null, disimpan: false });
  }

  // ---------- Ketuk 4 titik ----------
  function gambarKetuk() {
    const k = kerja;
    const { w, h } = k.gambar;
    const langkahGeser = Math.max(1, Math.round(w / SISI));
    const tanda = NAMA_TITIK.map(() => el('i'));
    const bidang = el('div', {
      class: 'ketuk papan', style: `aspect-ratio:${w}/${h}`,
      onclick: (e) => {
        const r = bidang.getBoundingClientRect();
        taruh(((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h);
        alat.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      },
    }, el('img', { src: k.mini, alt: 'Gambar sumber' }), tanda);
    const judul = el('h2');
    const alat = el('div', { class: 'alat-titik' });
    const lup = el('canvas', { width: LUP * 2, height: LUP * 2, class: 'lup papan', 'aria-label': 'Pembesar' });

    function taruh(x, y) {
      k.titik[k.langkah] = [Math.min(w, Math.max(0, x)), Math.min(h, Math.max(0, y))];
      segar();
    }
    function lukisLup([x, y]) {
      const n = Math.max(24, Math.round(w / 10)); // sisi bagian yang dibesarkan
      const [x0, y0] = [Math.floor(x - n / 2), Math.floor(y - n / 2)];
      const potongan = new ImageData(n, n);
      for (let v = Math.max(0, -y0); v < Math.min(n, h - y0); v++) {
        const [a, b] = [Math.max(0, x0), Math.min(w, x0 + n)];
        if (a < b) potongan.data.set(k.gambar.rgba.subarray(((y0 + v) * w + a) * 4, ((y0 + v) * w + b) * 4), (v * n + a - x0) * 4);
      }
      const kecil = el('canvas', { width: n, height: n });
      kecil.getContext('2d').putImageData(potongan, 0, 0);
      const c = lup.getContext('2d');
      const s = lup.width / n;
      c.clearRect(0, 0, lup.width, lup.height);
      c.drawImage(kecil, 0, 0, lup.width, lup.height);
      const [px, py] = [(x - x0) * s, (y - y0) * s];
      for (const [warna, tebal] of [['#000', 5], ['#FF5A6E', 2]]) {
        c.fillStyle = warna;
        c.fillRect(0, py - tebal / 2, lup.width, tebal);
        c.fillRect(px - tebal / 2, 0, tebal, lup.height);
      }
    }
    function segar() {
      const t = k.titik[k.langkah];
      judul.textContent = `Ketuk ${NAMA_TITIK[k.langkah]} (${k.langkah + 1} dari 4)`;
      tanda.forEach((e, i) => {
        const p = k.titik[i];
        e.hidden = !p;
        e.className = i === k.langkah ? 'aktif' : '';
        if (p) e.style.cssText = `left:${(p[0] / w) * 100}%;top:${(p[1] / h) * 100}%`;
      });
      const geser = (label, teks, dx, dy) => el('button', {
        type: 'button', 'aria-label': label, disabled: !t, onclick: () => taruh(t[0] + dx * langkahGeser, t[1] + dy * langkahGeser),
      }, teks);
      if (t) lukisLup(t);
      const akhir = k.langkah === 3;
      const normal = normalKartu();
      alat.replaceChildren(
        t ? el('div', { class: 'baris-lup' }, lup, el('div', { class: 'geser' },
          geser('Geser kiri', '←', -1, 0), geser('Geser kanan', '→', 1, 0), geser('Geser atas', '↑', 0, -1), geser('Geser bawah', '↓', 0, 1)))
          : el('p', { class: 'ket' }, k.langkah < 2 ? 'Ketuk tepat di tengah bola matanya. Kiri dan kanan menurut layar.' : 'Kira-kira dulu, lalu geser halus.'),
        el('div', { class: 'aksi' },
          k.langkah ? tombol('Titik sebelumnya', () => { k.langkah--; segar(); }) : '',
          el('button', { type: 'button', class: 'utama', disabled: !t, onclick: lanjut }, akhir ? 'Selesai' : 'Titik berikutnya')),
      );
      if (!k.langkah && pilih.ekspresi === 'normal' && normal && warisi(normal, k.gambar)) {
        alat.append(tombol('Pakai penempatan yang tersimpan', () => { pakai(dariKartu(normal)); gambar(); }, 'lebar'));
      }
      function lanjut() {
        if (!akhir) { k.langkah++; return segar(); }
        const salah = salahTitik(k.titik);
        if (salah) return toast(salah, { lama: 8000 });
        const acuan = pilih.ekspresi === 'normal' || !normal ? ACUAN : acuanNormal(normal);
        pakai({ titik: k.titik, tempat: tempatkan(k.titik, acuan) });
        gambar();
        return scrollTo(0, 0);
      }
    }
    isi.replaceChildren(el('section', { class: 'panel bagian' }, judul, bidang, alat));
    segar();
  }

  // ---------- Pratinjau ----------
  // Gambar normal hanya dipakai bila berasal dari penempatan yang sekarang ada di kartu.
  async function muatNormal() {
    const normal = normalKartu();
    if (pilih.ekspresi === 'normal' || !normal) return null;
    try {
      const [n] = await db.ambil(kunciNormal(pilih.id, pilih.key));
      return n && n.cap === JSON.stringify(normal) ? await createImageBitmap(n.blob) : null;
    } catch (e) {
      console.warn(e);
      return null;
    }
  }

  function gambarPratinjau() {
    const k = kerja;
    const lain = pilih.ekspresi !== 'normal';
    const kanvas = el('canvas', { width: SISI, height: SISI, class: 'lembar papan', 'aria-label': 'Pratinjau potret' });
    const angka = el('p', { class: 'ket' });
    const peringatan = el('div');
    const catatan = el('p', { class: 'ket' });
    let hasil;
    let rgba;
    let normal = null;

    const daftarPeringatan = () => periksaPotret({
      letak: posisi(k.titik, k.tempat), bawah: kosongBawah(rgba), latar: k.latar,
      normal: lain && normalKartu() ? acuanNormal(normalKartu()) : null,
    });
    function lukis() {
      const c = kanvas.getContext('2d');
      c.clearRect(0, 0, SISI, SISI);
      c.drawImage(hasil, 0, 0);
      if (normal && lihat.normal) {
        c.globalAlpha = 0.5;
        c.drawImage(normal, 0, 0);
        c.globalAlpha = 1;
      }
      if (lihat.dialog) {
        const pudar = c.createLinearGradient(0, PUDAR_Y, 0, SISI);
        pudar.addColorStop(0, '#0000');
        pudar.addColorStop(1, '#000');
        c.globalCompositeOperation = 'destination-out';
        c.fillStyle = pudar;
        c.fillRect(0, PUDAR_Y, SISI, SISI - PUDAR_Y);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#081A30F2';
        c.fillRect(0, DIALOG_Y, SISI, SISI - DIALOG_Y);
        c.strokeStyle = '#8CD6F5';
        c.lineWidth = 2;
        c.strokeRect(1, DIALOG_Y + 1, SISI - 2, SISI - DIALOG_Y - 2);
        c.fillStyle = '#EAF6FF';
        c.font = '22px system-ui, sans-serif';
        c.fillText('Kotak dialog', 28, DIALOG_Y + 42);
      }
      if (lihat.garis) {
        c.fillStyle = '#FF5A6E';
        c.fillRect(0, ACUAN.y - 1, SISI, 2);
        c.fillRect(ACUAN.x - 1, 0, 2, SISI);
      }
    }
    function hitung() {
      rgba = gambarPotret(k.gambar, k.tempat);
      hasil = kanvasDari(rgba);
      const p = posisi(k.titik, k.tempat);
      angka.textContent = `Garis mata y ${Math.round(p.y)} · tengah x ${Math.round(p.x)} · tinggi kepala ${Math.round(p.kepala)} px · bawah kosong ${kosongBawah(rgba)} px`;
      peringatan.replaceChildren(...daftarPeringatan().map((t) => el('p', { class: 'peringatan' }, t)));
      lukis();
    }
    const centang = (label, kunci) => el('label', { class: 'centang' }, el('input', {
      type: 'checkbox', checked: lihat[kunci], onchange: (e) => { lihat[kunci] = e.target.checked; lukis(); },
    }), label);
    const geser = (label, teks, dx, dy) => el('button', {
      type: 'button', 'aria-label': label, onclick: () => { k.tempat.x += dx; k.tempat.y += dy; k.disimpan = false; hitung(); },
    }, teks);
    const centangNormal = centang('Normal tembus pandang di atasnya', 'normal');
    centangNormal.hidden = true;

    isi.replaceChildren(el('section', { class: 'panel bagian' },
      el('h2', {}, `Pratinjau ${pilih.ekspresi}`),
      kanvas, angka, peringatan,
      centangNormal, catatan, centang('Garis mata dan tengah wajah', 'garis'), centang('Contoh kotak dialog dan pudar bawah', 'dialog'),
      el('p', {}, 'Geser 1 px'),
      el('div', { class: 'geser' }, geser('Geser kiri', '←', -1, 0), geser('Geser kanan', '→', 1, 0),
        geser('Geser atas', '↑', 0, -1), geser('Geser bawah', '↓', 0, 1)),
      el('div', { class: 'aksi' },
        tombol('Ketuk ulang', () => { Object.assign(k, { langkah: 0, titik: k.titik.map((t) => [...t]), disimpan: false }); gambar(); }),
        tombol('Kembalikan ke otomatis', () => { k.tempat = { ...k.otomatis }; k.disimpan = false; hitung(); })),
      tombol('Simpan WebP', () => simpan().catch((e) => {
        console.warn(e);
        toast('Gagal: ' + (e.message || 'coba lagi.'), { lama: 8000 });
      }), 'utama lebar')));
    hitung();
    if (lain) {
      muatNormal().then((n) => {
        normal = n;
        centangNormal.hidden = !n;
        catatan.textContent = n ? '' : 'Gambar normal tidak ada di HP ini, jadi tidak bisa dibandingkan. Simpan ulang normal bila perlu.';
        lukis();
      });
    }

    // ---------- Simpan ----------
    async function simpan() {
      const kartuNormal = lain ? null : keKartu(k.gambar, k.titik, k.tempat);
      const batasKb = aturanGame(store.data).kb.potret;
      const blob = await pasBatas((q) => new Promise((ok, gagal) => hasil.toBlob((b) => (b?.type === 'image/webp' ? ok(b)
        : gagal(new Error('Browser ini tidak bisa membuat WebP. Pakai Chrome.'))), 'image/webp', q)), batasKb * 1000);
      const berkas = namaPotret(pilih.id, pilih.ekspresi, penampilan().skinNo);
      const url = URL.createObjectURL(blob);
      const ya = await dialog('Simpan potret?', [
        el('img', { src: url, alt: 'Hasil WebP', class: 'lembar papan' }),
        el('p', {}, el('strong', {}, berkas)),
        el('p', {}, `${SISI}×${SISI} px, ${(blob.size / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} KB`),
        blob.size > batasKb * 1000 ? el('p', { class: 'peringatan' }, `Lebih besar dari ${batasKb} KB walau kualitas sudah diturunkan.`) : '',
        daftarPeringatan().map((t) => el('p', { class: 'peringatan' }, t)),
      ], [{ label: 'Batal' }, { label: 'Simpan ke HP', nilai: true, kelas: 'utama' }]);
      URL.revokeObjectURL(url);
      if (!ya) return;
      unduh(blob, berkas);
      k.disimpan = true;
      toast('Potret disimpan ke folder Download.');
      if (kartuNormal && penampilan()) {
        const cap = JSON.stringify(kartuNormal);
        if (cap !== JSON.stringify(normalKartu())) ubahPenampilan((a) => { a.portraitNormal = kartuNormal; });
        await db.tulisLepas({ [kunciNormal(pilih.id, pilih.key)]: { cap, blob } });
      }
      await tawarkanCatat(pilih.id, [{ appearance: pilih.key, kind: 'portrait', variant: pilih.ekspresi }], berkas);
    }
  }

  gambar();
}
