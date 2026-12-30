// Pratinjau animasi: di tempat dan berjalan melintasi layar.
import { SEL } from './sprite.js';
import { el, tombol } from './ui.js';

const LEBAR = 320;
const LANGKAH = 96; // jarak satu putaran jalan = setinggi tokoh
// Bertahan saat pindah tab, tidak disimpan.
const atur = { jeda: false, ms: 110, latar: 'rumput', garis: true };

function lukisLatar(ctx, w, h) {
  const rumput = atur.latar === 'rumput';
  ctx.fillStyle = rumput ? '#4F8A3C' : '#14161F';
  ctx.fillRect(0, 0, w, h);
  // Tanda di tanah, supaya kaki yang meluncur terlihat.
  ctx.fillStyle = rumput ? '#3B6E2C' : '#2C3142';
  for (let y = 8; y < h; y += 16) for (let x = (y % 32) + 4; x < w; x += 32) ctx.fillRect(x, y, 2, 6);
}

// Mengembalikan { simpul, isi(frames, arah, kakiY) }. frames: kanvas sel persegi.
// melintas = false: hanya animasi di tempat.
export function buatPratinjau(melintas = true) {
  const diam = el('canvas', { width: SEL, height: SEL, class: 'pra-diam', 'aria-label': 'Animasi di tempat' });
  const jalan = el('canvas', { width: LEBAR, height: 160, class: 'pra-jalan', 'aria-label': 'Animasi berjalan' });
  const c1 = diam.getContext('2d');
  const c2 = jalan.getContext('2d');
  let frames = [];
  let arah = 'bawah';
  let kakiY = 120;
  let waktu = 0; // dalam satuan frame, supaya mengganti kecepatan tidak membuat lompatan
  let lalu = 0;
  let hidup = false;

  const garisKaki = (ctx, w, y) => {
    if (!atur.garis) return;
    ctx.fillStyle = '#FF5A6E';
    ctx.fillRect(0, y + 1, w, 1);
  };

  function lukis() {
    const { width: w, height: h } = jalan;
    lukisLatar(c1, diam.width, diam.height);
    if (melintas) lukisLatar(c2, w, h);
    if (!frames.length) return;
    const f = frames[Math.floor(waktu) % frames.length];
    garisKaki(c1, diam.width, kakiY);
    c1.drawImage(f, 0, 0);
    if (!melintas) return;
    const jauh = (waktu * LANGKAH) / frames.length;
    const lintas = (panjang) => Math.round(jauh % (panjang + SEL)) - SEL;
    let x = Math.round((w - SEL) / 2);
    let y = h - SEL - 16;
    if (arah === 'kanan') x = lintas(w);
    if (arah === 'kiri') x = w - SEL - lintas(w);
    if (arah === 'bawah') y = lintas(h);
    if (arah === 'atas') y = h - SEL - lintas(h);
    garisKaki(c2, w, y + kakiY);
    c2.drawImage(f, x, y);
  }

  function detak(kini) {
    if (!diam.isConnected) return;
    if (lalu && !atur.jeda) waktu += Math.min(250, kini - lalu) / atur.ms;
    lalu = kini;
    lukis();
    requestAnimationFrame(detak);
  }

  const teksMs = el('span', {}, `Kecepatan: ${atur.ms} ms per frame`);
  const jeda = tombol(atur.jeda ? 'Lanjut' : 'Jeda', () => {
    atur.jeda = !atur.jeda;
    jeda.textContent = atur.jeda ? 'Lanjut' : 'Jeda';
  }, 'lebar');
  const simpul = el('section', { class: 'panel bagian' },
    el('h2', {}, 'Pratinjau'),
    diam, melintas ? jalan : '', jeda,
    el('label', {}, teksMs, el('input', {
      type: 'range', min: 60, max: 300, step: 10, value: atur.ms,
      oninput: (e) => {
        atur.ms = Number(e.target.value);
        teksMs.textContent = `Kecepatan: ${atur.ms} ms per frame`;
      },
    })),
    el('label', {}, 'Latar', el('select', { value: atur.latar, onchange: (e) => { atur.latar = e.target.value; } },
      el('option', { value: 'rumput' }, 'Rumput'), el('option', { value: 'gelap' }, 'Gelap'))),
    el('label', { class: 'centang' }, el('input', {
      type: 'checkbox', checked: atur.garis, onchange: (e) => { atur.garis = e.target.checked; },
    }), 'Garis kaki'));

  return {
    simpul,
    isi(baru, arahBaru, kaki) {
      frames = baru;
      const sisi = baru[0]?.width ?? SEL;
      if (diam.width !== sisi) diam.width = diam.height = sisi;
      if (!hidup) requestAnimationFrame(detak); // baru dimulai sesudah terpasang di layar
      hidup = true;
      kakiY = kaki;
      if (arah !== arahBaru) waktu = 0;
      arah = arahBaru;
      const tinggi = arah === 'kiri' || arah === 'kanan' ? 160 : 320;
      if (jalan.height !== tinggi) jalan.height = tinggi;
    },
  };
}
