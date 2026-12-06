-- Item & satuan per rekening (DPA) -> pekerjaan RFK
alter table ekeuangan.dpa_override add column if not exists items jsonb;
