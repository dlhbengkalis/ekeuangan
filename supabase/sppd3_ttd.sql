create table if not exists ekeuangan.sppd_ttd (
  id bigserial primary key,
  urut int not null default 0,
  nama text not null,
  nip text not null default '',
  pangkat text not null default '',
  jabatan1 text not null default '',
  jabatan2 text not null default '',
  dibuat timestamptz not null default now()
);
revoke all on ekeuangan.sppd_ttd from anon, authenticated;
alter table ekeuangan.sppd_ttd enable row level security;
insert into ekeuangan.sppd_ttd (urut, nama, nip, pangkat, jabatan1, jabatan2)
select row_number() over (order by case when jabatan ilike 'kepala dinas%' then 0 else 1 end, urut, id), nama, nip,
  trim(concat(pangkat, case when golongan <> '' then ' (' || golongan || ')' else '' end)), upper(jabatan), ''
from ekeuangan.sppd_pegawai
where (jabatan ilike 'kepala dinas%' or jabatan ilike 'sekretaris%')
  and not exists (select 1 from ekeuangan.sppd_ttd);
select id, urut, nama, nip, pangkat, jabatan1 from ekeuangan.sppd_ttd order by urut;
