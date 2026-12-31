// Bagian browser dari suara: memutar sampel dan menyimpannya sebagai .ogg.
import { LAJU } from './efek.js';
import { bungkusOgg, kepalaOpus } from './ogg.js';

let konteks;
let sumber;

export function berhenti() {
  try { sumber?.stop(); } catch { /* sudah berhenti */ }
  sumber = null;
}

export function dengar(sampel, ulang = false) {
  konteks ??= new AudioContext();
  konteks.resume();
  berhenti();
  const buffer = konteks.createBuffer(1, sampel.length, LAJU);
  buffer.copyToChannel(sampel, 0);
  sumber = konteks.createBufferSource();
  sumber.buffer = buffer;
  sumber.loop = ulang;
  sumber.connect(konteks.destination);
  sumber.start();
}

// Sampel semua saluran pada 48 kHz.
export async function bacaSuara(blob) {
  const hasil = await new OfflineAudioContext(1, 1, LAJU).decodeAudioData(await blob.arrayBuffer());
  return Array.from({ length: hasil.numberOfChannels }, (_, i) => hasil.getChannelData(i));
}

// Contoh 100 ms di kedua sisi suara berulang, supaya pemampat tidak mulai dan berhenti di sambungan.
const BANTAL = LAJU / 10;

async function buatOgg(sampel, { bitrate, ulang }) {
  if (!window.AudioEncoder) throw new Error('Browser ini tidak bisa membuat .ogg.');
  const paket = [];
  let kepala;
  let salah;
  const pembuat = new AudioEncoder({
    output: (potongan, info) => {
      const d = info?.decoderConfig?.description;
      if (d && !kepala) kepala = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
      const isi = new Uint8Array(potongan.byteLength);
      potongan.copyTo(isi);
      paket.push(isi);
    },
    error: (e) => { salah = e; },
  });
  pembuat.configure({ codec: 'opus', sampleRate: LAJU, numberOfChannels: 1, bitrate });
  const bantal = ulang && sampel.length >= BANTAL ? BANTAL : 0;
  // Ditambah hening, supaya ekor suara tidak tertinggal di dalam pemampat.
  const data = new Float32Array(bantal + sampel.length + bantal + LAJU / 10);
  data.set(sampel.subarray(sampel.length - bantal), 0);
  data.set(sampel, bantal);
  data.set(sampel.subarray(0, bantal), bantal + sampel.length);
  const masuk = new AudioData({
    format: 'f32-planar', sampleRate: LAJU, numberOfChannels: 1, numberOfFrames: data.length, timestamp: 0, data,
  });
  pembuat.encode(masuk);
  masuk.close();
  await pembuat.flush();
  pembuat.close();
  if (salah) throw salah;
  const sah = kepala?.length >= 19 && String.fromCharCode(...kepala.subarray(0, 8)) === 'OpusHead';
  const kepalaPakai = sah ? kepala : kepalaOpus();
  if (bantal) {
    // Contoh di depan ikut dibuang pemutar, sama seperti pre-skip.
    const v = new DataView(kepalaPakai.buffer, kepalaPakai.byteOffset);
    v.setUint16(10, v.getUint16(10, true) + bantal, true);
  }
  const seri = crypto.getRandomValues(new Uint32Array(1))[0];
  return new Blob([bungkusOgg(paket, { sampel: sampel.length, kepala: kepalaPakai, seri })], { type: 'audio/ogg' });
}

// Berkas yang jadi dibaca ulang, supaya berkas rusak ketahuan di sini, bukan di game.
// Pemampatan bisa menaikkan puncak: bila lewat -1 dB, suaranya dikecilkan lalu dibuat ulang.
export async function buatBerkas(sampel, { bitrate = 64000, ulang = false } = {}) {
  const batas = 10 ** (-1 / 20);
  let kali = 1;
  for (let coba = 0; ; coba++) {
    const blob = await buatOgg(sampel.map((x) => x * kali), { bitrate, ulang });
    let puncak = null;
    try {
      puncak = 0;
      for (const x of (await bacaSuara(blob))[0]) puncak = Math.max(puncak, Math.abs(x));
    } catch {
      puncak = null;
    }
    if (puncak === null || puncak <= batas || coba === 3) return { blob, baik: puncak !== null };
    kali *= (batas / puncak) * 0.97;
  }
}
