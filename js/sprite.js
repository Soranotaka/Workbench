// Potong, ukur, dan tempatkan pose ke lembar sprite. Tanpa DOM supaya bisa diuji di Node.
// "gambar" selalu { rgba, w, h }. Batas kanan dan bawah selalu eksklusif.
export const SEL = 128;
export const BARIS = ['bawah', 'kiri', 'kanan', 'atas'];
export const ANGKA = { tinggi: 96, kepalaX: 64, kakiY: 120 };
export const POSE_MAKS = 6;
const AMBANG = 40; // alpha di bawah ini dianggap transparan
const BINTIK = 0.02; // potongan lepas di bawah 2% potongan terbesar diabaikan

// Angka dari teks preset, misalnya "setara 96 px", "kepala di x 64", "kaki di y 120".
export function angkaPreset(preset) {
  const teks = `${preset?.gaya ?? ''} ${preset?.teknis ?? ''}`;
  const ambil = (pola, bawaan, min, maks) => {
    const v = Number(teks.match(pola)?.[1]);
    return v >= min && v <= maks ? v : bawaan;
  };
  return {
    tinggi: ambil(/setara\s+(\d+)\s*px/i, ANGKA.tinggi, 16, SEL),
    kepalaX: ambil(/kepala di x\s*(\d+)/i, ANGKA.kepalaX, 1, SEL - 1),
    kakiY: ambil(/kaki di y\s*(\d+)/i, ANGKA.kakiY, 16, SEL - 1),
  };
}

const tengahDaftar = (daftar) => {
  const a = [...daftar].sort((x, y) => x - y);
  const i = a.length >> 1;
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2;
};

// Potongan-potongan yang bersambung, tanpa bintik lepas. Tiap potongan menyimpan "lari" [y, awal, akhir].
function potongan({ rgba, w, h }, x0 = 0, x1 = w) {
  const lari = [];
  const induk = [];
  const akar = (i) => {
    while (induk[i] !== i) i = induk[i] = induk[induk[i]];
    return i;
  };
  let atas = 0; // lari baris sebelumnya: [atas, awalBaris)
  for (let y = 0; y < h; y++) {
    const awalBaris = lari.length;
    let j = atas;
    for (let x = x0; x < x1; x++) {
      if (rgba[(y * w + x) * 4 + 3] < AMBANG) continue;
      const a = x;
      while (x < x1 && rgba[(y * w + x) * 4 + 3] >= AMBANG) x++;
      const i = lari.push([y, a, x]) - 1;
      induk.push(i);
      while (j < awalBaris && lari[j][2] < a) j++;
      for (let k = j; k < awalBaris && lari[k][1] <= x; k++) induk[akar(k)] = akar(i);
    }
    atas = awalBaris;
  }
  const peta = new Map();
  lari.forEach((l, i) => {
    const r = akar(i);
    let p = peta.get(r);
    if (!p) peta.set(r, p = { luas: 0, x0: Infinity, x1: 0, y0: l[0], y1: 0, lari: [] });
    p.luas += l[2] - l[1];
    p.x0 = Math.min(p.x0, l[1]);
    p.x1 = Math.max(p.x1, l[2]);
    p.y1 = l[0] + 1;
    p.lari.push(l);
  });
  const semua = [...peta.values()];
  const terbesar = semua.reduce((m, p) => Math.max(m, p.luas), 0);
  return semua.filter((p) => p.luas >= terbesar * BINTIK);
}

// ---------- Memotong ----------
export function analisis(gambar) {
  const { rgba, w, h } = gambar;
  const isi = potongan(gambar);
  let padat = 0;
  const cek = (x, y) => { if (rgba[(y * w + x) * 4 + 3] >= AMBANG) padat++; };
  for (let x = 0; x < w; x++) { cek(x, 0); cek(x, h - 1); }
  for (let y = 0; y < h; y++) { cek(0, y); cek(w - 1, y); }
  const latar = padat > w + h; // lebih dari separuh pinggir gambar berisi
  const tepi = !latar && isi.some((p) => p.x0 === 0 || p.y0 === 0 || p.x1 === w || p.y1 === h);

  // Pose = kelompok potongan yang dipisah celah transparan mendatar.
  let kelompok = [];
  for (const p of isi.sort((a, b) => a.x0 - b.x0)) {
    const k = kelompok.at(-1);
    if (k && p.x0 < k.x1) {
      k.x1 = Math.max(k.x1, p.x1);
      k.luas += p.luas;
    } else kelompok.push({ x0: p.x0, x1: p.x1, luas: p.luas });
  }
  // Bagian kecil yang terpisah (misalnya ujung syal) ikut pose terdekat.
  const besar = kelompok.reduce((m, k) => Math.max(m, k.luas), 0);
  for (let i; kelompok.length > 1 && (i = kelompok.findIndex((k) => k.luas < besar * 0.15)) >= 0;) {
    const kiri = i > 0 ? kelompok[i].x0 - kelompok[i - 1].x1 : Infinity;
    const kanan = i < kelompok.length - 1 ? kelompok[i + 1].x0 - kelompok[i].x1 : Infinity;
    kelompok = gabungDua(kelompok, kiri <= kanan ? i - 1 : i);
  }
  const kolom = new Uint32Array(w);
  for (const p of isi) for (const [, a, b] of p.lari) for (let x = a; x < b; x++) kolom[x]++;

  let tebakan = kelompok.length;
  if (tebakan === 1) {
    const tinggi = Math.max(...isi.map((p) => p.y1)) - Math.min(...isi.map((p) => p.y0));
    tebakan = Math.min(3, Math.max(1, Math.round((kelompok[0].x1 - kelompok[0].x0) / tinggi / 0.55)));
  }
  return { latar, tepi, kelompok, kolom, tebakan: Math.min(POSE_MAKS, tebakan) };
}

