alter table ekeuangan.sppd_pegawai add column if not exists urut int not null default 0;
update ekeuangan.sppd_pegawai p set urut = x.rn from (select id, row_number() over (order by case unit when 'PPPK' then 2 when 'PPPK PW' then 3 when 'Outsourcing' then 4 else 1 end, id) rn from ekeuangan.sppd_pegawai) x where p.id = x.id and p.urut = 0;
