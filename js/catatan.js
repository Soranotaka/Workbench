import { EKSPRESI } from './prompt.js';

// Pembaca catatan Gemini. Dua bentuk: baris "Label: isi" dan tabel | Aspek | Deskripsi |.
export const KOLOM_CIRI = ['body', 'hair', 'eyes', 'skin', 'marks'];
export const KOLOM_PENAMPILAN = ['clothing', 'accessories', 'palette', 'weapon'];

const LABEL = [
  [/^tubuh$/, 'body'], [/^rambut$/, 'hair'], [/^mata$/, 'eyes'], [/^(warna )?kulit$/, 'skin'], [/^ciri[ -]?ciri khas$|^ciri khas$/, 'marks'],
  [/^pakaian$/, 'clothing'], [/^aksesori(s)?$/, 'accessories'], [/^palet( warna)?$/, 'palette'], [/^senjata( yang terlihat)?$/, 'weapon'],
];

function kunciLabel(mentah) {
  const l = mentah.replace(/\([^)]*\)/g, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  return LABEL.find(([pola]) => pola.test(l))?.[1];
}

const bersih = (s) => s.replace(/<br\s*\/?>/gi, '; ').replace(/\*\*|__|`/g, '').replace(/\\\|/g, '|').trim();

const LEWATI = /^(tidak (ada|terlihat|tampak))( senjata| aksesoris?| ciri khas)?( yang)?( (terlihat|tampak))?( (di|pada|dalam) gambar)?\s*(\([^)]*\))?[.\s]*$/i;
export const tanpaIsi = (s) => s === '' || /^[-–—]+$/.test(s) || LEWATI.test(s);

function judul(baris) {
  return bersih(baris).replace(/^\d+\s*[.)]\s*/, '').replace(/[:\s]+$/, '').replace(/^\*+|\*+$/g, '').trim();
}

// Judul tanpa "###": **Nama** atau "1. Nama" sebaris sendiri, hanya bila cocok dengan tokoh.
function judulPolos(baris, daftar) {
  if (!/^(\*\*[^*]+\*\*\s*:?|\d+\s*[.)]\s*\S.*)$/.test(baris)) return '';
  const nama = judul(baris);
  return cocokkanTokoh(nama, daftar) ? nama : '';
}

// Hasil: [{ judul, kolom: { body: '...', ... }, ganda? }]. Judul '' bila tempelan tanpa judul.
// "ganda" berarti satu bagian berisi label yang sama dua kali (mungkin beberapa tokoh tergabung).
export function bacaCatatan(teks, daftarTokoh = []) {
  const hasil = [];
  let bagian = { judul: '', kolom: {} };
  let buka = null; // kolom berbentuk baris yang masih bisa berlanjut

  let terlihat = new Set();
  const lihat = (kunci) => {
    if (terlihat.has(kunci)) bagian.ganda = true;
    terlihat.add(kunci);
  };

  const simpan = (kunci, nilai) => {
    if (tanpaIsi(nilai)) return;
    bagian.kolom[kunci] = bagian.kolom[kunci] ? `${bagian.kolom[kunci]}; ${nilai}` : nilai;
  };
  const tutup = () => {
    if (buka) simpan(buka.kunci, bersih(buka.isi.join('; ')));
    buka = null;
  };
  const selesai = () => {
    tutup();
    if (Object.keys(bagian.kolom).length) hasil.push(bagian);
  };

  for (const asli of String(teks).split(/\r?\n/)) {
    const baris = asli.trim();
    const menjorok = asli.length - asli.trimStart().length;
    const kepala = baris.match(/^#{1,6}\s*(.+?)\s*#*$/);
    const nama = kepala ? judul(kepala[1]) : judulPolos(baris, daftarTokoh);
    if (kepala || nama) {
      selesai();
      bagian = { judul: nama, kolom: {} };
      terlihat = new Set();
      continue;
    }
    if (baris.startsWith('|')) {
      tutup();
      const sel = baris.replace(/^\||\|$/g, '').split(/(?<!\\)\|/);
      const kunci = sel.length > 1 && kunciLabel(sel[0]);
      if (kunci) { lihat(kunci); simpan(kunci, bersih(sel.slice(1).join('|'))); }
      continue;
    }
    if (/^([-*_]\s*){3,}$/.test(baris)) { tutup(); continue; }
    if (!baris) {
      if (buka?.isi.length && !buka.daftar) tutup();
      continue;
    }
    const butir = /^([-*•]|\d+[.)])\s+/.test(baris);
    const isiBaris = baris.replace(/^([-*•]|\d+[.)])\s+/, '');
    const pasangan = isiBaris.match(/^([^:]{2,80}?(?:\([^)]*\))?[*_]*)\s*:\s*(.*)$/);
    const kunci = pasangan && kunciLabel(pasangan[1]);
    if (kunci) {
      tutup();
      lihat(kunci);
      const nilai = bersih(pasangan[2]);
      buka = { kunci, isi: nilai ? [nilai] : [], menjorok, butir, daftar: false };
      continue;
    }
    if (!buka) continue;
    // Lanjutan: nilai masih kosong, atau baris menjorok / butir di bawah label.
    if (!buka.isi.length || menjorok > buka.menjorok || (butir && !buka.butir)) {
      buka.isi.push(bersih(isiBaris));
      buka.daftar ||= butir;
    } else tutup();
  }
  selesai();
  return hasil;
}

export function cocokkanTokoh(judulBagian, daftar) {
  const j = judulBagian.trim().toLowerCase();
  if (!j) return null;
  const lewatId = daftar.filter((c) => c.id.toLowerCase() === j);
  if (lewatId.length === 1) return lewatId[0];
  const lewatNama = daftar.filter((c) => (c.displayName || '').trim().toLowerCase() === j);
  return lewatNama.length === 1 ? lewatNama[0] : null;
}

// Tempelan ekspresi khas: judul "### id_atau_nama", lalu baris "marah: teks".
// Hasil: { bagian: [{ judul, kolom: { marah: '...' }, ganda? }], asing: [baris yang namanya bukan ekspresi] }
export function bacaEkspresi(isiTempel) {
  const bagian = [];
  const asing = [];
  let kini = null;
  let buka = ''; // ekspresi yang masih bisa bersambung ke baris berikutnya
  for (const asli of String(isiTempel).split(/\r?\n/)) {
    const baris = asli.trim();
    const kepala = baris.match(/^#{1,6}\s*(.+?)\s*#*$/);
    if (kepala) {
      kini = { judul: judul(kepala[1]), kolom: {} };
      bagian.push(kini);
      buka = '';
      continue;
    }
    if (!kini || !baris || /^([-*_]\s*){3,}$/.test(baris)) { buka = ''; continue; }
    const isi = bersih(baris.replace(/^([-*•]|\d+[.)])\s+/, ''));
    const pasangan = isi.match(/^([A-Za-z]+)\s*:\s*(.*)$/);
    if (pasangan) {
      const k = pasangan[1].toLowerCase();
      if (!Object.hasOwn(EKSPRESI, k)) {
        asing.push(`${kini.judul}: ${pasangan[1]}`);
        buka = '';
        continue;
      }
      if (Object.hasOwn(kini.kolom, k)) kini.ganda = true;
      const nilai = tanpaIsi(pasangan[2]) ? '' : pasangan[2];
      kini.kolom[k] = [kini.kolom[k], nilai].filter(Boolean).join('; ');
      buka = k;
    } else if (buka) kini.kolom[buka] = [kini.kolom[buka], isi].filter(Boolean).join(' ');
  }
  for (const b of bagian) for (const k of Object.keys(b.kolom)) if (!b.kolom[k]) delete b.kolom[k];
  return { bagian: bagian.filter((b) => Object.keys(b.kolom).length), asing };
}

// Cocokkan tiap bagian dengan tokoh (ID, nama tampilan, lalu nama lengkap) dan satukan yang sama.
export function susunEkspresi(bagian, daftar) {
  const cocok = new Map();
  const lewat = [];
  for (const b of bagian) {
    const j = b.judul.trim().toLowerCase();
    const lengkap = daftar.filter((c) => (c.name || '').trim().toLowerCase() === j);
    const c = cocokkanTokoh(b.judul, daftar) ?? (j && lengkap.length === 1 ? lengkap[0] : null);
    if (!c) { lewat.push(b.judul || '(tanpa judul)'); continue; }
    const p = cocok.get(c.id) ?? { id: c.id, kolom: {}, ganda: false };
    p.ganda ||= !!b.ganda;
    for (const [k, v] of Object.entries(b.kolom)) {
      if (p.kolom[k]) p.ganda = true;
      p.kolom[k] = [p.kolom[k], v].filter(Boolean).join('; ');
    }
    cocok.set(c.id, p);
  }
  return { cocok: [...cocok.values()], lewat };
}
