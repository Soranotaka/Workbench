// Lembar tempur, jurus, dan monster: potong kisi, satu skala untuk seluruh lembar, letak, dan pemeriksaan.
// Tanpa DOM supaya bisa diuji di Node. Aturan ukuran ada di format.js.
// Draf: { jenis, id, appearance, sel, n (jumlah baris), baris (yang dibuka), tinggi, tajam, bersihkan,
//         sumber: [...], frame: [[...], ...] per baris, titik: { nomor baris: { x, y } dalam persen sel } }
//   sumber: { id, mulai (baris pertama yang diisi), w, h, baris, kepala, luas, skala, latar, tepi, mini }
//   frame:  { id, s (id sumber), x0, x1, y0, y1, ukur, tanah (y garis tanah baris sumber), balik, udara, dx, dy }
import { FORMAT, KAKI, JURUS_MAKS, TINGGI_BAWAAN } from './format.js';
import { AMBANG, potongan, bagiKolom, bagiBaris, garisPotong, geserKeKosong, ukurPose, tengahDaftar, gambarSel } from './sprite.js';
import { daftarJurus, monsterBos } from './prompt.js';
import { BAWAAN_ATURAN, formatGame } from './aturan.js';

const PITA_PENDEK = 0.15; // tubuh tumbang jauh lebih pendek daripada berdiri, tetapi tetap satu baris
const POSE_KECIL = 0.02;

export const daftarMonster = (data) => data.objects.filter((o) => o.type === 'monster');
export const daftarPemilik = (data, jenis) => (FORMAT[jenis].pemilik === 'tokoh' ? data.characters : daftarMonster(data));
export const barisMaks = (jenis) => FORMAT[jenis].baris?.length ?? JURUS_MAKS;

// tinggiTokoh: tinggi tubuh pada sel 128, dari preset.
export function drafTempurBaru(jenis, kartu, appearance, tinggiTokoh, aturan = BAWAAN_ATURAN) {
  const f = formatGame(aturan, jenis);
  const sel = f.sel.length > 1 && monsterBos(kartu) ? f.sel[1] : f.sel[0];
  const jurus = f.pemilik === 'monster' ? daftarJurus(kartu).length : 0;
  return {
    jenis, id: kartu.id, appearance, sel,
    n: f.baris?.length ?? Math.min(JURUS_MAKS, Math.max(1, jurus)),
    baris: 0, tinggi: f.pemilik === 'tokoh' && tinggiTokoh ? Math.round((tinggiTokoh * sel) / 128) : Math.round(sel * TINGGI_BAWAAN), tajam: false, bersihkan: true,
    sumber: [], frame: Array.from({ length: barisMaks(jenis) }, () => []), titik: {},
  };
}

export const namaBaris = (jenis, b, kartu) => FORMAT[jenis].baris?.[b].nama
  ?? ((FORMAT[jenis].pemilik === 'monster' && daftarJurus(kartu ?? {})[b]) || `Jurus ${b + 1}`);
export const namaPose = (jenis, b, k) => FORMAT[jenis].baris?.[b].pose?.[k] ?? (k + 1 === FORMAT[jenis].serang && punyaTitik(jenis, b) ? 'Kena' : '');
export const punyaTitik = (jenis, b) => FORMAT[jenis].barisSerang?.includes(b) ?? true;

// ID monster di nama berkas selalu berawalan mon_ (atau awalan game ini). Nomor skin hanya untuk tokoh.
export function namaTempur(jenis, id, skin, awalan = BAWAAN_ATURAN.awalan) {
  const f = FORMAT[jenis];
  if (f.pemilik === 'tokoh') return f.berkas.replace('char_', awalan.tokoh).replace('{id}', `${id}${skin ? `_s${skin}` : ''}`);
  return f.berkas.replace('{id}', id.startsWith(awalan.monster) ? id : `${awalan.monster}${id}`);
}

