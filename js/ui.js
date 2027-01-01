// Pembuat elemen, layar tumpuk (tombol kembali HP), dialog, dan toast.
// Semua teks data masuk lewat textContent, tidak pernah sebagai HTML.
export function el(tag, atribut = {}, ...anak) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atribut)) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  // <select> baru bisa diberi nilai sesudah opsinya ada.
  e.append(...anak.flat(Infinity).filter((a) => a !== null && a !== undefined && a !== false));
  if (tag === 'select' && atribut.value !== undefined) e.value = atribut.value;
  return e;
}

export const tombol = (teks, onclick, kelas = '') => el('button', { type: 'button', class: kelas, onclick }, teks);

// ---------- Layar tumpuk ----------
// Tiap layar punya satu entri riwayat, supaya tombol kembali menutup layar teratas.
const tumpuk = [];
let dalam = 0;
let menungguMundur = false;
let terjadwal = false;

function selaraskan() {
  terjadwal = false;
  if (menungguMundur) return;
  while (dalam < tumpuk.length) history.pushState({ wb: ++dalam }, '');
  if (dalam > tumpuk.length) {
    menungguMundur = true;
    history.go(tumpuk.length - dalam);
  }
}
// Ditunda sebentar: tutup lalu buka berurutan tidak mengacaukan riwayat.
function jadwalkan() {
  if (!terjadwal) { terjadwal = true; setTimeout(selaraskan, 0); }
}

addEventListener('popstate', (e) => {
  dalam = e.state?.wb ?? 0;
  if (menungguMundur) menungguMundur = false;
  else while (tumpuk.length > dalam) tumpuk.pop().lepas();
  jadwalkan();
});

// Selesai bila riwayat tombol kembali sudah cocok dengan layar yang terbuka (paling lama 1 detik).
export async function riwayatTenang() {
  for (let i = 0; i < 50 && (terjadwal || menungguMundur || dalam !== tumpuk.length); i++) await new Promise((ok) => setTimeout(ok, 20));
}

export function mulaiRiwayat() {
  dalam = history.state?.wb ?? 0;
  jadwalkan();
}

function pasang(simpul, saatTutup) {
  const lapis = {
    simpul,
    lepas() {
      simpul.remove();
      saatTutup?.();
    },
    tutup() {
      const i = tumpuk.indexOf(lapis);
      if (i < 0) return;
      tumpuk.splice(i, 1);
      lapis.lepas();
      jadwalkan();
    },
  };
  tumpuk.push(lapis);
  document.getElementById('lapisan').append(simpul);
  jadwalkan();
  return lapis;
}

export function tutupSemua() {
  while (tumpuk.length) tumpuk.pop().lepas();
  jadwalkan();
}

// Layar penuh dengan kepala "Kembali".
export function layar(judulAwal, { saatTutup, kanan } = {}) {
  const judul = el('h1', {}, judulAwal);
  const isi = el('div', { class: 'isi' });
  let lapis;
  const simpul = el('section', { class: 'layar' },
    el('header', {}, tombol('‹ Kembali', () => lapis.tutup()), judul, kanan),
    isi);
  lapis = pasang(simpul, saatTutup);
  return { isi, judul, tutup: lapis.tutup };
}

// aksi: [{ label, nilai, kelas, cek }]. cek() mengembalikan false supaya dialog tetap terbuka.
export function dialog(judul, isi, aksi) {
  return new Promise((selesai) => {
    let hasil = null;
    let lapis;
    const simpul = el('div', { class: 'tirai' },
      el('div', { class: 'dialog panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': judul },
        el('h2', {}, judul),
        el('div', { class: 'dialog-isi' }, isi),
        el('div', { class: 'aksi' }, aksi.map((a) => tombol(a.label, () => {
          if (a.cek && a.cek() === false) return;
          hasil = a.nilai;
          lapis.tutup();
        }, a.kelas)))));
    lapis = pasang(simpul, () => selesai(hasil));
  });
}

export function toast(pesan, { aksi, saatAksi, lama = 4000 } = {}) {
  const wadah = document.getElementById('toast');
  const t = el('div', { class: 'toast panel' }, el('span', {}, pesan));
  const buang = () => { clearTimeout(jam); t.remove(); };
  if (aksi) t.append(tombol(aksi, () => { buang(); saatAksi(); }, 'utama'));
  const jam = setTimeout(buang, lama);
  wadah.append(t);
}

let keTokoh = () => {};
export const aturKeTokoh = (f) => { keTokoh = f; };
// Halaman yang butuh kartu dulu: pesan dan tombol ke tab Tokoh.
export function belumAdaKartu(pesan) {
  return el('div', { class: 'panel bagian' }, el('p', {}, pesan),
    el('button', { type: 'button', class: 'utama lebar', onclick: () => keTokoh() }, 'Buka tab Tokoh'));
}
