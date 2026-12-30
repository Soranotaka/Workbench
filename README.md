# Workbench
HIDUP JOKOWI


Alat bantu pribadi: kartu tokoh game (WB-1) dan penyusun prompt gambar (WB-2). Susun dan daftar Aset menyusul.

## Membuka
GitHub → Settings → Pages → "Deploy from a branch" → `main`, folder `/ (root)`.
Alamatnya berakhiran `/Workbench/` (W besar).

## Data
- Tersimpan di browser HP: IndexedDB `wb_main`, localStorage `wb_tab`.
- **Menghapus data situs di browser menghapus data Workbench dan save game sekaligus.** Simpan backup dulu.
- Jangan memasukkan data tokoh asli ke repo ini.
- Backup utama berupa gambar PNG: "Simpan backup (gambar)", lalu "Cek gambar backup". Jangan diedit, diperkecil, atau dikirim lewat aplikasi yang memampatkan foto.
- "Kolom belum diisi" tidak menghitung Catatan, Pengecualian ciri tetap, "Terhubung ke", dan Ekspresi khas.
- Ekspresi khas bisa ditempel sekaligus: `### id_atau_nama`, lalu baris seperti `marah: teks`.
- "Batalkan perubahan terakhir" berlaku selama halaman belum dimuat ulang.

## Berkas
HTML, CSS, dan ES Modules biasa, tanpa build. `js/model.js` (skema, validasi, gabung/ganti),
`js/catatan.js` (pembaca catatan Gemini), `js/store.js` + `js/db.js` (simpan otomatis),
`js/gambar.js` (backup <-> piksel) + `js/berkas.js` (canvas, unduh, galeri),
`js/preset.js` (preset bawaan + ubahan), `js/prompt.js` (penyusun prompt), `js/tab-prompt.js`, `js/atur-preset.js`,
`js/tokoh.js`, `js/tempel.js`, `js/backup.js`, `js/ui.js`, `js/app.js`.

## Uji
`npm test` (Node bawaan, tanpa paket tambahan).
