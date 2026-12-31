// Potong, ukur, dan tempatkan pose ke lembar sprite. Tanpa DOM supaya bisa diuji di Node.
// "gambar" selalu { rgba, w, h }. Batas kanan dan bawah selalu eksklusif.
export const SEL = 128;
export const BARIS = ['bawah', 'kiri', 'kanan', 'atas'];
export const ANGKA = { tinggi: 96, kepalaX: 64, kakiY: 120 };
export const POSE_MAKS = 6;
export const BARIS_MAKS = 4;
export const AMBANG = 40; // alpha di bawah ini dianggap transparan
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

export const tengahDaftar = (daftar) => {
  const a = [...daftar].sort((x, y) => x - y);
  const i = a.length >> 1;
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2;
};

// Potongan-potongan yang bersambung, tanpa bintik lepas. Tiap potongan menyimpan "lari" [y, awal, akhir].
export function potongan({ rgba, w, h }, x0 = 0, x1 = w, y0 = 0, y1 = h, bintik = BINTIK) {
  const lari = [];
  const induk = [];
  const akar = (i) => {
    while (induk[i] !== i) i = induk[i] = induk[induk[i]];
    return i;
  };
  let atas = 0; // lari baris sebelumnya: [atas, awalBaris)
  for (let y = y0; y < y1; y++) {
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
  return semua.filter((p) => p.luas >= terbesar * bintik);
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

  return { latar, tepi, ...bagiKolom(isi, w), ...bagiBaris(isi, h) };
}

// Kelompok potongan yang dipisah celah transparan pada satu sumbu. a, b = nama batas awal dan akhirnya.
// Hasil selalu memakai x0/x1, juga untuk sumbu tegak.
function kelompokkan(isi, a, b) {
  const kelompok = [];
  for (const p of [...isi].sort((p, q) => p[a] - q[a])) {
    const k = kelompok.at(-1);
    if (k && p[a] < k.x1) {
      k.x1 = Math.max(k.x1, p[b]);
      k.luas += p.luas;
    } else kelompok.push({ x0: p[a], x1: p[b], luas: p.luas });
  }
  return kelompok;
}
// Kelompok yang dianggap kecil digabung ke tetangga terdekatnya.
function ikutkan(kelompok, kecil) {
  for (let i; kelompok.length > 1 && (i = kelompok.findIndex(kecil)) >= 0;) {
    const kiri = i > 0 ? kelompok[i].x0 - kelompok[i - 1].x1 : Infinity;
    const kanan = i < kelompok.length - 1 ? kelompok[i + 1].x0 - kelompok[i].x1 : Infinity;
    kelompok = gabungDua(kelompok, kiri <= kanan ? i - 1 : i);
  }
  return kelompok;
}

export function bagiKolom(isi, w) {
  // Bagian kecil yang terpisah (misalnya ujung syal) ikut pose terdekat.
  const mentah = kelompokkan(isi, 'x0', 'x1');
  const besar = mentah.reduce((m, k) => Math.max(m, k.luas), 0);
  const kelompok = ikutkan(mentah, (k) => k.luas < besar * 0.15);
  const kolom = new Uint32Array(w);
  for (const p of isi) for (const [, a, b] of p.lari) for (let x = a; x < b; x++) kolom[x]++;

  let tebakan = kelompok.length;
  if (tebakan === 1) {
    const tinggi = Math.max(...isi.map((p) => p.y1)) - Math.min(...isi.map((p) => p.y0));
    tebakan = Math.min(3, Math.max(1, Math.round((kelompok[0].x1 - kelompok[0].x0) / tinggi / 0.55)));
  }
  return { kelompok, kolom, tebakan: Math.min(POSE_MAKS, tebakan) };
}

// Baris pose. Pita yang pendek (topi, syal) atau yang celahnya sangat tipis ikut baris terdekat.
// pendek: pita di bawah bagian ini dari pita tertinggi dianggap pendek.
export function bagiBaris(isi, h, pendek = 0.5) {
  const mentah = kelompokkan(isi, 'y0', 'y1');
  const tinggi = mentah.reduce((m, k) => Math.max(m, k.x1 - k.x0), 0);
  let pita = ikutkan(mentah, (k) => k.x1 - k.x0 < tinggi * pendek);
  for (let i; (i = pita.findIndex((k, j) => j < pita.length - 1 && pita[j + 1].x0 - k.x1 < tinggi * 0.03)) >= 0;) pita = gabungDua(pita, i);
  const padat = new Uint32Array(h);
  for (const p of isi) for (const [y, a, b] of p.lari) padat[y] += b - a;
  return { pita, padat, tebakanBaris: Math.min(BARIS_MAKS, Math.max(1, pita.length)) };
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
    garis.push(geserKeKosong(kolom, Math.round(awal + lebar * i), lebar / 4));
  }
  return [...garis, w];
}
// Titik paling kosong di sekitar "ideal", paling jauh "jauh" piksel.
export function geserKeKosong(kolom, ideal, jauh) {
  let pilih = ideal;
  for (let d = 1; d <= jauh; d++) {
    for (const x of [ideal - d, ideal + d]) if (kolom[x] < kolom[pilih]) pilih = x;
  }
  return pilih;
}