function gabungDua(kelompok, i) {
  const [a, b] = [kelompok[i], kelompok[i + 1]];
  return [...kelompok.slice(0, i), { x0: a.x0, x1: b.x1, luas: a.luas + b.luas }, ...kelompok.slice(i + 2)];
}

// Garis potong untuk n pose: [0, ..., w].
export function garisPotong({ kelompok, kolom }, n) {
  const w = kolom.length;
  let k = kelompok;
  if (n <= k.length) {
    while (k.length > n) {
      let kecil = 0;
      for (let i = 1; i < k.length - 1; i++) if (k[i + 1].x0 - k[i].x1 < k[kecil + 1].x0 - k[kecil].x1) kecil = i;
      k = gabungDua(k, kecil);
    }
    return [0, ...k.slice(1).map((g, i) => Math.round((k[i].x1 + g.x0) / 2)), w];
  }
  // Pose menempel: bagi rata, lalu geser tiap garis ke kolom yang paling kosong di dekatnya.
  const awal = k[0]?.x0 ?? 0;
  const lebar = ((k.at(-1)?.x1 ?? w) - awal) / n;
  const garis = [0];
  for (let i = 1; i < n; i++) {
    const ideal = Math.round(awal + lebar * i);
    let pilih = ideal;
    for (let d = 1; d <= lebar / 4; d++) {
      for (const x of [ideal - d, ideal + d]) if (kolom[x] < kolom[pilih]) pilih = x;
    }
    garis.push(pilih);
  }
  return [...garis, w];
}

// Memotong gambar menjadi n pose terukur. Potongan tanpa tokoh dilewati.
export function potong(gambar, n, hasilAnalisis = analisis(gambar)) {
  const garis = garisPotong(hasilAnalisis, n);
  const pose = garis.slice(1).map((x1, i) => ({ x0: garis[i], x1, ukur: ukurPose(gambar, garis[i], x1) })).filter((p) => p.ukur);
  const besar = pose.reduce((m, p) => Math.max(m, p.ukur.luas), 0);
  if (besar < gambar.w * gambar.h * 0.001) return { garis, pose: [], kepala: 0 };
  const ada = pose.filter((p) => p.ukur.luas >= besar * 0.1);
  return { garis, pose: ada, kepala: tengahDaftar(ada.map((p) => p.ukur.kepala)) };
}

// ---------- Mengukur ----------
// Hasil: { luas, atas, bawah, kepala (lebar kepala), tengah (x tengah kepala) }.
export function ukurPose(gambar, x0 = 0, x1 = gambar.w) {
  const isi = potongan(gambar, x0, x1);
  if (!isi.length) return null;
  const atas = Math.min(...isi.map((p) => p.y0));
  const bawah = Math.max(...isi.map((p) => p.y1));
  const tinggi = bawah - atas;

  // Ruas terpanjang tiap baris. Lubang kecil dianggap terisi.
  const perBaris = Array.from({ length: tinggi }, () => []);
  for (const p of isi) for (const l of p.lari) perBaris[l[0] - atas].push(l);
  const lubang = tinggi * 0.02;
  const ruas = perBaris.map((baris) => {
    let terbaik = [0, 0];
    let kini = null;
    for (const [, a, b] of baris.sort((p, q) => p[1] - q[1])) {
      if (kini && a - kini[1] <= lubang) kini[1] = b;
      else kini = [a, b];
      if (kini[1] - kini[0] > terbaik[1] - terbaik[0]) terbaik = [...kini];
    }
    return terbaik;
  });
  const mentah = ruas.map(([a, b]) => b - a);
  const jendela = Math.max(1, Math.round(tinggi * 0.01));
  const lebar = mentah.map((_, y) => tengahDaftar(mentah.slice(Math.max(0, y - jendela), y + jendela + 1)));

  // Leher = penyempitan pertama di bawah kepala, lalu melebar lagi ke bahu.
  // Bila tidak ada (misalnya rambut panjang), pakai seperempat atas.
  let leher = 0;
  let akhir = Math.max(1, Math.round(tinggi * 0.25));
  let maks = 0;
  for (let y = 0; y < tinggi * 0.6; y++) {
    if (leher && lebar[y] >= lebar[leher] * 1.15) {
      akhir = leher;
      break;
    }
    if (y >= tinggi * 0.1 && maks >= tinggi * 0.1 && lebar[y] <= maks * 0.8 && (!leher || lebar[y] < lebar[leher])) leher = y;
    maks = Math.max(maks, lebar[y]);
  }

  // Persentil 75, bukan yang terlebar, supaya rambut mencuat tidak ikut menentukan.
  const kepala = [...lebar.slice(0, akhir)].sort((a, b) => a - b)[Math.floor((akhir - 1) * 0.75)] || 1;
  const pas = ruas.slice(0, akhir).filter(([a, b]) => b - a >= kepala * 0.75 && b - a <= kepala * 1.15);
  const pakai = pas.length ? pas : [ruas.reduce((m, r) => (r[1] - r[0] > m[1] - m[0] ? r : m))];
  const tengah = pakai.reduce((t, [a, b]) => t + (a + b) / 2, 0) / pakai.length;
  return { luas: isi.reduce((t, p) => t + p.luas, 0), atas, bawah, kepala, tengah };
}

