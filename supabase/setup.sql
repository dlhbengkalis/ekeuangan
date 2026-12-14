-- e-keuangan DLH Kabupaten Bengkalis — skema database (Supabase / Postgres)
-- Jalankan sekali di SQL Editor proyek Supabase. Aman dijalankan ulang (idempoten).
-- File ini TIDAK berisi data anggaran. Data dimuat terpisah lewat seed-data.sql (tidak disimpan di GitHub).

create extension if not exists pgcrypto with schema extensions;

create schema if not exists ekeuangan;

-- Dokumen dasar hasil olah DPA/SPJ (satu baris, jsonb)
create table if not exists ekeuangan.base_doc (
  id smallint primary key default 1 check (id = 1),
  doc jsonb not null,
  sumber text,
  dimuat timestamptz not null default now()
);

create table if not exists ekeuangan.users (
  id bigserial primary key,
  nama text not null,
  username text not null unique,
  nip text not null default '',
  jabatan text not null default '',
  role text not null check (role in ('admin', 'bendahara', 'bpp', 'pptk', 'viewer')),
  opd text not null default 'Dinas Lingkungan Hidup',
  aktif boolean not null default true,
  pass_hash text not null,
  dibuat timestamptz not null default now(),
  terakhir_masuk timestamptz
);

create table if not exists ekeuangan.sessions (
  token_hash text primary key,
  user_id bigint not null references ekeuangan.users(id) on delete cascade,
  expires_at timestamptz not null,
  dibuat timestamptz not null default now()
);
create index if not exists sessions_user_idx on ekeuangan.sessions(user_id);

-- DPA input manual
create table if not exists ekeuangan.dpa_sub (
  kode text primary key,
  nama text not null,
  program_kode text not null,
  bidang text not null,
  pptk text not null,
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null
);
create table if not exists ekeuangan.dpa_rek (
  sub_kode text not null,
  kode text not null,
  nama text not null,
  pagu bigint not null check (pagu > 0),
  urut bigserial,
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null,
  primary key (sub_kode, kode)
);

-- BKU: transaksi manual, perubahan & penghapusan baris dokumen
create table if not exists ekeuangan.bku_manual (
  id text primary key,
  no_bku text not null unique,
  tanggal text not null,
  uraian text not null,
  kode text not null default '',
  penerimaan bigint not null default 0,
  pengeluaran bigint not null default 0,
  urut bigserial,
  dibuat timestamptz not null default now(),
  dibuat_oleh bigint references ekeuangan.users(id) on delete set null
);
create table if not exists ekeuangan.bku_edit (
  id text primary key,
  tanggal text not null,
  uraian text not null,
  kode text not null default '',
  penerimaan bigint not null default 0,
  pengeluaran bigint not null default 0,
  diubah timestamptz not null default now(),
  diubah_oleh bigint references ekeuangan.users(id) on delete set null
);
create table if not exists ekeuangan.bku_deleted (
  id text primary key,
  dihapus timestamptz not null default now(),
  dihapus_oleh bigint references ekeuangan.users(id) on delete set null
);

-- RFK (Laporan Realisasi Fisik dan Keuangan): dokumen ringkas + isi tiap sheet, hanya baca
create table if not exists ekeuangan.rfk_doc (
  id smallint primary key default 1 check (id = 1),
  doc jsonb not null,
  dimuat timestamptz not null default now()
);
create table if not exists ekeuangan.rfk_sheet (
  name text primary key,
  data jsonb not null,
  dimuat timestamptz not null default now()
);

-- RFK tabel input: realisasi kumulatif s.d. bulan per sub kegiatan (kunci = urutan program.kegiatan.sub di RFK)
create table if not exists ekeuangan.rfk_input (
  bulan smallint not null check (bulan between 1 and 12),
  sub_key text not null,
  nama text not null default '',
  target numeric(7,4) not null default 0,
  fisik numeric(7,4) not null default 0,
  keuangan numeric(18,2) not null default 0,
  keterangan text not null default '',
  diubah timestamptz not null default now(),
  diubah_oleh bigint references ekeuangan.users(id) on delete set null,
  primary key (bulan, sub_key)
);

-- RFK v2 (format Excel RFK APBD): master program/kegiatan/sub kegiatan/rekening (volume, satuan, pagu,
-- pekerjaan, PA/KPA, PPTK) + realisasi bulanan per rekening (fisik = volume output, keuangan = Rp).
create table if not exists ekeuangan.rfk_master (
  id smallint primary key default 1 check (id = 1),
  doc jsonb not null,
  dimuat timestamptz not null default now()
);
create table if not exists ekeuangan.rfk_real (
  rek_key text not null,
  bulan smallint not null check (bulan between 1 and 12),
  fisik numeric(18,4) not null default 0 check (fisik >= 0),
  keuangan numeric(18,2) not null default 0 check (keuangan >= 0),
  diubah timestamptz not null default now(),
  diubah_oleh bigint references ekeuangan.users(id) on delete set null,
  primary key (rek_key, bulan)
);

create table if not exists ekeuangan.settings (
  id smallint primary key default 1 check (id = 1),
  bku_next_no integer
);
insert into ekeuangan.settings (id) values (1) on conflict (id) do nothing;

-- Kunci akses: hanya Edge Function (koneksi database langsung) yang boleh membaca/menulis.
-- Skema ini tidak diekspos ke Data API; RLS aktif tanpa policy sebagai lapis kedua.
revoke all on schema ekeuangan from anon, authenticated;
revoke all on all tables in schema ekeuangan from anon, authenticated;
revoke all on all sequences in schema ekeuangan from anon, authenticated;
alter default privileges in schema ekeuangan revoke all on tables from anon, authenticated;
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'ekeuangan' loop
    execute format('alter table ekeuangan.%I enable row level security', t);
  end loop;
end $$;

-- Membuat / mengganti sandi akun administrator awal.
-- Contoh (jalankan terpisah, ganti nilainya):
--   select ekeuangan.set_admin('herman', 'Kata-Sandi-Kuat-Anda', 'HERMAN, SE., MM', 'Perencana');
create or replace function ekeuangan.set_admin(p_username text, p_password text, p_nama text, p_jabatan text default '')
returns text language plpgsql security definer set search_path = '' as $$
begin
  if length(p_password) < 8 then raise exception 'Kata sandi minimal 8 karakter'; end if;
  insert into ekeuangan.users (nama, username, jabatan, role, pass_hash)
  values (p_nama, lower(p_username), p_jabatan, 'admin', extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
  on conflict (username) do update set pass_hash = excluded.pass_hash, role = 'admin', aktif = true,
    nama = excluded.nama, jabatan = excluded.jabatan;
  return 'Akun admin ' || lower(p_username) || ' siap dipakai';
end $$;
revoke all on function ekeuangan.set_admin(text, text, text, text) from public, anon, authenticated;
