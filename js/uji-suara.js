// Halaman percobaan sebelum alat suara (WB-7). Tidak menyimpan data apa pun.
const el = (id) => document.getElementById(id);
const tulis = (id, teks) => { el(id).textContent = teks; };
const ukuran = (n) => `${(n / 1000).toFixed(1)} KB`;
const jam = () => new Date().toLocaleTimeString('id-ID');
const pesan = (e) => `${e.name}: ${e.message}`;

tulis('dibuka', `Halaman dibuka pukul ${jam()}`);
tulis('hBrowser', navigator.userAgent);

const daftar = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/mpeg', 'audio/wav'];
tulis('hFormat', window.MediaRecorder
  ? daftar.filter((t) => MediaRecorder.isTypeSupported(t)).join(', ') || 'tidak ada dari daftar'
  : 'tidak bisa merekam');

(async () => {
  try {
    const { supported } = await AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate: 48000, numberOfChannels: 1 });
    tulis('hOpus', supported ? 'bisa' : 'tidak bisa');
  } catch {
    tulis('hOpus', 'tidak bisa');
  }
})();

async function bacaSuara(blob) {
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    ctx.close();
  }
}

// WAV 16-bit mono.
function keWav(suara) {
  const data = suara.getChannelData(0);
  const v = new DataView(new ArrayBuffer(44 + data.length * 2));
  const teks = (di, s) => [...s].forEach((c, i) => v.setUint8(di + i, c.charCodeAt(0)));
  teks(0, 'RIFF'); v.setUint32(4, 36 + data.length * 2, true); teks(8, 'WAVE');
  teks(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, suara.sampleRate, true); v.setUint32(28, suara.sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  teks(36, 'data'); v.setUint32(40, data.length * 2, true);
  data.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Blob([v], { type: 'audio/wav' });
}

function putar(id, blob) {
  const a = el(id);
  if (a.src) URL.revokeObjectURL(a.src);
  a.src = URL.createObjectURL(blob);
  a.hidden = false;
}

function unduh(blob, nama) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

let rekaman, perekam;

el('rekam').onclick = async () => {
  if (perekam?.state === 'recording') { perekam.stop(); return; }
  const tombol = el('rekam');
  tombol.disabled = true;
  let aliran;
  try {
    aliran = await navigator.mediaDevices.getUserMedia({ audio: true });
    perekam = new MediaRecorder(aliran);
    const potongan = [];
    perekam.ondataavailable = (e) => potongan.push(e.data);
    perekam.onstop = async () => {
      clearTimeout(batas);
      aliran.getTracks().forEach((t) => t.stop());
      tombol.textContent = 'Rekam ulang';
      rekaman = new Blob(potongan, { type: perekam.mimeType });
      putar('putarRekam', rekaman);
      el('simpanAsli').disabled = el('simpanWav').disabled = false;
      tulis('hRekam', `berhasil, ${rekaman.type}, ${ukuran(rekaman.size)}`);
    };
    perekam.start();
    const batas = setTimeout(() => perekam.stop(), 5000);
    tombol.textContent = 'Berhenti (merekam…)';
    tulis('hRekam', 'merekam…');
  } catch (e) {
    aliran?.getTracks().forEach((t) => t.stop());
    tulis('hRekam', `GAGAL, ${pesan(e)}`);
  }
  tombol.disabled = false;
};

el('simpanAsli').onclick = () => {
  const akhiran = rekaman.type.includes('mp4') ? 'm4a' : rekaman.type.includes('ogg') ? 'ogg' : 'webm';
  unduh(rekaman, `uji-suara.${akhiran}`);
  tulis('hAsli', `diminta, uji-suara.${akhiran}`);
};

el('simpanWav').onclick = async () => {
  try {
    const wav = keWav(await bacaSuara(rekaman));
    unduh(wav, 'uji-suara.wav');
    tulis('hWav', `diminta, uji-suara.wav, ${ukuran(wav.size)}`);
  } catch (e) {
    tulis('hWav', `GAGAL, ${pesan(e)}`);
  }
};

async function periksa(cara, berkas) {
  const info = `cara ${cara}: ${berkas.name}, ${berkas.type || 'jenis tidak diketahui'}, ${ukuran(berkas.size)}`;
  putar('putarPilih', berkas);
  tulis('hPilih', `terpilih, ${info}, membaca…`);
  try {
    const suara = await bacaSuara(berkas);
    tulis('hPilih', `berhasil, ${info}, ${suara.duration.toFixed(1)} detik`);
  } catch (e) {
    tulis('hPilih', `terpilih tetapi tidak terbaca, ${info}, ${pesan(e)}`);
  }
}

for (const cara of ['A', 'B']) {
  const masukan = el(`pilih${cara}`);
  masukan.onclick = () => tulis('hPilih', `cara ${cara} dibuka pukul ${jam()}, belum ada berkas`);
  masukan.onchange = () => { if (masukan.files[0]) periksa(cara, masukan.files[0]); };
}

if (!window.showOpenFilePicker) {
  el('pilihC').disabled = true;
  el('pilihC').textContent = 'C: tidak tersedia di browser ini';
}
el('pilihC').onclick = async () => {
  tulis('hPilih', `cara C dibuka pukul ${jam()}, belum ada berkas`);
  try {
    const [pegangan] = await window.showOpenFilePicker();
    await periksa('C', await pegangan.getFile());
  } catch (e) {
    tulis('hPilih', `cara C batal atau gagal, ${pesan(e)}`);
  }
};