// ---------- Memotong ----------
// Seperti potong() di sprite.js, untuk kisi penuh: baris pendek (tumbang) tidak digabung, dan baris yang posenya
// saling menempel memakai garis dari baris lain yang jelas. jumlah: pose tiap baris, 0 = ditebak, kosong = semua ditebak.
export function potongTempur(gambar, jumlah, kolom, maks) {
  const { w, h } = gambar;
  const { pita, padat } = bagiBaris(potongan(gambar), h, PITA_PENDEK);
  const daftar = jumlah ?? Array(Math.min(maks, Math.max(1, pita.length))).fill(0);
  const batas = garisPotong({ kelompok: pita, kolom: padat }, daftar.length);
  const pilah = daftar.map((_, b) => bagiKolom(potongan(gambar, 0, w, batas[b], batas[b + 1]), w));
  const contoh = pilah.find((p) => p.kelompok.length >= kolom);
  const garisContoh = contoh && garisPotong(contoh, kolom);
  const pose = [];
  const baris = daftar.map((minta, b) => {
    const [y0, y1] = [batas[b], batas[b + 1]];
    const ada = pilah[b].kelompok.length;
    const n = minta || (garisContoh ? kolom : Math.max(1, ada));
    const garis = garisContoh && ada < n && n === kolom
      ? garisContoh.map((x, i) => (i === 0 || i === kolom ? x : geserKeKosong(pilah[b].kolom, x, w / kolom / 4)))
      : garisPotong(pilah[b], n);
    const isi = [];
    garis.slice(1).forEach((x1, i) => {
      const ukur = ukurPose(gambar, garis[i], x1, y0, y1);
      if (ukur) isi.push({ b, x0: garis[i], x1, y0, y1, ukur: { ...ukur, tengah: tengahKaki(gambar, garis[i], x1, y0, y1, ukur) } });
    });
    pose.push(...isi);
    return { y0, y1, garis, jumlah: n };
  });
  const besar = pose.reduce((m, p) => Math.max(m, p.ukur.luas), 0);
  const ada = besar < w * h * 0.001 ? [] : pose.filter((p) => p.ukur.luas >= besar * POSE_KECIL);
  for (const p of ada) p.tanah = Math.max(...ada.filter((q) => q.b === p.b).map((q) => q.ukur.bawah));
  return {
    baris, pose: ada,
    kepala: ada.length ? tengahDaftar(ada.map((p) => p.ukur.kepala)) : 0,
    luas: ada.length ? tengahDaftar(ada.map((p) => p.ukur.luas)) : 0,
  };
}

// Titik kaki mendatar: tengah bagian terbawah tubuh.
function tengahKaki(gambar, x0, x1, y0, y1, ukur) {
  const batas = ukur.bawah - Math.max(1, (ukur.bawah - ukur.atas) * 0.08);
  let [a, b] = [Infinity, 0];
  for (const p of potongan(gambar, x0, x1, y0, y1)) for (const [y, i, j] of p.lari) {
    if (y >= batas) { a = Math.min(a, i); b = Math.max(b, j); }
  }
  return (a + b) / 2;
}

// Baris lembar pertama untuk gambar berisi n baris, supaya semuanya muat.
export const barisTujuan = (mulai, n, maks) => Math.max(0, Math.min(mulai, maks - n));

export const frameTempur = (s, { b, ...pose }) => ({ id: crypto.randomUUID(), s, ...pose, balik: false, udara: false, dx: 0, dy: 0 });

// Memasang hasil potong ke draf. Frame lama sumber ini diganti di tempatnya. Lembar jurus bertambah barisnya bila perlu.
export function pasangPose(d, sumber, hasil) {
  const tempat = d.frame.map((r) => r.findIndex((f) => f.s === sumber.id));
  d.frame = d.frame.map((r) => r.filter((f) => f.s !== sumber.id));
  const awal = barisTujuan(sumber.mulai, hasil.baris.length, barisMaks(d.jenis));
  hasil.baris.forEach((_, b) => {
    const isi = hasil.pose.filter((p) => p.b === b).map((p) => frameTempur(sumber.id, p));
    const r = d.frame[awal + b];
    r.splice(tempat[awal + b] < 0 ? r.length : tempat[awal + b], 0, ...isi);
  });
  d.n = Math.max(d.n, awal + hasil.baris.length);
  Object.assign(sumber, { baris: hasil.baris, kepala: hasil.kepala, luas: hasil.luas });
  return awal;
}

// Buang sumber yang tidak dipakai lagi. Hasil: id yang dibuang.
export function rapikanSumber(d) {
  const dipakai = new Set(d.frame.flat().map((f) => f.s));
  const buang = d.sumber.filter((s) => !dipakai.has(s.id)).map((s) => s.id);
  d.sumber = d.sumber.filter((s) => dipakai.has(s.id));
  return buang;
}

// ---------- Satu ukuran untuk seluruh lembar ----------
// Baris patokan: baris pertama yang berisi (siaga atau diam bila ada).
export const barisPatokan = (d) => d.frame.slice(0, d.n).findIndex((r) => r.length);

// Tiap gambar sumber punya satu skala untuk semua posenya. Antar gambar: tokoh memakai lebar kepala, monster memakai luas tubuh.
// Kepala yang tidak masuk akal (tubuh terbaring, senjata di atas kepala) dihitung dari luas tubuh.
// Lalu tinggi baris patokan menjadi d.tinggi px. s.skala mengoreksi satu gambar tanpa mengubah yang lain.
export function skalaLembar(d) {
  const b = barisPatokan(d);
  if (b < 0) return new Map();
  const acuan = d.frame[b].slice(0, FORMAT[d.jenis].kolom);
  const tokoh = FORMAT[d.jenis].pemilik === 'tokoh';
  const akar = (s) => Math.sqrt(s.luas);
  const banding = tengahDaftar(d.sumber.filter((s) => acuan.some((f) => f.s === s.id)).map((s) => s.kepala / akar(s)));
  const patokan = (s) => {
    const wajar = s.kepala / akar(s) / banding;
    return tokoh && wajar > 0.75 && wajar < 1.33 ? s.kepala : akar(s) * banding;
  };
  const relatif = new Map(d.sumber.map((s) => [s.id, 1 / patokan(s)]));
  const tinggi = tengahDaftar(acuan.map((f) => (f.ukur.bawah - f.ukur.atas) * relatif.get(f.s)));
  return new Map(d.sumber.map((s) => [s.id, (relatif.get(s.id) * d.tinggi * s.skala) / tinggi]));
}

