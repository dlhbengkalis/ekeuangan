# e-keuangan — DLH Kabupaten Bengkalis

Aplikasi internal pemantauan **DPA, SPJ, BKU, SPM/SP2D, dan LRA** Dinas Lingkungan Hidup Kabupaten Bengkalis.
Ini **bukan** aplikasi SIPD Kemendagri dan tidak terhubung ke server SIPD.

- Frontend statis (`web/`) → GitHub Pages di **https://ekeuangan.dlhbengkalis.id**
- Backend (`supabase/`) → Supabase Edge Function `ekeuangan-api` + Postgres (skema `ekeuangan`)
- Seluruh data anggaran hanya tersimpan di database Supabase dan hanya dapat dibaca setelah login.
  Repo ini publik dan **tidak boleh** memuat data anggaran, nama/NIP pejabat, atau kata sandi.

Panduan pemasangan: [DEPLOY.md](DEPLOY.md).

## Struktur

| Path | Isi |
| --- | --- |
| `web/` | Aplikasi web tanpa build step: `index.html`, `app.js`, `app.css`, `config.js` (URL API diisi GitHub Actions) |
| `supabase/setup.sql` | Skema database, kunci akses, fungsi `ekeuangan.set_admin` |
| `supabase/functions/ekeuangan-api/index.ts` | Edge Function (satu file, siap ditempel di editor Supabase) |

## Catatan

- Menu: Dashboard, DPA, BKU (tabel input), RFK (tabel input realisasi fisik & keuangan per sub kegiatan),
  Katalog Laporan, Laporan RFK, Pengguna. Setiap laporan dicetak lewat pratinjau A4/F4 (simpan sebagai PDF dari browser).
- Tabel input RFK menyimpan nilai kumulatif s.d. akhir bulan per sub kegiatan (`ekeuangan.rfk_input`); kunci baris
  mengikuti urutan program.kegiatan.sub kegiatan pada dokumen RFK yang dimuat.
- Endpoint API meniru server lokal `127.0.0.1:4120`: `/api/auth/*`, `/api/app`, `/api/penganggaran/dpa/...`,
  `/api/penatausahaan/bku/...`, `/api/admin/users/...`.
- Input manual (DPA, rekening, BKU) disimpan terpisah dari dokumen dasar; agregat ringkasan, program, bidang,
  PPTK, LRA, rekening, dan saldo BKU dihitung ulang setiap kali data dibuka. Resume BKU, SPM/SP2D, panjar,
  dan jenis belanja tetap mengikuti dokumen dasar.
