// Membungkus paket Opus menjadi berkas .ogg (RFC 3533 dan RFC 7845). Tanpa DOM.
const TABEL = Array.from({ length: 256 }, (_, i) => {
  let c = i << 24;
  for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04C11DB7 : c << 1;
  return c >>> 0;
});

export function crcOgg(data) {
  let c = 0;
  for (const b of data) c = ((c << 8) ^ TABEL[((c >>> 24) ^ b) & 255]) >>> 0;
  return c;
}

const huruf = (s) => new TextEncoder().encode(s);

// Jumlah sampel 48 kHz dalam satu paket Opus, dibaca dari byte pertamanya (RFC 6716).
export function sampelPaket(paket) {
  const config = paket[0] >> 3;
  const bingkai = config < 12 ? [480, 960, 1920, 2880][config & 3]
    : config < 16 ? [480, 960][config & 1]
      : [120, 240, 480, 960][config & 3];
  const kode = paket[0] & 3;
  return bingkai * (kode === 0 ? 1 : kode === 3 ? paket[1] & 63 : 2);
}

export function kepalaOpus(lewati = 312) {
  const b = new Uint8Array(19);
  const v = new DataView(b.buffer);
  b.set(huruf('OpusHead'));
  b[8] = 1; // versi
  b[9] = 1; // mono
  v.setUint16(10, lewati, true);
  v.setUint32(12, 48000, true);
  return b;
}

function tandaOpus() {
  const nama = huruf('Workbench');
  const b = new Uint8Array(8 + 4 + nama.length + 4);
  const v = new DataView(b.buffer);
  b.set(huruf('OpusTags'));
  v.setUint32(8, nama.length, true);
  b.set(nama, 12);
  return b;
}

const segmen = (paket) => Math.floor(paket.length / 255) + 1;

function halaman(paket, { jenis, posisi, seri, urutan }) {
  const lacing = paket.flatMap((p) => [...Array(segmen(p) - 1).fill(255), p.length % 255]);
  const b = new Uint8Array(27 + lacing.length + paket.reduce((n, p) => n + p.length, 0));
  const v = new DataView(b.buffer);
  b.set(huruf('OggS'));
  b[5] = jenis;
  v.setBigUint64(6, BigInt(posisi), true);
  v.setUint32(14, seri, true);
  v.setUint32(18, urutan, true);
  b[26] = lacing.length;
  b.set(lacing, 27);
  let di = 27 + lacing.length;
  for (const p of paket) { b.set(p, di); di += p.length; }
  v.setUint32(22, crcOgg(b), true);
  return b;
}

// paket: paket Opus berurutan. sampel: panjang suara asli (48 kHz). kepala: OpusHead dari pembuat paket.
// Paket harus menutupi pre-skip + sampel; kelebihannya dipotong pemutar.
export function bungkusOgg(paket, { sampel, kepala = kepalaOpus(), seri = 1 }) {
  const lewati = new DataView(kepala.buffer, kepala.byteOffset).getUint16(10, true);
  const akhir = lewati + sampel;
  const dipakai = [];
  let jumlah = 0;
  for (const p of paket) {
    if (jumlah >= akhir) break;
    dipakai.push(p);
    jumlah += sampelPaket(p);
  }
  if (jumlah < akhir) throw new Error('Suara terpotong saat dimampatkan.');

  const hasil = [
    halaman([kepala], { jenis: 2, posisi: 0, seri, urutan: 0 }),
    halaman([tandaOpus()], { jenis: 0, posisi: 0, seri, urutan: 1 }),
  ];
  let isi = [];
  let terpakai = 0;
  let posisi = 0;
  dipakai.forEach((p, i) => {
    isi.push(p);
    terpakai += segmen(p);
    posisi += sampelPaket(p);
    const terakhir = i === dipakai.length - 1;
    // Satu halaman paling banyak 255 segmen; 50 paket = sekitar 1 detik.
    if (terakhir || isi.length === 50 || terpakai + segmen(dipakai[i + 1]) > 255) {
      hasil.push(halaman(isi, { jenis: terakhir ? 4 : 0, posisi: terakhir ? akhir : posisi, seri, urutan: hasil.length }));
      isi = [];
      terpakai = 0;
    }
  });
  const b = new Uint8Array(hasil.reduce((n, h) => n + h.length, 0));
  let di = 0;
  for (const h of hasil) { b.set(h, di); di += h.length; }
  return b;
}