// ---------- Menyamakan ----------
// Satu skala per gambar sumber: lebar kepala disamakan, lalu yang tertinggi menjadi "tinggi" px.
// frames: [{ s, ukur }], sumber: [{ id, kepala, skala }]. Hasil: Map id sumber -> skala.
export function skalaSet(frames, sumber, tinggi = ANGKA.tinggi) {
  const relatif = new Map(sumber.map((s) => [s.id, s.skala / s.kepala]));
  const maks = frames.reduce((m, f) => Math.max(m, (f.ukur.bawah - f.ukur.atas) * relatif.get(f.s)), 0);
  return new Map([...relatif].map(([id, r]) => [id, maks ? (r * tinggi) / maks : 1]));
}

export const cerminkan = (f) => ({ ...f, balik: !f.balik, dx: -f.dx });

// ---------- Menempatkan ----------
// Satu sel 128×128. Piksel terbawah tokoh jatuh di baris kakiY, tengah kepala di kepalaX.
export function gambarSel({ rgba, w, h }, f, skalaSumber, angka = ANGKA, tajam = false) {
  const hasil = new Uint8ClampedArray(SEL * SEL * 4);
  const s = skalaSumber * f.skala;
  const arah = f.balik ? -1 : 1;
  const keX = (x) => f.ukur.tengah + (arah * (x - angka.kepalaX - f.dx)) / s;
  const keY = (y) => f.ukur.bawah + (y - angka.kakiY - 1 - f.dy) / s;

  if (tajam) {
    for (let y = 0; y < SEL; y++) {
      const sy = Math.floor(keY(y + 0.5));
      if (sy < 0 || sy >= h) continue;
      for (let x = 0; x < SEL; x++) {
        const sx = Math.floor(keX(x + 0.5));
        if (sx < f.x0 || sx >= f.x1) continue;
        const i = (sy * w + sx) * 4;
        hasil.set(rgba.subarray(i, i + 4), (y * SEL + x) * 4);
      }
    }
    return hasil;
  }

  // Rata-rata luas, ditimbang alpha supaya pinggiran tidak menggelap.
  const bobot = (a, b, min, maks) => {
    const [p, q] = a < b ? [a, b] : [b, a];
    const isi = [];
    for (let i = Math.max(min, Math.floor(p)); i < Math.min(maks, Math.ceil(q)); i++) {
      isi.push([i, (Math.min(q, i + 1) - Math.max(p, i)) * s]);
    }
    return isi;
  };
  const kolom = Array.from({ length: SEL }, (_, x) => bobot(keX(x), keX(x + 1), f.x0, f.x1));
  for (let y = 0; y < SEL; y++) {
    const baris = bobot(keY(y), keY(y + 1), 0, h);
    if (!baris.length) continue;
    for (let x = 0; x < SEL; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const [sy, by] of baris) {
        for (const [sx, bx] of kolom[x]) {
          const i = (sy * w + sx) * 4;
          const t = rgba[i + 3] * by * bx;
          r += rgba[i] * t;
          g += rgba[i + 1] * t;
          b += rgba[i + 2] * t;
          a += t;
        }
      }
      if (a < 0.5) continue;
      hasil.set([r / a, g / a, b / a, a], (y * SEL + x) * 4);
    }
  }
  return hasil;
}

// ---------- Lembar ----------
// isi: { bawah: [sel, ...], kiri, kanan, atas }. bentukGame menambah baris 5 (tempur) yang kosong.
export function buatLembar(isi, n, bentukGame = false) {
  const w = n * SEL;
  const h = (BARIS.length + (bentukGame ? 1 : 0)) * SEL;
  const rgba = new Uint8ClampedArray(w * h * 4);
  BARIS.forEach((arah, b) => (isi[arah] ?? []).slice(0, n).forEach((sel, k) => {
    for (let y = 0; y < SEL; y++) {
      rgba.set(sel.subarray(y * SEL * 4, (y + 1) * SEL * 4), ((b * SEL + y) * w + k * SEL) * 4);
    }
  }));
  return { rgba, w, h };
}

export const namaLembar = (id, n, bentukGame = false) => (n === 4 && bentukGame ? `char_${id}.png` : `char_${id}_jalan${n}.png`);
