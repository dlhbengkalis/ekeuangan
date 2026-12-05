# Deploy e-keuangan ke ekeuangan.dlhbengkalis.id

Pola sama dengan SIKPSN dan e-outsourcing: **frontend statis di GitHub Pages** + **backend Supabase (Edge Function + Postgres)**,
domain dari Hostinger.

```
Browser ── https://ekeuangan.dlhbengkalis.id (GitHub Pages, repo dlhbengkalis/ekeuangan)
   │  fetch + header X-Ekeuangan-Session (token sesi 8 jam)
   ▼
Supabase Edge Function  ekeuangan-api  ──►  Postgres, skema ekeuangan
                                             (dokumen DPA/SPJ dasar + input manual + akun pengguna)
```

## 1. Supabase (akun baru, proyek gratis sendiri)

1. Masuk ke <https://supabase.com> dengan **akun yang berbeda** dari perencanadlhbengkalis@gmail.com
   (akun itu sudah memakai 2 proyek gratis: e-outsourcing dan e-retribusi).
2. **New organization** → paket **Free** → **New project**
   - Name: `ekeuangan`
   - Region: **Southeast Asia (Singapore)**
   - Simpan kata sandi database di tempat aman.
3. Tunggu status proyek **Healthy**.
4. **SQL Editor** → New query → tempel seluruh isi `supabase/setup.sql` → **Run**.
5. **SQL Editor** → New query → tempel isi file **`ekeuangan-seed-data.sql`** (dikirim terpisah, ada di folder Downloads;
   file ini berisi data anggaran riil dan **tidak ada di GitHub**) → **Run**.
   Hasil: `Data dasar dimuat: 31 sub kegiatan, 85 baris BKU`.
6. Buat akun administrator (ganti nilainya, kata sandi minimal 8 karakter):
   ```sql
   select ekeuangan.set_admin('herman', 'KATA-SANDI-KUAT', 'HERMAN, SE., MM', 'Perencana');
   ```
   Akun lain (Bendahara, PPTK, Pimpinan) dibuat dari menu **Manajemen Pengguna** setelah login.
7. **Edge Functions** → **Deploy a new function** → **Via Editor**
   - Nama fungsi: `ekeuangan-api`
   - Ganti seluruh isi editor dengan `supabase/functions/ekeuangan-api/index.ts` → **Deploy function**.
8. Buka fungsi `ekeuangan-api` → **Details/Settings** → matikan **Enforce JWT Verification** → **Save**.
   (Fungsi memakai sesi sendiri; tanpa langkah ini semua permintaan ditolak 401.)
9. Uji di browser: `https://<PROJECT-REF>.supabase.co/functions/v1/ekeuangan-api/api/health`
   → harus tampil `{"ok":true, ...}`.
   Uji kunci data: `.../ekeuangan-api/api/app` → harus `401` (data tidak terbuka tanpa login).

Opsional (Edge Functions → Secrets):

| Secret | Fungsi |
| --- | --- |
| `ALLOWED_ORIGINS` | daftar origin yang diizinkan (default: `https://ekeuangan.dlhbengkalis.id` + localhost) |

## 2. GitHub Pages

1. Repo `dlhbengkalis/ekeuangan` sudah **Public** (syarat GitHub Pages gratis untuk organisasi).
   Jangan pernah meng-commit file data (`*seed-data*.sql`, `*export*.json`) — sudah di-*ignore*.
2. **Settings → Secrets and variables → Actions → Variables → New repository variable**
   - Name: `EKEUANGAN_API_BASE`
   - Value: `https://<PROJECT-REF>.supabase.co/functions/v1/ekeuangan-api`
3. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. **Actions → Deploy GitHub Pages → Run workflow** (berikutnya otomatis setiap push ke `web/`).
5. **Settings → Pages → Custom domain**: `ekeuangan.dlhbengkalis.id` → Save → centang **Enforce HTTPS** setelah sertifikat terbit.

## 3. DNS Hostinger

hPanel → Domain `dlhbengkalis.id` → **DNS / Nameservers** → Add record (sama seperti `sikpsn` dan `eoutsourcing`):

