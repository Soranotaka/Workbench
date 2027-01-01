# Workbench
HIDUP JOKOWI


Alat bantu pribadi: kartu tokoh game (WB-1) penyusun prompt gambar (WB-2), penyusun lembar jalan dan potret (WB-3a, WB-3b), daftar aset (WB-4), lembar tempur (WB-5), daftar suara (WB-7a), pembuat efek suara (WB-7b), dan perapi serta perekam suara (WB-7c).

## Membuka
GitHub → Settings → Pages → "Deploy from a branch" → `main`, folder `/ (root)`.
Alamatnya berakhiran `/Workbench/` (W besar).

## Game
- Satu Workbench berisi banyak game. Nama game yang dibuka ada di atas semua tab; tombol "Ganti" membuka daftar game.
- Data lama menjadi milik "Menara Aeterna" (id `menara_aeterna`) dan tetap di tempatnya. Game ini bisa diganti nama, tidak bisa dihapus.
- Game baru hanya menyalin preset, batas suara, dan aturan game dari game lain.
- Backup dibuat per game. Nama game ada di nama berkas dan di dalam backup, jadi tidak bisa digabung ke game yang salah. Backup lama tanpa keterangan game dianggap milik Menara Aeterna.

## Aturan game
- Layar Game → "Aturan game" (untuk game yang sedang dibuka): kelompok tokoh, nama atau tampil-tidaknya kolom Zona dan Guild, ukuran sel tempur dan jurus, batas ukuran berkas, awalan nama berkas, dan kode pekerjaan.
- Bawaannya angka Menara Aeterna (`js/aturan.js`). Yang disimpan hanya yang berbeda, di `data.settings.aturan`, jadi ikut backup.
- Kelompok yang masih dipakai tokoh tidak bisa dihapus. Ukuran sel baru hanya untuk lembar tempur yang belum punya draf.
- Kolom "Frame jalan" di kartu tokoh menentukan jalan 4 atau 6 frame (kosong = 4).
- Sama untuk semua game: susunan baris dan kolom lembar tempur, lembar jalan sel 128, potret 512×512, ekspresi, dan pose.

## Data
- Tersimpan di browser HP: satu IndexedDB per game (`wb_main` untuk Menara Aeterna, `wb_game_<id>` untuk yang lain), localStorage `wb_tab`, `wb_game` (game terakhir), dan `wb_prompt` (per game).
- Daftar game ada di `wb_main` kunci `daftar_game`, ditulis tanpa menaikkan `rev`. `wbVersion` tetap 1.
- **Menghapus data situs di browser menghapus data Workbench dan save game sekaligus.** Simpan backup dulu.
- Jangan memasukkan data tokoh asli ke repo ini.
- Backup utama berupa gambar PNG: "Simpan backup (gambar)", lalu "Cek gambar backup". Jangan diedit, diperkecil, atau dikirim lewat aplikasi yang memampatkan foto.
- "Kolom belum diisi" tidak menghitung Catatan, Pengecualian ciri tetap, "Terhubung ke", dan Ekspresi khas.
- Ekspresi khas bisa ditempel sekaligus: `### id_atau_nama`, lalu baris seperti `marah: teks`.
- "Batalkan perubahan terakhir" berlaku selama halaman belum dimuat ulang.

## Aset
- Kode pekerjaan dibaca dari awal catatan aset (`PT-A01` sampai `PT-D27`).
- "Yang harus dibuat berikutnya" dan "Sisa" hanya menghitung aset dengan kebutuhan "diperlukan".

## Susun
- Draf tersimpan di basis data game, kunci `susun` dan `susun:<id gambar>`. Tidak ikut backup dan tidak menaikkan `rev`.
- Kepala di x 64, kaki di y 120, tinggi 96 px. Bisa diubah lewat teks preset jalan: "setara 96 px", "kepala di x 64", "kaki di y 120".
- Tinggi 96 px dihitung per arah, jadi arah yang sudah jadi tidak berubah saat arah lain diisi.

- Draf baru mulai dari arah kanan. Gambar 2 baris atau lebih dipotong per baris, lalu per kolom.
- "Bersihkan" menyala pada draf baru; draf lama tetap seperti semula sampai dicentang.

## Lembar tempur
- Aturan bawaan ukuran, baris, nama berkas, dan batas ada di satu tabel: `js/format.js`. Ukuran sel, batas KB, dan awalan nama bisa diubah per game.
- Satu draf per jenis, pemilik, dan penampilan: basis data game, kunci `tempur:<jenis>:<id>:<penampilan>`, gambarnya di `susun:<id gambar>`. Tidak ikut backup, termasuk titik serang.
- Tinggi tubuh diukur pada baris pertama yang berisi. Antar gambar sumber: tokoh disamakan lewat lebar kepala, monster lewat luas tubuh.
- Nama berkas monster selalu berawalan `mon_`; ditambahkan bila ID-nya belum memakainya. 1 KB = 1000 byte.