// Memotong gambar menjadi pose terukur, urut kiri ke kanan lalu atas ke bawah. Potongan tanpa tokoh dilewati.
// jumlah: jumlah pose tiap baris, misalnya [3, 3]. 0 berarti ditebak. Satu angka berarti satu baris.
export function potong(gambar, jumlah, hasilAnalisis = analisis(gambar)) {
  const { w, h } = gambar;
  const daftar = [jumlah ?? Array(hasilAnalisis.tebakanBaris).fill(0)].flat();
  const batas = garisPotong({ kelompok: hasilAnalisis.pita, kolom: hasilAnalisis.padat }, daftar.length);
  const pose = [];
  const baris = daftar.map((minta, b) => {
    const [y0, y1] = [batas[b], batas[b + 1]];
    const kolom = daftar.length === 1 ? hasilAnalisis : bagiKolom(potongan(gambar, 0, w, y0, y1), w);
    const n = minta || kolom.tebakan || 1;
    const garis = garisPotong(kolom, n);
    garis.slice(1).forEach((x1, i) => {
      const ukur = ukurPose(gambar, garis[i], x1, y0, y1);
      if (ukur) pose.push({ x0: garis[i], x1, y0, y1, ukur });
    });
    return { y0, y1, garis, jumlah: n };
  });
  const besar = pose.reduce((m, p) => Math.max(m, p.ukur.luas), 0);
  if (besar < w * h * 0.001) return { baris, pose: [], kepala: 0 };
  const ada = pose.filter((p) => p.ukur.luas >= besar * 0.1);
  return { baris, pose: ada, kepala: tengahDaftar(ada.map((p) => p.ukur.kepala)) };
}

