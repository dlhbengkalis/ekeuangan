-- Data master biaya perjalanan dinas: transport, penginapan, uang harian, representatif, tiket pesawat
create table if not exists ekeuangan.sppd_biaya (
  id bigserial primary key,
  kind text not null check (kind in ('transport','penginapan','harian','representatif','tiket')),
  tujuan text not null,
  jenis text not null default 'dalam' check (jenis in ('dalam','luar')),
  tingkat text not null default '',
  nilai bigint not null default 0,
  dibuat timestamptz not null default now()
);
create index if not exists sppd_biaya_kind_idx on ekeuangan.sppd_biaya (kind);
revoke all on ekeuangan.sppd_biaya from anon, authenticated;
alter table ekeuangan.sppd_biaya enable row level security;
