// Layar "Tempel catatan": tempel -> banding lama/baru -> pakai yang dicentang.
import { bacaCatatan, cocokkanTokoh, bacaEkspresi, susunEkspresi, KOLOM_CIRI, KOLOM_PENAMPILAN } from './catatan.js';
import { EKSPRESI } from './prompt.js';
import { CIRI, PENAMPILAN, kosong, penampilanBaru, kunciPenampilanBaru } from './model.js';
import { store, ubah } from './store.js';
import { el, tombol, layar, toast } from './ui.js';
import { ingat, potret } from './tokoh.js';

const LABEL = Object.fromEntries([...CIRI, ...PENAMPILAN].map(([k, l]) => [k, l]));
const BARU = '__baru__';

export function bukaTempelCatatan(idKartu, sesudah) {
  const halaman = layar('Tempel catatan');
  const kotak = el('textarea', { class: 'kotak-tempel', placeholder: 'Tempel jawaban Gemini di sini', spellcheck: 'false' });
  const salah = el('p', { class: 'bahaya', role: 'alert' });
  halaman.isi.append(kotak, salah, tombol('Baca', () => {
    const bagian = bacaCatatan(kotak.value, store.data.characters);
    if (!bagian.length) {
      salah.textContent = 'Tidak ada kolom yang bisa dibaca (atau semuanya "tidak terlihat").';
      return;
    }
    banding(bagian);
  }, 'utama lebar'));

  function banding(bagian) {
    const tokoh = store.data.characters;
    const pilihan = bagian.map((b) => {
      const cocok = b.judul ? cocokkanTokoh(b.judul, tokoh) : tokoh.find((c) => c.id === idKartu);
      return { b, id: cocok?.id ?? '', kunci: '', centang: new Set() };
    });

    function kartuBagian(p) {
      const wadah = el('div', { class: 'panel bagian' });
      const aturKunci = () => {
        const c = tokoh.find((x) => x.id === p.id);
        p.kunci = c?.appearances?.[0]?.key ?? BARU;
      };
      const lamaDari = (k) => {
        const c = tokoh.find((x) => x.id === p.id);
        const sumber = KOLOM_CIRI.includes(k) ? c?.traits : c?.appearances?.find((a) => a.key === p.kunci);
        return sumber?.[k] ?? '';
      };
      const aturCentang = () => {
        p.centang = new Set(p.id && !p.b.ganda ? Object.keys(p.b.kolom).filter((k) => kosong(lamaDari(k))) : []);
      };
      const baris = (k) => el('div', { class: 'banding' },
        el('label', { class: 'centang' },
          el('input', {
            type: 'checkbox', checked: p.centang.has(k),
            onchange: (e) => (e.target.checked ? p.centang.add(k) : p.centang.delete(k)),
          }),
          el('strong', {}, LABEL[k])),
        k === 'marks' ? el('p', { class: 'ket' }, 'Senyum dan raut wajah jangan dicatat di sini.') : '',
        el('div', { class: 'dua' },
          el('div', {}, el('span', { class: 'ket' }, 'Lama'),
            kosong(lamaDari(k)) ? el('p', { class: 'redup' }, 'Belum diisi') : el('p', {}, lamaDari(k))),
          el('div', {}, el('span', { class: 'ket' }, 'Baru'), el('p', {}, p.b.kolom[k]))));

      function gambar() {
        const c = tokoh.find((x) => x.id === p.id);
        const adaPenampilan = KOLOM_PENAMPILAN.some((k) => k in p.b.kolom);
        wadah.replaceChildren(
          el('h2', {}, p.b.judul || '(tanpa judul)'),
          p.b.ganda ? el('p', { class: 'peringatan', role: 'alert' },
            'Ada label yang muncul dua kali. Mungkin beberapa tokoh tergabung di sini. Periksa dulu; tidak ada yang dicentang.') : '',
          el('label', {}, 'Untuk tokoh', el('select', {
            value: p.id,
            onchange: (e) => { p.id = e.target.value; aturKunci(); aturCentang(); gambar(); },
          }, el('option', { value: '' }, '— Lewati —'),
          tokoh.map((t) => el('option', { value: t.id }, `${t.displayName || t.name || t.id} (${t.id})`)))),
          c && adaPenampilan ? el('label', {}, 'Penampilan untuk pakaian, aksesori, palet, senjata', el('select', {
            value: p.kunci,
            onchange: (e) => { p.kunci = e.target.value; aturCentang(); gambar(); },
          }, (c.appearances ?? []).map((a) => el('option', { value: a.key }, `${a.name || 'Tanpa nama'} (${a.key})`)),
          el('option', { value: BARU }, '+ Penampilan baru'))) : '',
          ...(c ? [...KOLOM_CIRI, ...KOLOM_PENAMPILAN].filter((k) => k in p.b.kolom).map(baris)
            : [el('p', { class: 'ket' }, pesanLewati(p))]),
        );
      }
      aturKunci();
      aturCentang();
      gambar();
      return wadah;
    }
    const pesanLewati = (p) => (p.b.judul && !cocokkanTokoh(p.b.judul, tokoh)
      ? 'Nama ini tidak cocok dengan tokoh mana pun. Pilih tokohnya, atau biarkan dilewati.'
      : 'Dilewati.');

    function pakai() {
      let jumlah = 0;
      const sudahDipotret = new Set();
      for (const p of pilihan) {
        const c = tokoh.find((x) => x.id === p.id);
        if (!c || !p.centang.size) continue;
        if (!sudahDipotret.has(c.id)) {
          ingat(c.id, potret(c.id));
          sudahDipotret.add(c.id);
        }
        let tampil = null;
        for (const k of p.centang) {
          if (KOLOM_CIRI.includes(k)) (c.traits ??= {})[k] = p.b.kolom[k];
          else {
            tampil ??= c.appearances?.find((a) => a.key === p.kunci);
            if (!tampil) {
              tampil = penampilanBaru(kunciPenampilanBaru(store.data, c));
              (c.appearances ??= []).push(tampil);
            }
            tampil[k] = p.b.kolom[k];
          }
          jumlah++;
        }
      }
      if (!jumlah) return toast('Belum ada yang dicentang.');
      ubah();
      halaman.tutup();
      sesudah();
      toast(`${jumlah} kolom diisi pada ${sudahDipotret.size} tokoh.`);
    }

    halaman.isi.replaceChildren(
      el('p', { class: 'ket' }, 'Centang yang mau dipakai. Belum ada yang berubah.'),
      ...pilihan.map(kartuBagian),
      tombol('Pakai yang dicentang', pakai, 'utama lebar'),
    );
    halaman.isi.scrollTop = 0;
  }
}

