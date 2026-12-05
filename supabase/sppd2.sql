-- e-keuangan DLH Kabupaten Bengkalis — SPPD tahap 2: status persetujuan/pembayaran, laporan perjalanan,
-- arsip dokumen, dan data master (pegawai, tujuan, standar biaya).
alter table ekeuangan.sppd add column if not exists status text not null default 'Menunggu';
alter table ekeuangan.sppd add column if not exists status_bayar text not null default 'Belum';
alter table ekeuangan.sppd add column if not exists catatan_status text not null default '';
alter table ekeuangan.sppd add column if not exists laporan jsonb not null default '{}'::jsonb;  -- {ringkasan,hasil,tindakLanjut,kesimpulan,verifikasi,catatan,tanggal}

create table if not exists ekeuangan.sppd_pegawai (
  id bigserial primary key,
  nama text not null,
  nip text not null default '',
  pangkat text not null default '',
  golongan text not null default '',
  jabatan text not null default '',
  unit text not null default '',
  dibuat timestamptz not null default now()
);
create table if not exists ekeuangan.sppd_tujuan (
  id bigserial primary key,
  nama text not null,
  jenis text not null default 'dalam' check (jenis in ('dalam', 'luar')),
  provinsi text not null default '',
  dibuat timestamptz not null default now()
);
create table if not exists ekeuangan.sppd_standar (
  id bigserial primary key,
  kota text not null,
  jenis text not null default 'dalam' check (jenis in ('dalam', 'luar')),
  uang_harian bigint not null default 0,
  penginapan bigint not null default 0,        -- per malam
  transport bigint not null default 0,         -- pergi-pulang
  dibuat timestamptz not null default now()
);
create table if not exists ekeuangan.sppd_arsip (
  id text primary key,
  sppd_id text references ekeuangan.sppd(id) on delete set null,
  nama text not null,
  kategori text not null default 'Lainnya',
  tipe text not null default '',
  ukuran bigint not null default 0,
  data text not null,                           -- base64
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null
);
create index if not exists sppd_arsip_sppd_idx on ekeuangan.sppd_arsip (sppd_id);

revoke all on ekeuangan.sppd_pegawai, ekeuangan.sppd_tujuan, ekeuangan.sppd_standar, ekeuangan.sppd_arsip from anon, authenticated;
revoke all on all sequences in schema ekeuangan from anon, authenticated;
alter table ekeuangan.sppd_pegawai enable row level security;
alter table ekeuangan.sppd_tujuan enable row level security;
alter table ekeuangan.sppd_standar enable row level security;
alter table ekeuangan.sppd_arsip enable row level security;
