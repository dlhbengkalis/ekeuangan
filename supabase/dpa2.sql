-- e-keuangan DLH Kabupaten Bengkalis — tambahan: periode BKU, perubahan DPA, rincian objek belanja.
-- Jalankan sekali di SQL Editor Supabase SETELAH setup.sql dan ibku.sql. Aman dijalankan ulang (idempoten).
-- Tidak berisi data anggaran.

-- Periode BKU yang dibuat lewat "Tambah Periode" (bulan tanpa baris pun tetap muncul; saldo awal dihitung dari bulan-bulan sebelumnya).
create table if not exists ekeuangan.ibku_periode (
  ym text primary key check (ym ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null
);

-- Perubahan DPA atas sub kegiatan / rekening dokumen dasar (rek_kode = '' berarti baris sub kegiatan).
create table if not exists ekeuangan.dpa_override (
  sub_kode text not null,
  rek_kode text not null default '',
  nama text,
  pagu bigint check (pagu is null or pagu > 0),
  dihapus boolean not null default false,
  diubah timestamptz not null default now(),
  primary key (sub_kode, rek_kode)
);

-- Rincian objek belanja per rekening: total = koefisien x harga satuan (dihitung di Edge Function).
create table if not exists ekeuangan.dpa_rincian (
  id text primary key,
  sub_kode text not null,
  rek_kode text not null,
  uraian text not null,
  koefisien numeric(18,4) not null check (koefisien > 0),
  satuan text not null default '',
  harga_satuan bigint not null default 0 check (harga_satuan >= 0),
  urut bigserial,
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null
);
create index if not exists dpa_rincian_rek_idx on ekeuangan.dpa_rincian(sub_kode, rek_kode);

revoke all on all tables in schema ekeuangan from anon, authenticated;
revoke all on all sequences in schema ekeuangan from anon, authenticated;
alter table ekeuangan.ibku_periode enable row level security;
alter table ekeuangan.dpa_override enable row level security;
alter table ekeuangan.dpa_rincian enable row level security;

-- Spesifikasi rincian (ditampilkan di bawah uraian).
alter table ekeuangan.dpa_rincian add column if not exists spesifikasi text not null default '';

-- Rincian belanja (kelompok) di bawah rekening, mis. "Belanja Alat Tulis Kantor"; rincian objek belanja berada di dalamnya.
create table if not exists ekeuangan.dpa_kelompok (
  id text primary key,
  sub_kode text not null,
  rek_kode text not null,
  nama text not null,
  urut bigserial,
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null
);
create index if not exists dpa_kelompok_rek_idx on ekeuangan.dpa_kelompok(sub_kode, rek_kode);
alter table ekeuangan.dpa_rincian add column if not exists kelompok_id text;
alter table ekeuangan.dpa_kelompok enable row level security;
revoke all on ekeuangan.dpa_kelompok from anon, authenticated;
revoke all on all sequences in schema ekeuangan from anon, authenticated;

-- Program yang ditambah/diubah/dihapus lewat menu DPA (dihapus = disembunyikan).
create table if not exists ekeuangan.dpa_program (
  kode text primary key,
  nama text not null,
  dihapus boolean not null default false,
  diubah timestamptz not null default now()
);
alter table ekeuangan.dpa_program enable row level security;
revoke all on ekeuangan.dpa_program from anon, authenticated;
-- Tahun anggaran (periode DPA/DPPA): tabel DPA diberi kolom tahun; data yang ada = TA dasar (2026).
create table if not exists ekeuangan.dpa_tahun (
  tahun int primary key,
  jenis text not null default 'DPA',
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null
);
alter table ekeuangan.dpa_tahun enable row level security;
revoke all on ekeuangan.dpa_tahun from anon, authenticated;

alter table ekeuangan.dpa_sub add column if not exists tahun int not null default 2026;
alter table ekeuangan.dpa_rek add column if not exists tahun int not null default 2026;
alter table ekeuangan.dpa_override add column if not exists tahun int not null default 2026;
alter table ekeuangan.dpa_rincian add column if not exists tahun int not null default 2026;
alter table ekeuangan.dpa_kelompok add column if not exists tahun int not null default 2026;

do $m$
declare r record;
begin
  if not exists (select 1 from pg_constraint where conrelid = 'ekeuangan.dpa_sub'::regclass and contype = 'p' and array_length(conkey, 1) = 2) then
    for r in select conrelid::regclass as t, conname from pg_constraint where contype = 'p'
      and conrelid in ('ekeuangan.dpa_sub'::regclass, 'ekeuangan.dpa_rek'::regclass, 'ekeuangan.dpa_override'::regclass) loop
      execute format('alter table %s drop constraint %I', r.t, r.conname);
    end loop;
    alter table ekeuangan.dpa_sub add primary key (tahun, kode);
    alter table ekeuangan.dpa_rek add primary key (tahun, sub_kode, kode);
    alter table ekeuangan.dpa_override add primary key (tahun, sub_kode, rek_kode);
  end if;
end $m$;

drop table if exists ekeuangan.dpa_program;
create table ekeuangan.dpa_program (
  tahun int not null default 2026,
  kode text not null,
  nama text not null,
  dihapus boolean not null default false,
  diubah timestamptz not null default now(),
  primary key (tahun, kode)
);
alter table ekeuangan.dpa_program enable row level security;
revoke all on ekeuangan.dpa_program from anon, authenticated;
