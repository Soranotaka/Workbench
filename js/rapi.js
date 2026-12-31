// Perapi suara: potong, pudarkan, samakan keras, sambung ulang, dan periksa batas. Sampel mono 48 kHz, tanpa DOM.
import { LAJU } from './efek.js';

const PUNCAK_SASARAN = 10 ** (-2 / 20); // sedikit di bawah -1 dB, karena pemampatan bisa menaikkan puncak

export function keMono(saluran) {
  const hasil = new Float32Array(saluran[0].length);
  for (const s of saluran) for (let i = 0; i < hasil.length; i++) hasil[i] += s[i] / saluran.length;
  return hasil;
}

export function puncak(sampel) {
  let p = 0;
  for (const x of sampel) p = Math.max(p, Math.abs(x));
  return p;
}

// Awal dan akhir (nomor sampel) bagian yang berbunyi, dengan sisa 20 ms di tiap tepi.
// Ambang: 40 dB di bawah puncak. Suara yang hening total dibiarkan utuh.
export function tepiBunyi(sampel) {
  const ambang = puncak(sampel) / 100;
  if (!ambang) return [0, sampel.length];
  let awal = 0;
  let akhir = sampel.length;
  while (awal < akhir && Math.abs(sampel[awal]) < ambang) awal++;
  while (akhir > awal && Math.abs(sampel[akhir - 1]) < ambang) akhir--;
  const sisa = LAJU / 50;
  return [Math.max(0, awal - sisa), Math.min(sampel.length, akhir + sisa)];
}

// Keras menurut ITU-R BS.1770 (LUFS) untuk mono 48 kHz. null bila terlalu pendek atau hening.
export function lufs(sampel) {
  const saring = (masuk, [b0, b1, b2], [a1, a2]) => {
    const keluar = new Float64Array(masuk.length);
    let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
    for (let i = 0; i < masuk.length; i++) {
      const x = masuk[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      keluar[i] = y;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
    }
    return keluar;
  };
  const k = saring(saring(sampel,
    [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]),
  [1, -2, 1], [-1.99004745483398, 0.99007225036621]);
  const blok = LAJU * 0.4;
  const daya = [];
  for (let di = 0; di + blok <= k.length; di += blok / 4) {
    let j = 0;
    for (let i = di; i < di + blok; i++) j += k[i] * k[i];
    daya.push(j / blok);
  }
  const keLufs = (d) => -0.691 + 10 * Math.log10(d);
  const rata = (a) => a.reduce((n, x) => n + x, 0) / a.length;
  const keras = daya.filter((d) => keLufs(d) > -70);
  if (!keras.length) return null;
  const ambang = keLufs(rata(keras)) - 10;
  return keLufs(rata(keras.filter((d) => keLufs(d) > ambang)));
}

// Pudar lurus, dalam detik. Mengubah sampel di tempat.
function pudarkan(sampel, masuk, keluar) {
  const n = sampel.length;
  const a = Math.min(n, Math.round(masuk * LAJU));
  const b = Math.min(n, Math.round(keluar * LAJU));
  for (let i = 0; i < a; i++) sampel[i] *= i / a;
  for (let i = 0; i < b; i++) sampel[n - 1 - i] *= i / b;
}

// Ekor ditumpuk ke kepala (daya tetap), sehingga akhir suara tersambung ke awalnya.
// Hasilnya lebih pendek sepanjang sambungan.
export function sambungUlang(sampel, detik) {
  const n = Math.min(Math.round(detik * LAJU), Math.floor(sampel.length / 3));
  if (n < 1) return sampel.slice();
  const hasil = sampel.slice(n);
  const mulai = hasil.length - n;
  for (let i = 0; i < n; i++) {
    const s = ((i + 1) / n) * (Math.PI / 2);
    hasil[mulai + i] = hasil[mulai + i] * Math.cos(s) + sampel[i] * Math.sin(s);
  }
  return hasil;
}

// atur: { awal, akhir (nomor sampel), masuk, keluar (detik), samakan, sambung (detik, 0 = tidak), sasaranLufs }.
// Hasil: { sampel, lufs (setelah diolah, atau null), kurangKeras (sasaran LUFS tidak tercapai karena puncak) }.
export function olah(asli, { awal = 0, akhir = asli.length, masuk = 0, keluar = 0, samakan = false, sambung = 0, sasaranLufs } = {}) {
  let sampel = asli.slice(awal, akhir);
  if (sambung > 0) sampel = sambungUlang(sampel, sambung);
  else {
    // Paling sedikit 2 ms, supaya potongan tidak berbunyi "klik".
    pudarkan(sampel, Math.max(masuk, 0.002), Math.max(keluar, 0.002));
  }
  const p = puncak(sampel);
  let kurangKeras = false;
  if (p > 0) {
    let kali = 1;
    if (samakan) {
      const kini = sasaranLufs === undefined ? null : lufs(sampel);
      if (kini === null) kali = PUNCAK_SASARAN / p;
      else {
        kali = 10 ** ((sasaranLufs - kini) / 20);
        if (p * kali > PUNCAK_SASARAN) {
          kurangKeras = kali / (PUNCAK_SASARAN / p) > 1.12; // lebih dari 1 dB
          kali = PUNCAK_SASARAN / p;
        }
      }
    } else if (p * kali > PUNCAK_SASARAN) kali = PUNCAK_SASARAN / p;
    for (let i = 0; i < sampel.length; i++) sampel[i] *= kali;
  }
  return { sampel, lufs: sasaranLufs === undefined ? null : lufs(sampel), kurangKeras };
}

// Laju bit supaya berkas muat di batas game. 64 kbps cukup untuk mono; di bawah 24 kbps mutunya rusak.
export function lajuBit(detik, maksByte) {
  if (!maksByte || !detik) return 64000;
  return Math.max(24000, Math.min(64000, Math.floor((maksByte * 8 * 0.9) / detik / 1000) * 1000));
}

const angka = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

// Kalimat peringatan untuk hasil yang melewati batas jenisnya. detik/byte boleh kosong.
export function periksaBatas(batas, { detik, byte }) {
  const hasil = [];
  if (!batas) return hasil;
  if (byte && batas.maksByte && byte > batas.maksByte) hasil.push(`Ukuran melewati batas ${batas.maksByte >= 1000000 ? `${angka(batas.maksByte / 1000000)} MB` : `${angka(batas.maksByte / 1000)} KB`}.`);
  if (detik && batas.maksDetik && detik > batas.maksDetik + 0.0005) {
    if (batas.maksDetikBos && detik <= batas.maksDetikBos + 0.0005) hasil.push(`Lebih dari ${angka(batas.maksDetik)} detik: hanya boleh untuk bos.`);
    else hasil.push(`Terlalu panjang: paling lama ${angka(batas.maksDetikBos ?? batas.maksDetik)} detik.`);
  }
  if (detik && batas.minDetik && detik < batas.minDetik - 0.0005) hasil.push(`Terlalu pendek: paling sedikit ${angka(batas.minDetik)} detik.`);
  return hasil;
}
