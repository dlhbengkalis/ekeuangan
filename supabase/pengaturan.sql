-- Pengaturan data referensi (PA/KPA, BP/BPP, PPTK, Bidang) dan profil pengguna. Aman dijalankan ulang.
create table if not exists ekeuangan.pengaturan (
  key text primary key,
  value jsonb not null,
  diubah timestamptz not null default now(),
  diubah_oleh bigint references ekeuangan.users(id) on delete set null
);
alter table ekeuangan.users add column if not exists foto text not null default '';
alter table ekeuangan.users add column if not exists pangkat text not null default '';
alter table ekeuangan.users add column if not exists email text not null default '';
alter table ekeuangan.users add column if not exists telepon text not null default '';
alter table ekeuangan.pengaturan enable row level security;