// ---------- Menempatkan ----------
export const titikKaki = (sel) => ({ x: sel / 2, y: sel - sel * KAKI });

// Geseran supaya rentang a..b masuk ke dalam sel, sebisanya 1 px dari tepi. 0 bila sudah di dalam atau memang tidak muat.
function geserMasuk(a, b, sel) {
  if (b - a > sel) return 0;
  const tepi = Math.min(1, (sel - (b - a)) / 2);
  if (a < tepi) return Math.min(Math.ceil(tepi - a), sel - b);
  if (b > sel - tepi) return -Math.min(Math.ceil(b - sel + tepi), a);
  return 0;
}

// Satu sel. Frame di udara tetap berjarak dari tanah seperti di baris sumbernya.
// monster: dipusatkan menurut seluruh lebar tubuh, bukan titik kaki. Geseran manual ditambahkan sesudah geseran otomatis.
export function selTempur(gambar, f, skala, sel, tajam = false, monster = false) {
  const kaki = titikKaki(sel);
  const naik = f.udara ? Math.round((f.tanah - f.ukur.bawah) * skala) : 0;
  const tubuh = potongan(gambar, f.x0, f.x1, f.y0, f.y1);
  const kiri = Math.min(...tubuh.map((p) => p.x0));
  const kanan = Math.max(...tubuh.map((p) => p.x1));
  const tengah = monster && tubuh.length ? (kiri + kanan) / 2 : f.ukur.tengah;
  const [a, b] = [kiri, kanan].map((x) => kaki.x + (f.balik ? -1 : 1) * (x - tengah) * skala).sort((p, q) => p - q);
  const bawah = kaki.y + 1 - naik;
  const dx = tubuh.length ? geserMasuk(a, b, sel) : 0;
  const dy = geserMasuk(bawah - (f.ukur.bawah - f.ukur.atas) * skala, bawah, sel) - naik;
  return gambarSel(gambar, { ...f, ukur: { ...f.ukur, tengah }, skala: 1, dx: f.dx + dx, dy: f.dy + dy }, skala,
    { kepalaX: kaki.x, kakiY: kaki.y }, tajam, sel);
}

// ---------- Memeriksa ----------
export function sentuhTepi(rgba, sel) {
  const isi = (x, y) => rgba[(y * sel + x) * 4 + 3] >= AMBANG;
  for (let i = 0; i < sel; i++) if (isi(i, 0) || isi(i, sel - 1) || isi(0, i) || isi(sel - 1, i)) return true;
  return false;
}

// Isi tiap baris: { kosong: [nomor baris], kurang: [[nomor baris, jumlah frame]], lengkap: [nomor baris] }.
export function periksaBaris(d) {
  const hasil = { kosong: [], kurang: [], lengkap: [] };
  d.frame.slice(0, d.n).forEach((r, b) => {
    if (!r.length) hasil.kosong.push(b);
    else if (r.length < FORMAT[d.jenis].kolom) hasil.kurang.push([b, r.length]);
    else hasil.lengkap.push(b);
  });
  return hasil;
}

// ---------- Lembar ----------
// isi: daftar sel per baris. Yang kosong transparan.
export function lembarTempur(isi, kolom, sel) {
  const [w, h] = [kolom * sel, isi.length * sel];
  const rgba = new Uint8ClampedArray(w * h * 4);
  isi.forEach((r, b) => r.slice(0, kolom).forEach((s, k) => {
    for (let y = 0; y < sel; y++) rgba.set(s.subarray(y * sel * 4, (y + 1) * sel * 4), ((b * sel + y) * w + k * sel) * 4);
  }));
  return { rgba, w, h };
}

// ---------- Titik serang ----------
export const persenSel = (bagian) => Math.min(100, Math.max(0, Math.round(bagian * 1000) / 10));
export const teksTitik = ({ x, y }) => `x ${x}%, y ${y}%`;

// ---------- Aset ----------
// Aset yang diwakili lembar ini. lengkap: nomor baris yang penuh.
export function asetTempur(data, jenis, ownerId, appearance, lengkap) {
  if (!lengkap.length) return [];
  const { baris, aset: { kind, variant } } = FORMAT[jenis];
  const milik = data.assets.filter((a) => a.ownerId === ownerId && a.appearance === appearance && a.kind === kind);
  // Data yang mencatat lembar ini dengan nama varian lain.
  const lazim = Object.values(FORMAT).flatMap((f) => [f.aset.variant, ...(f.baris ?? []).flatMap((b) => b.varian ?? [])]);
  const lain = milik.filter((a) => !lazim.includes(a.variant) && !String(a.variant).startsWith('bebas_'));
  if (lain.length === 1 && !milik.some((a) => a.variant === variant)) return [{ appearance, kind, variant: lain[0].variant }];
  const varian = variant ? [variant] : lengkap.flatMap((b) => baris[b].varian);
  return varian.map((v) => ({ appearance, kind, variant: v }));
}