| Type | Name | Target | TTL |
| --- | --- | --- | --- |
| CNAME | `ekeuangan` | `dlhbengkalis.github.io` | 300 |

## 4. Memperbarui data

- **Dokumen dasar baru** (mis. SPJ bulan berikutnya): ekspor ulang dari aplikasi lokal, buat ulang `ekeuangan-seed-data.sql`,
  jalankan di SQL Editor. Input manual (DPA/rekening/BKU) dan akun pengguna tidak terhapus — periksa apakah input manual
  sudah tercakup di dokumen baru agar tidak terhitung ganda.
- **Kode Edge Function**: ubah `supabase/functions/ekeuangan-api/index.ts`, lalu tempel ulang seluruh isinya di editor Supabase.

## 4b. Input BKU per baris (IBKU) dan menu Perjalanan Dinas (SPPD)

Urutan pemasangan (setelah langkah 1–3):

1. Supabase → SQL Editor: jalankan `supabase/setup.sql`, lalu `supabase/ibku.sql` (tabel `bku_line`, `sppd`, kolom `settings.ibku_opening`). Lalu jalankan `supabase/dpa2.sql` (tabel `ibku_periode`, `dpa_override`, `dpa_rincian`: Tambah Periode BKU, edit/hapus DPA, rincian objek belanja).
2. Deploy ulang Edge Function `ekeuangan-api` (`supabase/functions/ekeuangan-api/index.ts`).
3. Impor baris IBKU dari Excel (data keuangan, **jangan di-commit**; file `*ibku-seed*` sudah di-ignore):
   `python3 tools/ibku_seed.py "<file>.xlsm" /tmp/ekeuangan-ibku-seed` → jalankan `.sql` hasilnya di SQL Editor.
4. (Opsional) Login sebagai admin → `POST /api/penatausahaan/ibku/kunci-saldo-awal` menyalin saldo panjar dokumen dasar sebagai saldo awal tetap (dokumen dasar = saldo sebelum bulan IBKU pertama). Tidak wajib selama dokumen dasar tidak diganti.
5. Publikasikan `web/` (GitHub Pages).

Cara kerja: menu **BKU** berisi baris yang sama dengan sheet `IBKU` (M/K, kategori, kode DPA/belanja, SPM/SP2D, pajak, rekanan). Seluruh laporan (BKU, Realisasi, SPJ, pajak, resume) dihitung dari baris tersebut; dokumen dasar hanya dipakai untuk saldo awal. Entri SPPD ada di menu **Perjalanan Dinas** (terpisah; tidak memengaruhi laporan keuangan).

Uji: `node --experimental-strip-types test/ibku.test.mjs <ibku-seed.json>` (membandingkan dengan angka Excel September 2026).

Catatan/keterbatasan — **perlu direviu bendahara dan regulasi terbaru**:
- Resume gabungan Penerimaan/Pengeluaran belum persis sama dengan Excel (selisih sekitar Rp1,6 juta, penyebab belum teridentifikasi).
- Aturan BPP (panjar/Transaksi Belanja) diturunkan dari data, bukan dari rumus Excel.
- Komponen saldo tunai/bank/panjar/pajak memakai asumsi; cocokkan dengan buku kas resmi.

## 5. Keamanan

- Data anggaran, nama, dan NIP pejabat hanya ada di database Supabase; skema `ekeuangan` tidak diekspos ke Data API dan
  RLS aktif tanpa policy. Hanya Edge Function (koneksi database langsung) yang membaca/menulis.
- Kata sandi disimpan sebagai hash bcrypt (pgcrypto); token sesi disimpan sebagai hash SHA-256 dan kedaluwarsa 8 jam.
- Hak tulis DPA/BKU: peran **Administrator** dan **Bendahara Pengeluaran**. PPTK dan Pimpinan hanya membaca.
- Situs memakai `noindex` dan `robots.txt` agar tidak diindeks mesin pencari.
- Aplikasi ini bukan SIPD. Jangan gunakan kata sandi SIPD untuk akun e-keuangan.