// Layar "Tempel ekspresi khas": hanya mengisi expressionNotes.
export function bukaTempelEkspresi(sesudah) {
  const halaman = layar('Tempel ekspresi khas');
  const kotak = el('textarea', { class: 'kotak-tempel', placeholder: '### id atau nama tokoh\nmarah: …\nsedih: …', spellcheck: 'false' });
  const salah = el('p', { class: 'bahaya', role: 'alert' });
  halaman.isi.append(kotak, salah, tombol('Baca', () => {
    const { bagian, asing } = bacaEkspresi(kotak.value);
    if (!bagian.length) {
      salah.textContent = 'Tidak ada yang bisa dibaca. Awali tiap tokoh dengan "### nama", lalu baris seperti "marah: …".';
      return;
    }
    banding(susunEkspresi(bagian, store.data.characters), asing);
  }, 'utama lebar'));

  function banding({ cocok, lewat }, asing) {
    const cari = (id) => store.data.characters.find((c) => c.id === id);
    const lamaDari = (p, k) => cari(p.id)?.expressionNotes?.[k] ?? '';
    for (const p of cocok) {
      p.centang = new Set(p.ganda ? [] : Object.keys(p.kolom).filter((k) => kosong(lamaDari(p, k))));
    }

    const baris = (p, k) => el('div', { class: 'banding' },
      el('label', { class: 'centang' },
        el('input', {
          type: 'checkbox', checked: p.centang.has(k),
          onchange: (e) => (e.target.checked ? p.centang.add(k) : p.centang.delete(k)),
        }),
        el('strong', {}, k[0].toUpperCase() + k.slice(1))),
      el('div', { class: 'dua' },
        el('div', {}, el('span', { class: 'ket' }, 'Lama'),
          kosong(lamaDari(p, k)) ? el('p', { class: 'redup' }, 'Belum diisi') : el('p', {}, lamaDari(p, k))),
        el('div', {}, el('span', { class: 'ket' }, 'Baru'), el('p', {}, p.kolom[k]))));

    const kartuTokoh = (p) => {
      const c = cari(p.id);
      return el('div', { class: 'panel bagian' },
        el('h2', {}, `${c.displayName || c.name || c.id} (${c.id})`),
        p.ganda ? el('p', { class: 'peringatan', role: 'alert' },
          'Ada ekspresi yang muncul dua kali. Periksa dulu; tidak ada yang dicentang.') : '',
        Object.keys(EKSPRESI).filter((k) => k in p.kolom).map((k) => baris(p, k)));
    };

    function pakai() {
      let jumlah = 0;
      let orang = 0;
      for (const p of cocok) {
        const c = cari(p.id);
        if (!c || !p.centang.size) continue;
        ingat(c.id, potret(c.id));
        for (const k of p.centang) (c.expressionNotes ??= {})[k] = p.kolom[k];
        jumlah += p.centang.size;
        orang++;
      }
      if (!jumlah) return toast('Belum ada yang dicentang.');
      ubah();
      halaman.tutup();
      sesudah?.();
      toast(`${jumlah} ekspresi diisi pada ${orang} tokoh.`);
    }

    halaman.isi.replaceChildren(...[
      lewat.length ? el('p', { class: 'peringatan', role: 'alert' }, `Dilewati karena tidak cocok dengan tokoh mana pun: ${lewat.join(', ')}.`) : '',
      asing.length ? el('p', { class: 'peringatan' }, `Baris ini bukan nama ekspresi, jadi tidak dipakai: ${asing.join('; ')}.`) : '',
      el('p', { class: 'ket' }, cocok.length ? 'Centang yang mau dipakai. Belum ada yang berubah.' : 'Tidak ada tokoh yang cocok.'),
      ...cocok.map(kartuTokoh),
      cocok.length ? tombol('Pakai yang dicentang', pakai, 'utama lebar') : '',
    ].filter(Boolean));
    halaman.isi.scrollTop = 0;
  }
}
