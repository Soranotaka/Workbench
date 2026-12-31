// IndexedDB: tiap game satu basis data berisi satu gudang kunci-nilai "kv". "wb_main" milik Menara Aeterna.
let namaAktif = 'wb_main';
let dbJanji;

function bukaDb(nama) {
  return new Promise((ok, gagal) => {
    const r = indexedDB.open(nama, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      ok(r.result);
    };
    r.onerror = () => gagal(r.error);
  });
}

// Basis data game yang sedang dibuka. Ditetapkan sekali saat halaman dimuat, sebelum dipakai,
// supaya dua tab yang membuka game berbeda tidak saling menulis.
export function tetapkan(nama) {
  if (dbJanji) throw new Error('Basis data sudah dipakai.');
  namaAktif = nama;
}

const buka = () => (dbJanji ??= bukaDb(namaAktif));

// Tulisan yang belum selesai, supaya pindah game bisa menunggunya.
const berjalan = new Set();
function lacak(janji) {
  berjalan.add(janji);
  const lepas = () => berjalan.delete(janji);
  janji.then(lepas, lepas);
  return janji;
}
export const selesaiSemua = () => Promise.allSettled([...berjalan]);

function baca(db, kunci) {
  return new Promise((ok, gagal) => {
    const tx = db.transaction('kv', 'readonly');
    const hasil = kunci.map((k) => tx.objectStore('kv').get(k));
    tx.oncomplete = () => ok(hasil.map((r) => r.result));
    tx.onerror = tx.onabort = () => gagal(tx.error);
  });
}

// Satu transaksi tulis: semua atau tidak sama sekali.
function transaksi(db, isi) {
  return new Promise((ok, gagal) => {
    const tx = db.transaction('kv', 'readwrite');
    let salah = null;
    isi(tx.objectStore('kv'), (e) => { salah = e; tx.abort(); });
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => gagal(salah ?? tx.error);
  });
}

export async function ambil(...kunci) {
  return baca(await buka(), kunci);
}

// Menulis beberapa kunci sekaligus. Ditolak bila "rev" tersimpan berbeda, artinya tab lain sudah menulis.
export function tulis(revDiharapkan, buatIsi) {
  return lacak(buka().then((db) => transaksi(db, (toko, batal) => {
    const r = toko.get('meta');
    r.onsuccess = () => {
      if ((r.result?.rev ?? 0) !== revDiharapkan) {
        batal(Object.assign(new Error('bentrok'), { bentrok: true }));
        return;
      }
      for (const [k, v] of Object.entries(buatIsi())) toko.put(v, k);
    };
  })));
}

// Menulis kunci di luar data utama (draf Susun) tanpa menyentuh "rev". Nilai undefined berarti dihapus.
export function tulisLepas(isi) {
  return lacak(buka().then((db) => transaksi(db, (toko) => {
    for (const [k, v] of Object.entries(isi)) {
      if (v === undefined) toko.delete(k);
      else toko.put(v, k);
    }
  })));
}

// ---------- Basis data menurut nama (daftar game dan isi game lain): dibuka, dipakai, ditutup ----------
async function sebentar(nama, kerja) {
  const db = await bukaDb(nama);
  try {
    return await kerja(db);
  } finally {
    db.close();
  }
}

export const ambilDari = (nama, ...kunci) => sebentar(nama, (db) => baca(db, kunci));

// Baca lalu tulis satu kunci dalam satu transaksi. fungsi boleh melempar untuk membatalkan.
export const ubahDi = (nama, kunci, fungsi) => lacak(sebentar(nama, (db) => transaksi(db, (toko, batal) => {
  const r = toko.get(kunci);
  r.onsuccess = () => {
    try {
      toko.put(fungsi(r.result), kunci);
    } catch (e) {
      batal(e);
    }
  };
})));

const hanyaGameTambahan = (nama) => {
  if (!nama.startsWith('wb_game_')) throw new Error(`"${nama}" tidak boleh dikosongkan.`);
};

// Mengganti seluruh isi basis data game tambahan.
export function isiUlang(nama, isi) {
  hanyaGameTambahan(nama);
  return lacak(sebentar(nama, (db) => transaksi(db, (toko) => {
    toko.clear();
    for (const [k, v] of Object.entries(isi)) toko.put(v, k);
  })));
}

export function hapusDb(nama) {
  hanyaGameTambahan(nama);
  return lacak(new Promise((ok, gagal) => {
    const r = indexedDB.deleteDatabase(nama);
    r.onsuccess = () => ok();
    r.onerror = () => gagal(r.error);
  }));
}