## Potret
- Kanvas 512×512: garis mata y 185, tengah mata x 247, tinggi kepala 220 px. Kualitas WebP diturunkan sampai ≤120 KB (120.000 byte).
- Kolom opsional pada penampilan (ikut backup): `portraitNormal` = `{ w, h, scale, x, y, points }` dan `skinNo`. Disimpan saat `normal` disimpan.
- Gambar `normal` terakhir untuk pembanding ada di basis data game, kunci `potret:<id>:<penampilan>`, tidak ikut backup.

## Ikon di layar utama
- Di Chrome HP: menu ⋮, lalu "Tambahkan ke layar utama" atau "Instal aplikasi". Namanya "Blue sky".
- Hanya `manifest.webmanifest` dan gambar di `ikon/`. Tanpa service worker (bentrok dengan cache game), jadi tetap butuh internet seperti sebelumnya.
- `ikon/ikon.svg` adalah sumber gambar; `maskable-512.png` awannya diperkecil ke 80% supaya tidak terpotong.

## Suara
- Tab Suara, bagian Daftar: kebutuhan suara per game. Berkas suara tidak disimpan di alat.
- Buat efek (dari tab Suara, atau "Buat sendiri" pada kebutuhan jenis Efek): delapan macam bunyi, disimpan sebagai `.ogg` Opus mono. Resepnya (`resep`: versi, macam, angka acak, empat geseran) disimpan pada kebutuhan, jadi ikut backup dan bisa dibunyikan lagi. Mengubah isi `js/efek.js` mengubah bunyi resep lama.
- Suara buatan sendiri (punya resep, tanpa pembuat, lisensi, dan tautan) tidak masuk "Salin kredit".
- Masuk data utama game, jadi ikut backup: `sounds`, `soundTypes` (jenis pencarian tambahan), `soundLimits` (batas per jenis). Semuanya boleh tidak ada.
- Rapikan dan rekam (dari tab Suara atau dari satu kebutuhan): berkas dipilih hanya lewat `showOpenFilePicker` (`<input type=file>` menutup Chrome di HP), atau direkam. Potong, pudar, samakan keras (puncak, atau LUFS bila batas jenisnya punya `lufs`), sambung ulang, lalu simpan `.ogg` Opus mono. Laju bit diturunkan (64 ke paling rendah 24 kbps) supaya muat di batas. Lagu hanya diperiksa dan dicatat.
- Rekaman sendiri (sumber "Rekaman sendiri", tanpa pembuat, lisensi, dan tautan) juga tidak masuk "Salin kredit".
- "Tempel daftar": satu baris `kode, nama, jenis` (pemisah tab, `|`, `;`, atau koma). Baris yang tidak terbaca ditampilkan, tidak ditebak.
- "Salin kredit": suara berstatus "Sudah ada bahan" atau "Selesai", ditambah semua CC-BY.
- "Cari di web" hanya membuka halaman pencarian Freesound (disaring CC0), OpenGameArt, dan Openverse. Format alamatnya ada di `alamatCari` (`js/suara.js`).

## Berkas
HTML, CSS, dan ES Modules biasa, tanpa build. `js/model.js` (skema, validasi, gabung/ganti),
`js/aturan.js` (aturan per game) + `js/layar-aturan.js` (layarnya),
`js/game.js` (daftar game, pemilik backup) + `js/layar-game.js` (nama game, layar Game, pindah game),
`js/catatan.js` (pembaca catatan Gemini), `js/store.js` + `js/db.js` (simpan otomatis),
`js/gambar.js` (backup <-> piksel) + `js/berkas.js` (canvas, unduh, galeri),
`js/preset.js` (preset bawaan + ubahan), `js/prompt.js` (penyusun prompt), `js/tab-prompt.js`, `js/atur-preset.js`,
`js/sprite.js` (potong, ukur, tempatkan), `js/draf.js` (draf Susun), `js/pratinjau.js`, `js/tab-susun.js`,
`js/format.js` (aturan lembar tempur), `js/tempur.js` (potong kisi, skala, letak), `js/tab-tempur.js`, `js/alat-susun.js` (bagian layar bersama),
`js/potret.js` (penempatan dan pemeriksaan potret), `js/tab-potret.js`,
`js/aset.js` (urutan dan hitungan aset), `js/tab-aset.js`,
`js/suara.js` (daftar suara, tempelan, kredit, alamat pencarian), `js/tab-suara.js`,
`js/efek.js` (resep -> sampel suara), `js/ogg.js` (pembungkus .ogg), `js/audio.js` (putar dan buat .ogg), `js/tab-efek.js`,
`js/rapi.js` (olah sampel), `js/tab-rapi.js`,
`js/tokoh.js`, `js/tempel.js`, `js/backup.js`, `js/ui.js`, `js/app.js`.

## Uji
`npm test` (Node bawaan, tanpa paket tambahan).
