// Bagian layar yang dipakai bersama oleh Lembar jalan dan Lembar tempur.
import { SEL, POSE_MAKS, BARIS_MAKS } from './sprite.js';
import { bacaSumber } from './draf.js';
import { el, tombol, toast } from './ui.js';

export const nama = (k) => k.displayName || k.name || k.id;
export const opsi = (daftar) => daftar.map(([v, t]) => el('option', { value: v }, t));
export const batasi = (v) => Math.min(2, Math.max(0.5, Math.round(v * 100) / 100));
export const persen = (v) => `${Math.round(v * 100)}%`;
export const angkaSampai = (n) => opsi(Array.from({ length: n }, (_, k) => [String(k + 1), String(k + 1)]));
// Draf lama hanya mengenal satu baris.
export const barisSumber = (s) => s.baris ?? [{ y0: 0, y1: s.h, garis: s.garis, jumlah: s.jumlah }];

export function kanvasSel(rgba, sisi = SEL) {
  const k = el('canvas', { width: sisi, height: sisi });
  k.getContext('2d').putImageData(new ImageData(rgba, sisi, sisi), 0, 0);
  return k;
}

export async function bacaAman(berkas) {
  try {
    return await bacaSumber(berkas);
  } catch (e) {
    console.warn(e);
    toast(`"${berkas.name}" tidak bisa dibuka.`, { lama: 8000 });
    return null;
  }
}

export const peringatanSumber = (s) => [
  s.latar ? el('p', { class: 'peringatan' }, 'Latar gambar tidak transparan. Hasil potongan dan ukuran bisa salah.') : '',
  s.tepi ? el('p', { class: 'peringatan' }, 'Tokoh terpotong di tepi gambar.') : '',
];
export const gambarMini = (s) => el('div', { class: 'mini papan' }, el('img', { src: s.mini, alt: 'Gambar sumber' }),
  barisSumber(s).map((b, i) => [
    i ? el('i', { class: 'datar', style: `top:${(b.y0 / s.h) * 100}%` }) : '',
    b.garis.slice(1, -1).map((x) => el('i', {
      style: `left:${(x / s.w) * 100}%;top:${(b.y0 / s.h) * 100}%;height:${((b.y1 - b.y0) / s.h) * 100}%`,
    })),
  ]));

// Jumlah baris dan jumlah pose tiap baris. saat(daftar) menerima daftar baru, 0 berarti ditebak.
export const pengaturPotong = (baris, saat, barisMaks = BARIS_MAKS) => {
  const jumlah = baris.map((b) => b.jumlah);
  return [
    el('label', {}, 'Jumlah baris di gambar ini', el('select', {
      value: String(jumlah.length), onchange: (e) => saat(Array(Number(e.target.value)).fill(0)),
    }, angkaSampai(barisMaks))),
    el('div', { class: jumlah.length > 1 ? 'dua' : '' }, jumlah.map((n, i) => el('label', {},
      jumlah.length > 1 ? `Pose di baris ${i + 1}` : 'Jumlah pose di gambar ini', el('select', {
        value: String(n), onchange: (e) => saat(jumlah.map((v, j) => (j === i ? Number(e.target.value) : v))),
      }, angkaSampai(POSE_MAKS))))),
  ];
};

// o.skala diubah langsung, lalu saat() dipanggil.
export const pengaturSkala = (label, o, saat, langkah = [0.01]) => {
  const ubahSkala = (v) => { o.skala = batasi(v); saat(); };
  const teks = (tanda, l) => (langkah.length > 1 ? `${tanda}${Math.round(l * 100)}` : tanda);
  return el('div', { class: 'skala' },
    el('span', {}, `${label}: ${persen(o.skala)}`),
    [...langkah].reverse().map((l) => tombol(teks('−', l), () => ubahSkala(o.skala - l))),
    langkah.map((l) => tombol(teks('+', l), () => ubahSkala(o.skala + l))));
};
