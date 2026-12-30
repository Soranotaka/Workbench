// Bagian browser dari backup gambar: canvas, unduh, dan pilih dari galeri.
import { teksKePiksel, pikselKeTeks, adalahPng, ukuranSah, BUKAN_BACKUP } from './gambar.js';

export async function buatPng(teks) {
  const { sisi, rgba } = await teksKePiksel(teks);
  const kanvas = document.createElement('canvas');
  kanvas.width = kanvas.height = sisi;
  kanvas.getContext('2d').putImageData(new ImageData(rgba, sisi, sisi), 0, 0);
  return new Promise((ok, gagal) => kanvas.toBlob((b) => (b ? ok(b) : gagal(new Error('Gambar gagal dibuat.'))), 'image/png'));
}

export function unduh(blob, nama) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export async function bacaPng(berkas) {
  let kepala;
  try {
    kepala = new Uint8Array(await berkas.slice(0, 8).arrayBuffer());
  } catch {
    throw new Error('Gambar tidak bisa dibuka. Coba pilih lagi.');
  }
  // Backup selalu PNG. JPEG dan sejenisnya berarti sudah dimampatkan ulang.
  if (!adalahPng(kepala)) throw new Error(BUKAN_BACKUP);
  let gambar;
  try {
    gambar = await createImageBitmap(berkas, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch {
    throw new Error('Gambar rusak atau terpotong, jadi tidak bisa dibuka.');
  }
  const { width, height } = gambar;
  try {
    if (!ukuranSah(width, height)) throw new Error(BUKAN_BACKUP);
    const kanvas = document.createElement('canvas');
    kanvas.width = width;
    kanvas.height = height;
    const ctx = kanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(gambar, 0, 0);
    return await pikselKeTeks(ctx.getImageData(0, 0, width, height).data, width, height);
  } finally {
    gambar.close();
  }
}

// Satu-satunya input berkas di aplikasi.
let masukan;
// banyak = true: saatDipilih menerima daftar berkas.
export function pilihGambar(saatDipilih, banyak = false) {
  if (!masukan) {
    masukan = document.createElement('input');
    masukan.type = 'file';
    masukan.accept = 'image/*';
    masukan.hidden = true;
    document.body.append(masukan);
  }
  masukan.multiple = banyak;
  masukan.value = ''; // supaya gambar yang sama bisa dipilih lagi
  masukan.onchange = () => {
    const berkas = [...masukan.files];
    if (berkas.length) saatDipilih(banyak ? berkas : berkas[0]);
  };
  masukan.click();
}
