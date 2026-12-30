import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaCatatan, cocokkanTokoh } from '../js/catatan.js';

const BARIS = `### Arka
Tubuh: Tinggi ramping
Rambut (warna, panjang, gaya): Hitam, pendek: acak
Mata (warna, bentuk): Cokelat
Kulit: Sawo matang
Ciri khas: Tidak terlihat.
Pakaian (dari dalam ke luar, dengan warna): Kaus putih, jaket biru
Aksesori: tidak ada
Palet (3-5 warna utama): biru, putih
Senjata yang terlihat: Tidak ada senjata`;

const TABEL = `Berikut hasilnya:

### 1. Arka
| Aspek | Deskripsi |
| :--- | :--- |
| **Tubuh** | Tinggi ramping |
| **Rambut** | Hitam |
| **Palet Warna** | Biru<br>Putih |
| **Senjata yang Terlihat** | Tidak terlihat |

### 2. **Bima**
| Aspek | Deskripsi |
|---|---|
| Kulit | Cerah |
| Pakaian | Jubah hijau |`;

test('bentuk baris, satu tokoh', () => {
  assert.deepEqual(bacaCatatan(BARIS), [{
    judul: 'Arka',
    kolom: {
      body: 'Tinggi ramping', hair: 'Hitam, pendek: acak', eyes: 'Cokelat', skin: 'Sawo matang',
      clothing: 'Kaus putih, jaket biru', palette: 'biru, putih',
    },
  }]);
});

test('bentuk baris, banyak tokoh, butir bertingkat, dan penutup diabaikan', () => {
  const h = bacaCatatan(`${BARIS}\n\n### Bima\n**Tubuh:** Kekar\n**Pakaian:**\n- Atas: kemeja\n- Bawah: celana\n\nSemoga membantu!`);
  assert.equal(h.length, 2);
  assert.deepEqual(h[1], { judul: 'Bima', kolom: { body: 'Kekar', clothing: 'Atas: kemeja; Bawah: celana' } });
});

test('daftar berbutir: label tak dikenal tidak menempel ke kolom sebelumnya', () => {
  const [b] = bacaCatatan('### Arka\n- **Kulit:** Cerah\n- **Ekspresi:** senyum');
  assert.deepEqual(b.kolom, { skin: 'Cerah' });
});

test('bentuk tabel, satu dan banyak tokoh', () => {
  const h = bacaCatatan(TABEL);
  assert.deepEqual(h, [
    { judul: 'Arka', kolom: { body: 'Tinggi ramping', hair: 'Hitam', palette: 'Biru; Putih' } },
    { judul: 'Bima', kolom: { skin: 'Cerah', clothing: 'Jubah hijau' } },
  ]);
  assert.equal(bacaCatatan(TABEL.split('### 2.')[0]).length, 1);
});

test('tanpa judul, dan teks tak berguna', () => {
  assert.deepEqual(bacaCatatan('Tubuh: Kecil'), [{ judul: '', kolom: { body: 'Kecil' } }]);
  assert.deepEqual(bacaCatatan('halo\napa kabar'), []);
});

test('cocokkan nama tampilan atau ID tanpa membedakan huruf besar', () => {
  const daftar = [{ id: 'arka', displayName: 'Arka' }, { id: 'b1', displayName: 'Kembar' }, { id: 'b2', displayName: 'Kembar' }];
  assert.equal(cocokkanTokoh('ARKA', daftar).id, 'arka');
  assert.equal(cocokkanTokoh('B1', daftar).id, 'b1');
  assert.equal(cocokkanTokoh('kembar', daftar), null);
  assert.equal(cocokkanTokoh('Zed', daftar), null);
});
