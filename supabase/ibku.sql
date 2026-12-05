-- e-keuangan DLH Kabupaten Bengkalis — IBKU (input BKU per baris, sama dengan sheet IBKU Excel) + SPPD.
-- Jalankan sekali di SQL Editor Supabase SETELAH setup.sql. Aman dijalankan ulang (idempoten).
-- File ini TIDAK berisi data. Data IBKU dimuat dari Excel dengan tools/ibku_seed.py (hasilnya tidak disimpan di GitHub).

-- Satu baris = satu baris BKU (M = penerimaan, K = pengeluaran), kolom mengikuti sheet IBKU.
create table if not exists ekeuangan.bku_line (
  id text primary key,
  urut bigserial,
  no_bku text not null unique,
  tanggal date not null,
  uraian text not null default '',
  jumlah bigint not null default 0 check (jumlah >= 0),
  kategori text not null,
  mk char(1) not null check (mk in ('M', 'K')),
  kode_dpa text not null default '',
  kode_belanja text not null default '',
  jenis_dana text not null default '',          -- UP/GU, TU, LSG, LSB SKPD, LSB
  pencatat text not null default 'Bendahara Pengeluaran',
  spm_no text not null default '',
  spm_tgl date,
  sp2d_no text not null default '',
  sp2d_tgl date,
  no_cek text not null default '',
  nilai_sp2d bigint not null default 0,
  nilai_spj_pajak bigint not null default 0,    -- "Nilai SPJ dari timbul pajak"
  ntpn text not null default '',
  billing text not null default '',
  kode_akun text not null default '',           -- 411211 dst.
  kode_jenis_pajak text not null default '',    -- 920 dst.
  rekanan text not null default '',
  npwp text not null default '',
  sppd_id text,                                 -- tautan ke ekeuangan.sppd (opsional)
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null,
  diubah timestamptz,
  diubah_oleh bigint references ekeuangan.users(id) on delete set null
);
create index if not exists bku_line_tgl_idx on ekeuangan.bku_line (tanggal);
create index if not exists bku_line_pencatat_idx on ekeuangan.bku_line (pencatat);

-- Master SPPD (menu Perjalanan Dinas), dipisah dari input BKU.
create table if not exists ekeuangan.sppd (
  id text primary key,
  urut bigserial,
  jenis text not null default 'dalam' check (jenis in ('dalam', 'luar')),
  no_bku text not null default '',              -- nomor BKU pembayaran (opsional)
  nama_pegawai text not null,
  keperluan text not null default '',           -- maksud dalam SPT
  instansi_tujuan text not null default '',     -- lembaga/instansi tujuan (visum SPPD)
  kota_tujuan text not null default '',
  spt_no text not null default '',
  spt_tgl date,
  sppd_no text not null default '',
  berangkat date,
  kembali date,
  uang_harian bigint not null default 0,        -- nilai per hari
  bayar_30 boolean not null default false,      -- hanya dibayar 30% (tanpa menginap)
  transport_darat bigint not null default 0,    -- total PP
  transport_laut bigint not null default 0,     -- total PP
  transport_taksi bigint not null default 0,
  kontribusi bigint not null default 0,
  representasi bigint not null default 0,
  hotel jsonb not null default '{}'::jsonb,     -- {menginap,nama,alamat,checkin,checkout,kamar,perMalam}
  tiket jsonb not null default '{}'::jsonb,     -- {pergi:{asal,tujuan,harga,tanggal,maskapai,kode,kursi,booking,noTiket}, pulang:{...}}
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null,
  diubah timestamptz,
  diubah_oleh bigint references ekeuangan.users(id) on delete set null
);
create index if not exists sppd_berangkat_idx on ekeuangan.sppd (berangkat);

-- Saldo awal per sub kegiatan (panjar UP/GU & TU) sebelum bulan pertama baris IBKU; diisi oleh "Kunci saldo awal".
alter table ekeuangan.settings add column if not exists ibku_opening jsonb;

-- Kunci akses sama seperti tabel lain: hanya Edge Function.
revoke all on ekeuangan.bku_line, ekeuangan.sppd from anon, authenticated;
revoke all on all sequences in schema ekeuangan from anon, authenticated;
alter table ekeuangan.bku_line enable row level security;
alter table ekeuangan.sppd enable row level security;
