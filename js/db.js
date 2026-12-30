// IndexedDB "wb_main": satu gudang kunci-nilai.
let dbJanji;

function buka() {
  dbJanji ??= new Promise((ok, gagal) => {
    const r = indexedDB.open('wb_main', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      ok(r.result);
    };
    r.onerror = () => gagal(r.error);
  });
  return dbJanji;
}

export async function ambil(...kunci) {
  const db = await buka();
  return new Promise((ok, gagal) => {
    const tx = db.transaction('kv', 'readonly');
    const hasil = kunci.map((k) => tx.objectStore('kv').get(k));
    tx.oncomplete = () => ok(hasil.map((r) => r.result));
    tx.onerror = tx.onabort = () => gagal(tx.error);
  });
}

// Menulis beberapa kunci sekaligus (semua atau tidak sama sekali).
// Ditolak bila "rev" tersimpan berbeda, artinya tab lain sudah menulis.
export async function tulis(revDiharapkan, buatIsi) {
  const db = await buka();
  return new Promise((ok, gagal) => {
    const tx = db.transaction('kv', 'readwrite');
    const toko = tx.objectStore('kv');
    let bentrok = false;
    const r = toko.get('meta');
    r.onsuccess = () => {
      if ((r.result?.rev ?? 0) !== revDiharapkan) {
        bentrok = true;
        tx.abort();
        return;
      }
      for (const [k, v] of Object.entries(buatIsi())) toko.put(v, k);
    };
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => gagal(bentrok ? Object.assign(new Error('bentrok'), { bentrok: true }) : tx.error);
  });
}

// Menulis kunci di luar data utama (draf Susun) tanpa menyentuh "rev". Nilai undefined berarti dihapus.
export async function tulisLepas(isi) {
  const db = await buka();
  return new Promise((ok, gagal) => {
    const tx = db.transaction('kv', 'readwrite');
    for (const [k, v] of Object.entries(isi)) {
      if (v === undefined) tx.objectStore('kv').delete(k);
      else tx.objectStore('kv').put(v, k);
    }
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => gagal(tx.error);
  });
}