// ---------- Mengukur ----------
// Hasil: { luas, atas, bawah, kepala (lebar kepala), tengah (x tengah kepala) }.
export function ukurPose(gambar, x0 = 0, x1 = gambar.w, y0 = 0, y1 = gambar.h) {
  const isi = potongan(gambar, x0, x1, y0, y1);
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
// Satu sel persegi (bawaan 128×128). Piksel terbawah tokoh jatuh di baris kakiY, tengah kepala di kepalaX.
export function gambarSel({ rgba, w, h }, f, skalaSumber, angka = ANGKA, tajam = false, sisi = SEL) {
  const hasil = new Uint8ClampedArray(sisi * sisi * 4);
  const s = skalaSumber * f.skala;
  const arah = f.balik ? -1 : 1;
  const [y0, y1] = [f.y0 ?? 0, f.y1 ?? h]; // draf lama belum punya batas baris
  const keX = (x) => f.ukur.tengah + (arah * (x - angka.kepalaX - f.dx)) / s;
  const keY = (y) => f.ukur.bawah + (y - angka.kakiY - 1 - f.dy) / s;

  if (tajam) {
    for (let y = 0; y < sisi; y++) {
      const sy = Math.floor(keY(y + 0.5));
      if (sy < y0 || sy >= y1) continue;
      for (let x = 0; x < sisi; x++) {
        const sx = Math.floor(keX(x + 0.5));
        if (sx < f.x0 || sx >= f.x1) continue;
        const i = (sy * w + sx) * 4;
        hasil.set(rgba.subarray(i, i + 4), (y * sisi + x) * 4);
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
  const kolom = Array.from({ length: sisi }, (_, x) => bobot(keX(x), keX(x + 1), f.x0, f.x1));
  for (let y = 0; y < sisi; y++) {
    const baris = bobot(keY(y), keY(y + 1), y0, y1);
    if (!baris.length) continue;
    for (let x = 0; x < sisi; x++) {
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
      hasil.set([r / a, g / a, b / a, a], (y * sisi + x) * 4);
    }
  }
  return hasil;
}

// ---------- Memeriksa ----------
// sel: hasil gambarSel satu arah. mirip: pasangan frame yang bedanya di bawah 5% piksel tokoh.
// tinggi: { beda, daftar } bila selisihnya lebih dari 8 px.
export function periksaFrame(sel) {
  const beda = (a, b) => {
    let isi = 0;
    let lain = 0;
    for (let i = 0; i < a.length; i += 4) {
      const [p, q] = [a[i + 3] >= AMBANG, b[i + 3] >= AMBANG];
      if (!p && !q) continue;
      isi++;
      if (p !== q || Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) lain++;
    }
    return isi ? lain / isi : 0;
  };
  const tinggiSel = (a) => {
    let atas = -1;
    let bawah = -1;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3] < AMBANG) continue;
      bawah = Math.floor(i / 4 / SEL);
      if (atas < 0) atas = bawah;
    }
    return atas < 0 ? 0 : bawah - atas + 1;
  };
  const mirip = [];
  sel.forEach((a, i) => sel.slice(i + 1).forEach((b, k) => { if (beda(a, b) < 0.05) mirip.push([i, i + 1 + k]); }));
  const daftar = sel.map(tinggiSel);
  const selisih = daftar.length ? Math.max(...daftar) - Math.min(...daftar) : 0;
  return { mirip, tinggi: selisih > 8 ? { beda: selisih, daftar } : null };
}

// ---------- Membersihkan ----------
// Salinan gambar tanpa bintik lepas dan tanpa pinggiran putih tipis. Ukuran tidak berubah.
export function bersihkan(gambar) {
  const { w, h } = gambar;
  const rgba = new Uint8ClampedArray(gambar.rgba);
  // Bintik: potongan jauh lebih kecil daripada ujung syal, atau kabut samar yang jauh dari tokoh.
  const simpan = new Uint8Array(w * h); // 1 = di dekat tokoh, 2 = tokoh
  const isi = potongan(gambar, 0, w, 0, h, 0.003);
  for (const p of isi) for (const [y, a, b] of p.lari) {
    for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++) {
      for (let x = Math.max(0, a - 2); x < Math.min(w, b + 2); x++) simpan[v * w + x] ||= 1;
    }
  }
  for (const p of isi) for (const [y, a, b] of p.lari) simpan.fill(2, y * w + a, y * w + b);
  for (let i = 0; i < w * h; i++) {
    if (simpan[i] === 0 || (simpan[i] === 1 && rgba[i * 4 + 3] >= AMBANG)) rgba[i * 4 + 3] = 0;
  }

  // Pinggiran: pita putih setebal paling banyak R piksel, dengan warna lain di baliknya.
  // Putih yang lebih tebal (rambut atau baju putih) tidak disentuh.
  const R = Math.max(w, h) > 1400 ? 3 : 2;
  const penuh = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (rgba[i * 4 + 3] >= AMBANG) penuh[i] = 1;
  const padat = (i) => penuh[i] === 1;
  const putih = (i) => {
    const [r, g, b] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]];
    return Math.min(r, g, b) >= 190 && Math.max(r, g, b) - Math.min(r, g, b) <= 40;
  };
  const dalam = new Uint8Array(w * h); // jarak dari tepi transparan, 0 = lebih dari R
  const pita = [];
  const sekitar = (i, r, f) => {
    const [x, y] = [i % w, Math.floor(i / w)];
    for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) {
      for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) if (f(v * w + u)) return true;
    }
    return false;
  };
  for (let i = 0; i < w * h; i++) {
    if (!penuh[i]) continue;
    const [kiri, kanan] = [i % w > 0, i % w < w - 1]; // tepi gambar tidak dihitung transparan
    if ((kiri && !penuh[i - 1]) || (kanan && !penuh[i + 1]) || (i >= w && !penuh[i - w]) || (i < w * (h - 1) && !penuh[i + w])) {
      dalam[i] = 1;
      pita.push(i);
    }
  }
  for (let k = 0; k < pita.length; k++) {
    const i = pita[k];
    if (dalam[i] < R) sekitar(i, 1, (j) => { if (padat(j) && !dalam[j]) { dalam[j] = dalam[i] + 1; pita.push(j); } });
  }
  const buang = pita.filter((i) => putih(i)
    && !sekitar(i, 2 * R, (j) => padat(j) && !dalam[j] && putih(j))
    && sekitar(i, R + 1, (j) => padat(j) && !putih(j)));
  const samar = [];
  for (const i of buang) sekitar(i, 2, (j) => { if (!padat(j) && rgba[j * 4 + 3] && putih(j)) samar.push(j); });
  for (const i of [...buang, ...samar]) rgba[i * 4 + 3] = 0;
  return { rgba, w, h };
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

export const namaLembar = (id, n, bentukGame = false, awalan = 'char_') => (n === 4 && bentukGame ? `${awalan}${id}.png` : `${awalan}${id}_jalan${n}.png`);
