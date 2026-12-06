# Analisis Laporan BP/BPP (format BP_BPP.zip) — catatan kerja

Sumber: `BP_BPP.zip` (31 PDF, A4 tegak, font Inter) dan `BP_Oktober_2026_DLH_APBD-P.xlsm`.

## Temuan pencocokan Oktober 2026 (BP, sheet BKU)
- Total BKU BP + BPP di Excel: penerimaan 4.658.990.344 / pengeluaran 5.885.457.219 / saldo akhir 11.971.340.
- Data IBKU yang diimpor menghasilkan saldo akhir yang sama. Selisih hanya pada kolom jumlah:
  1. Baris BKU/DLH-B02/2026/1520-1521 (Zakat atas TPP PNS): sheet IBKU = 10.874.723, sheet BKU (nilai statis) = 10.790.300 → selisih 84.423 di kedua sisi (sheet BKU belum disegarkan).
  2. Pasangan Jasa Giro 589.918 (penerimaan di pencatat "…B4", pengeluaran di "…B5") tidak ikut dihitung Excel pada BPP karena nama pencatat salah ketik.
- Per-bidang (REKAP BUKU): saldo bulan lalu tiap bidang diambil dari sheet "Bulan Lalu" (nilai tetap), bukan dihitung dari seluruh riwayat. Daftar kategori BKU per bagian di Excel tidak memuat "Zakat"; jadi total BKU per bidang lebih kecil sebesar Zakat.
- Kas Tunai / Bank / Panjar / Pajak per buku memakai rumus SUMIFS berbeda-beda (lihat REKAP BUKU kolom E,F,L,M,N,V,W,X) dan harus ditiru satu per satu.

## Urutan pengerjaan
01 BKU → 02 BP Kas Tunai → 03 BP Bank → 04 BP Panjar → 05 BP Pajak → 06 Rincian Objek → 07 LPJ … 32 (lihat nama file PDF).

## Keputusan (6 Des 2026)
- Zakat 1520–1521: pakai nilai IBKU (10.874.723); sheet BKU Excel dianggap belum disegarkan.
- Pencatat "…Limbah B4"/"…B5" (IM-10-00244, IM-10-00245) dibetulkan menjadi "…Limbah B3" di database.
