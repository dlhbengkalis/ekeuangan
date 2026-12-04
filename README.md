# e-finance — DLH Kabupaten Bengkalis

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
| `web/` | Hasil build aplikasi (React) + `ek-adapter.js` (mengalihkan `/api/...` ke Supabase) + `config.js` |
| `supabase/setup.sql` | Skema database, kunci akses, fungsi `ekeuangan.set_admin` |
| `supabase/functions/ekeuangan-api/index.ts` | Edge Function (satu file, siap ditempel di editor Supabase) |

## Catatan

- Kode sumber React asli tidak tersedia; `web/assets/` adalah bundle hasil build yang identitasnya sudah
  disesuaikan. Perubahan tampilan besar sebaiknya dibuat dari kode sumber lalu di-build ulang.
- Endpoint API meniru server lokal `127.0.0.1:4120`: `/api/auth/*`, `/api/app`, `/api/penganggaran/dpa/...`,
  `/api/penatausahaan/bku/...`, `/api/admin/users/...`.
- Input manual (DPA, rekening, BKU) disimpan terpisah dari dokumen dasar; agregat ringkasan, program, bidang,
  PPTK, LRA, rekening, dan saldo BKU dihitung ulang setiap kali data dibuka. Resume BKU, SPM/SP2D, panjar,
  dan jenis belanja tetap mengikuti dokumen dasar.
